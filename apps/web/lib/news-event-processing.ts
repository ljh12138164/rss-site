import { createHash, randomUUID } from 'node:crypto'
import { mkdir, opendir, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { TransactionSql } from 'postgres'
import { RETENTION_DAYS } from '../../../server/api/src/setup/cron'
import { renderArticleContent } from './article-content'
import { articleSummaryText, hasSummaryLength } from './article-summary-text'
import { getBusinessDatabase } from './business-db'
import { logNewsFailure } from './news-event-log'
import {
  decideNews,
  embedNews,
  isNewsRoundup,
  type NewsCandidate,
  type NewsInput,
  type Suggestion,
  summarizeNews
} from './news-event-model'
import { linkNewsEvent } from './news-event-repository'
import { compactVector, MissingNewsVector, rankedPages } from './news-vector-index'

type Job = NewsInput & { token: string }
type VectorEntry = { id: string; version: string; reportedAtMs: number } & ReturnType<
  typeof compactVector
>
type WorkOutcome = 'completed' | 'advanced' | 'repaired' | 'summarized' | 'retries' | 'skipped'
const NEWS_EVENT_WINDOW_DAYS = RETENTION_DAYS
const MAX_NEWS_FAILURES = 8
const NEWS_WORKER_LEASE_MINUTES = 2
const BATCH_ENTRY_BUDGET_MS = 90_000
const BATCH_MIN_REMAINING_MS = 25_000
const ITEM_TIMEOUT_MS = 60_000
const vectors = new Map<string, VectorEntry>()
let lastSequence = '0'

function evictExpiredMemoryVectors() {
  const cutoff = Date.now() - NEWS_EVENT_WINDOW_DAYS * 86400_000
  for (const [id, entry] of vectors) {
    if (entry.reportedAtMs < cutoff) vectors.delete(id)
  }
}

// Vector files are created on the runtime volume and must not enter Next.js build traces.
const cacheDir = () => process.env.NEWS_EVENT_CACHE_DIR || '/app/data/news-event-vectors'
export async function readVector(key: string) {
  try {
    const bytes = await readFile(
      /*turbopackIgnore: true*/ join(/*turbopackIgnore: true*/ cacheDir(), key)
    )
    if (bytes.byteLength === 4096) return new Float32Array(bytes.buffer, bytes.byteOffset, 1024)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
  }
}
export function vectorCacheKey(row: Pick<NewsInput, 'title' | 'excerpt'>) {
  return createHash('sha256')
    .update(JSON.stringify(['openpick-embed:v1', row.title, row.excerpt]))
    .digest('hex')
}
async function cachedEmbedding(row: NewsInput, signal: AbortSignal) {
  const key = vectorCacheKey(row)
  const cached = await readVector(key)
  if (cached) return { key, unit: cached }
  const unit = await embedNews(row, signal)
  await mkdir(cacheDir(), { recursive: true })
  const filename = join(/*turbopackIgnore: true*/ cacheDir(), key)
  const tmp = `${filename}.${randomUUID()}`
  try {
    await writeFile(tmp, Buffer.from(unit.buffer))
    await rename(tmp, filename)
  } finally {
    await unlink(tmp).catch((error) => {
      if (error.code !== 'ENOENT') throw error
    })
  }
  return { key, unit }
}

async function refreshIndex(signal: AbortSignal) {
  evictExpiredMemoryVectors()
  const sql = getBusinessDatabase().client
  const [tip] = await sql`select coalesce(max(seq),0)::text as seq from private.news_event_vectors`
  if (BigInt(tip.seq) < BigInt(lastSequence)) {
    vectors.clear()
    lastSequence = '0'
  }
  const rebuildStarted = lastSequence === '0' ? performance.now() : null
  for (;;) {
    const rows = await sql<
      {
        cursor: string
        id: string
        version: string
        cache_key: string
        reported_at: string | Date | null
        in_window: boolean | null
      }[]
    >`select v.seq::text as cursor,v.input_id as id,v.version::text,v.cache_key,i.reported_at,
      (i.reported_at >= now() - ${NEWS_EVENT_WINDOW_DAYS} * interval '1 day') as in_window
      from private.news_event_vectors v
      left join private.news_event_inputs i on i.id=v.input_id and i.version=v.version
      where v.seq>${lastSequence}::bigint order by v.seq limit 256`
    for (let offset = 0; offset < rows.length; offset += 8) {
      signal.throwIfAborted()
      const block = rows.slice(offset, offset + 8)
      const units = await Promise.all(
        block.map((row) =>
          row.reported_at && row.in_window ? readVector(row.cache_key) : undefined
        )
      )
      for (const [i, row] of block.entries()) {
        if (!row.reported_at || !row.in_window) {
          vectors.delete(row.id)
          lastSequence = row.cursor
          continue
        }
        const unit = units[i]
        if (!unit) {
          await sql`delete from private.news_event_vectors where input_id=${row.id} and seq=${row.cursor}`
          vectors.delete(row.id)
          return false
        }
        vectors.set(row.id, {
          id: row.id,
          version: row.version,
          ...compactVector(row.cache_key, unit),
          reportedAtMs: new Date(row.reported_at).getTime()
        })
        lastSequence = row.cursor
      }
    }
    if (rows.length < 256) {
      if (rebuildStarted !== null && vectors.size)
        console.info('news-events', {
          stage: 'index-rebuild',
          entries: vectors.size,
          durationMs: Math.round(performance.now() - rebuildStarted)
        })
      return true
    }
  }
}

async function claimNews() {
  const sql = getBusinessDatabase().client
  return sql.begin(async (tx) => {
    const [busy] =
      await tx`select id from private.news_event_inputs where status='running' and lease_until>now() limit 1`
    if (busy) return
    const [job] = await tx<Job[]>`with next as (
      select id from private.news_event_inputs
      where article_id is not null
        and reported_at >= now() - ${NEWS_EVENT_WINDOW_DAYS} * interval '1 day'
        and failures < ${MAX_NEWS_FAILURES}
        and ((status='pending' and retry_at<=now()) or (status='running' and lease_until<=now()))
      order by reported_at,id limit 1 for update skip locked
    ) update private.news_event_inputs i set status='running',token=${randomUUID()},lease_until=now()+interval '2 minutes'
      from next where i.id=next.id returning i.id,i.version::text,i.title,i.excerpt,i.url,i.reported_at,i.token`
    return job
  })
}

async function candidatesFor(input: Job, unit: Float32Array, signal: AbortSignal) {
  if (isNewsRoundup(input)) return []
  const sql = getBusinessDatabase().client
  const grouped = new Set<string>()
  const candidates: NewsCandidate[] = []
  for await (const best of rankedPages(unit, vectors.values(), input.id, readVector, signal)) {
    const rows = await sql<
      (NewsCandidate & { earlier: boolean })[]
    >`select i.id,i.version::text,i.title,i.excerpt,i.url,i.reported_at,e.node_id,
      (i.reported_at,i.id)<(${input.reported_at}::timestamptz,${input.id}::uuid) as earlier
      from private.news_event_inputs i left join private.news_event_evidence e on e.input_id=i.id and e.version=i.version
      where i.id in ${sql(best.map((x) => x.id))} and i.status not in ('withdrawn','pending','running')`
    const byId = new Map(rows.map((x) => [x.id, x]))
    for (const hit of best) {
      const row = byId.get(hit.id)
      if (!row || row.version !== hit.version) {
        vectors.delete(hit.id)
        continue
      }
      if (!row.earlier || isNewsRoundup(row)) continue
      const key = row.node_id ?? row.id
      if (!grouped.has(key)) {
        grouped.add(key)
        candidates.push(row)
      }
      if (candidates.length === 3) return candidates
    }
  }
  return candidates
}

const REPAIR_PAGE_SIZE = 512

async function repairCachedVectors(after: string | null) {
  const sql = getBusinessDatabase().client
  // Bound inputs, not gaps: a healthy index otherwise scans all history to find zero gaps.
  const page = await sql<{ id: string; missing: boolean }[]>`
    select i.id, (select v.version from private.news_event_vectors v where v.input_id=i.id)
      is distinct from i.version as missing
    from private.news_event_inputs i
    where i.status in ('single','review','approved','dismissed')
      and i.reported_at >= now() - ${NEWS_EVENT_WINDOW_DAYS} * interval '1 day'
      ${after ? sql`and i.id > ${after}::uuid` : sql``}
    order by i.id limit ${REPAIR_PAGE_SIZE}`
  const next = page.length === REPAIR_PAGE_SIZE ? page[page.length - 1].id : null
  const missing = page.filter((row) => row.missing).map((row) => row.id)
  const pending: NewsInput[] = []
  if (!missing.length) return { next, pending, repaired: 0 }

  const rows = await sql<NewsInput[]>`
    select id,version::text,title,excerpt,url,reported_at from private.news_event_inputs
    where id in ${sql(missing)} and status in ('single','review','approved','dismissed')
      and reported_at >= now() - ${NEWS_EVENT_WINDOW_DAYS} * interval '1 day'
    order by id`
  const restored: { input_id: string; version: string; cache_key: string }[] = []
  for (const row of rows) {
    const key = vectorCacheKey(row)
    if (await readVector(key))
      restored.push({ input_id: row.id, version: row.version, cache_key: key })
    else pending.push(row)
  }
  if (!restored.length) return { next, pending, repaired: 0 }
  const saved = await sql<{ input_id: string }[]>`
    insert into private.news_event_vectors(input_id,version,cache_key)
    select r.input_id,r.version,r.cache_key
    from jsonb_to_recordset(${JSON.stringify(restored)}::text::jsonb)
      as r(input_id uuid,version bigint,cache_key text)
    join private.news_event_inputs i on i.id=r.input_id and i.version=r.version
    on conflict(input_id) do update set cache_key=excluded.cache_key,version=excluded.version,seq=default
    where news_event_vectors.version<>excluded.version
    returning input_id`
  return { next, pending, repaired: saved.length }
}

async function repairVector(row: NewsInput, signal: AbortSignal) {
  const sql = getBusinessDatabase().client
  const { key } = await cachedEmbedding(row, signal)
  await sql`insert into private.news_event_vectors(input_id,version,cache_key)
    select id,version,${key} from private.news_event_inputs
    where id=${row.id} and version=${row.version}
    on conflict(input_id) do update set cache_key=excluded.cache_key,version=excluded.version,seq=default
    where news_event_vectors.version<>excluded.version`
}

async function processSummary(signal: AbortSignal): Promise<WorkOutcome | undefined> {
  const sql = getBusinessDatabase().client
  const [job] = await sql<
    {
      id: string
      revision: string
      title: string
      url: string
      summary: string | null
      content_html: string | null
    }[]
  >`select a.id, s.revision, a.title, a.url, a.summary, a.content_html
    from private.news_article_summaries s join public.signal_articles a on a.id=s.article_id
    where not s.finished and s.failures < ${MAX_NEWS_FAILURES} and s.retry_at<=now() order by s.retry_at,s.article_id limit 1`
  if (!job) return

  try {
    const toText = (html: string) => articleSummaryText(renderArticleContent(html, job.url, 'news'))
    const body = toText(job.content_html ?? '')
    const basis = body ? 'content' : 'excerpt'
    const text = (body || toText(job.summary ?? '')).slice(0, 4500)
    const result = hasSummaryLength(text)
      ? await summarizeNews(job.title, text, basis, signal)
      : null
    const saved = await sql`update private.news_article_summaries set finished=true, failures=0,
      result=${result ? JSON.stringify(result) : null}::text::jsonb
      where article_id=${job.id} and revision=${job.revision} returning article_id`
    return result && saved.length ? 'summarized' : 'skipped'
  } catch (error) {
    logNewsFailure('summary', error)
    await sql`update private.news_article_summaries set failures=failures+1,
      retry_at=now()+least(60,1<<least(failures,6))*interval '1 minute'
      where article_id=${job.id} and revision=${job.revision}`
    return 'retries'
  }
}

async function processTimeline(
  signal: AbortSignal,
  pending: NewsInput[]
): Promise<WorkOutcome | undefined> {
  if (pending.length) {
    await repairVector(pending[0], signal)
    pending.shift()
    return 'repaired'
  }
  const input = await claimNews()
  if (!input) return

  const sql = getBusinessDatabase().client
  try {
    if (!(await refreshIndex(signal))) {
      await sql`update private.news_event_inputs set status='pending',token=null,lease_until=null where id=${input.id} and token=${input.token}`
      return 'skipped'
    }
    const { key, unit } = await cachedEmbedding(input, signal)
    const candidates = await candidatesFor(input, unit, signal)
    const suggestion = await decideNews(input, candidates, signal)
    return await sql.begin(async (tx): Promise<WorkOutcome> => {
      const [current] = await tx<
        { source: string }[]
      >`update private.news_event_inputs set status='single',
          suggestion=${JSON.stringify(suggestion)}::text::jsonb,token=null,lease_until=null,failures=0
          where id=${input.id} and version=${input.version} and token=${input.token} and lease_until>now() returning source`
      if (!current) return 'skipped'
      const link = await linkNewsEvent(tx, { ...input, source: current.source }, suggestion)
      if (link)
        await tx`update private.news_event_inputs set status='approved',decided_at=now() where id=${input.id}`
      await tx`insert into private.news_event_vectors(input_id,version,cache_key) values(${input.id},${input.version},${key})
          on conflict(input_id) do update set version=excluded.version,cache_key=excluded.cache_key,seq=default`
      return link === 'advance' ? 'advanced' : 'completed'
    })
  } catch (error) {
    if (error instanceof MissingNewsVector) {
      const { id, version, key } = error.entry
      vectors.delete(id)
      await sql`delete from private.news_event_vectors where input_id=${id} and version=${version} and cache_key=${key}`
      await sql`update private.news_event_inputs set status='pending',token=null,lease_until=null where id=${input.id} and token=${input.token}`
      return 'skipped'
    }
    logNewsFailure('timeline', error)
    await sql`update private.news_event_inputs set status='pending',token=null,lease_until=null,failures=failures+1,
        retry_at=now()+least(60,1<<least(failures,6))*interval '1 minute'
        where id=${input.id} and token=${input.token} and version=${input.version}`
    return 'retries'
  }
}

async function replayStoredSuggestions() {
  const sql = getBusinessDatabase().client
  return sql.begin(async (tx) => {
    const items = await tx<(NewsInput & { source: string; suggestion: Suggestion | null })[]>`
      select id,version::text,title,excerpt,url,reported_at,source,suggestion
      from private.news_event_inputs where status='review' order by reported_at,id limit 200 for update skip locked`
    let advanced = 0
    for (const item of items) {
      const link = await linkNewsEvent(tx, item, item.suggestion)
      if (link === 'advance') advanced++
      await tx`update private.news_event_inputs set status=${link ? 'approved' : 'single'},decided_at=now() where id=${item.id}`
    }
    return { replayed: items.length, advanced }
  })
}

let summaryNext = true

export function emptyNewsBatch() {
  return {
    completed: 0,
    repaired: 0,
    summarized: 0,
    retries: 0,
    replayed: 0,
    advanced: 0
  }
}

export async function processNewsEventBatch() {
  const sql = getBusinessDatabase().client
  const totals = emptyNewsBatch()
  const owner = randomUUID()
  // Lease coordination outside any database transaction so model calls never pin connections or vacuum.
  const [lease] = await sql<{ repair_after: string | null }[]>`
    update private.news_event_worker_lease
    set owner=${owner}, lease_until=now()+${NEWS_WORKER_LEASE_MINUTES} * interval '1 minute'
    where singleton and (lease_until is null or lease_until<=now())
    returning repair_after`
  if (!lease) return totals

  try {
    const deadline = Date.now() + BATCH_ENTRY_BUDGET_MS
    Object.assign(totals, await replayStoredSuggestions())
    const repair = await repairCachedVectors(lease.repair_after)
    totals.repaired = repair.repaired
    for (
      let count = 0;
      count < 8 && (count === 0 || Date.now() < deadline - BATCH_MIN_REMAINING_MS);
      count++
    ) {
      const [renewed] = await sql<{ owner: string }[]>`
        update private.news_event_worker_lease
        set lease_until=now()+${NEWS_WORKER_LEASE_MINUTES} * interval '1 minute'
        where singleton and owner=${owner} and lease_until>now()
        returning owner`
      if (!renewed) break
      // Give every started item a full per-item timeout instead of clipping it to the remaining batch budget.
      const signal = AbortSignal.timeout(ITEM_TIMEOUT_MS)
      let runSummary = summaryNext
      summaryNext = !runSummary
      let outcome = await (runSummary
        ? processSummary(signal)
        : processTimeline(signal, repair.pending))
      if (!outcome) {
        runSummary = !runSummary
        summaryNext = !runSummary
        outcome = await (runSummary
          ? processSummary(signal)
          : processTimeline(signal, repair.pending))
      }
      if (!outcome) break
      if (outcome === 'advanced') totals.completed++
      if (outcome !== 'skipped') totals[outcome]++
      if (outcome === 'retries') break
    }
    if (!repair.pending.length) {
      await sql`update private.news_event_worker_lease set repair_after=${repair.next}
        where singleton and owner=${owner}`
    }
    return totals
  } finally {
    await sql`
      update private.news_event_worker_lease
      set owner=null, lease_until=null
      where singleton and owner=${owner}`.catch(() => {})
  }
}

export async function pruneNewsEventDatabase(tx: TransactionSql) {
  const withdrawn = await tx<{ id: string }[]>`with stale as (
    select id from private.news_event_inputs
    where status in ('pending','running')
      and (
        article_id is null
        or reported_at < now() - ${NEWS_EVENT_WINDOW_DAYS} * interval '1 day'
        or failures >= ${MAX_NEWS_FAILURES}
      )
    order by reported_at limit 2000
  ) update private.news_event_inputs i
    set status='withdrawn', token=null, lease_until=null
    from stale where i.id=stale.id returning i.id`

  const expiredVectors = await tx<{ input_id: string }[]>`with expired as (
    select v.input_id from private.news_event_vectors v
    join private.news_event_inputs i on i.id=v.input_id
    where i.reported_at < now() - ${NEWS_EVENT_WINDOW_DAYS} * interval '1 day'
    limit 2000
  ) delete from private.news_event_vectors v using expired where v.input_id=expired.input_id returning v.input_id`

  const removed = await tx<{ id: string }[]>`with expired as (
    select i.id from private.news_event_inputs i
    where i.article_id is null and i.status in ('single','dismissed','withdrawn')
      and not exists(select from private.news_event_evidence e where e.input_id=i.id)
      and not exists(select from private.news_event_inputs r where r.status='review'
        and (r.suggestion->'candidates') @> jsonb_build_array(jsonb_build_object('id',i.id)))
    order by i.reported_at limit 2000
  ) delete from private.news_event_inputs i using expired where i.id=expired.id returning i.id`

  return {
    withdrawnInputs: withdrawn.length,
    deletedVectors: expiredVectors.length,
    deletedInputs: removed.length,
    evictedIds: [
      ...new Set([...expiredVectors.map((r) => r.input_id), ...removed.map((r) => r.id)])
    ]
  }
}

export async function pruneNewsEventMemoryAndDisk(evictedIds: readonly string[]) {
  for (const id of evictedIds) vectors.delete(id)
  evictExpiredMemoryVectors()
  const sql = getBusinessDatabase().client
  const live = new Set<string>()
  // Keep one database snapshot without retaining a separate result array for the sweep.
  await sql<
    { cache_key: string }[]
  >`select distinct cache_key from private.news_event_vectors`.forEach(({ cache_key }) => {
    live.add(cache_key)
  })
  let deletedFiles = 0
  let directory: import('node:fs').Dir
  try {
    directory = await opendir(cacheDir())
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { deletedFiles }
    throw error
  }
  for await (const entry of directory) {
    if (
      !entry.isFile() ||
      live.has(entry.name) ||
      !/^[0-9a-f]{64}(?:\.[0-9a-f-]{36})?$/.test(entry.name)
    )
      continue
    const path = join(/*turbopackIgnore: true*/ cacheDir(), entry.name)
    try {
      if ((await stat(/*turbopackIgnore: true*/ path)).mtimeMs < Date.now() - 7 * 86400_000) {
        await unlink(path)
        deletedFiles++
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    }
  }
  return { deletedFiles }
}

// Keep unfinished links needed for replay and published evidence after article retention.
export async function retainNewsEventCache() {
  const dbResult = await getBusinessDatabase().client.begin((tx) => pruneNewsEventDatabase(tx))
  const diskResult = await pruneNewsEventMemoryAndDisk(dbResult.evictedIds)
  return { ...dbResult, ...diskResult }
}
