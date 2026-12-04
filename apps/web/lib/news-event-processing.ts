import { createHash, randomUUID } from 'node:crypto'
import { mkdir, opendir, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { getBusinessDatabase } from './business-db'
import {
  decideNews,
  embedNews,
  type NewsCandidate,
  type NewsInput,
  rankNews
} from './news-event-model'

type Job = NewsInput & { token: string }
type VectorEntry = { id: string; version: string; unit: Float32Array }
const vectors = new Map<string, VectorEntry>()
let lastSequence = '0'

// Vector files are created on the runtime volume and must not enter Next.js build traces.
const cacheDir = () => process.env.NEWS_EVENT_CACHE_DIR || '/app/data/news-event-vectors'
async function readVector(key: string) {
  try {
    const bytes = await readFile(
      /*turbopackIgnore: true*/ join(/*turbopackIgnore: true*/ cacheDir(), key)
    )
    if (bytes.byteLength === 4096) return new Float32Array(bytes.buffer, bytes.byteOffset, 1024)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
  }
}
async function cachedEmbedding(row: NewsInput, signal: AbortSignal) {
  const key = createHash('sha256')
    .update(JSON.stringify(['openpick-embed:v1', row.title, row.excerpt]))
    .digest('hex')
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
  const sql = getBusinessDatabase().client
  const [tip] = await sql`select coalesce(max(seq),0)::text as seq from private.news_event_vectors`
  if (BigInt(tip.seq) < BigInt(lastSequence)) {
    vectors.clear()
    lastSequence = '0'
  }
  for (;;) {
    const rows = await sql`select seq::text as cursor,input_id as id,version::text,cache_key
      from private.news_event_vectors where seq>${lastSequence}::bigint order by seq limit 256`
    for (const row of rows) {
      signal.throwIfAborted()
      const unit = await readVector(row.cache_key)
      if (!unit) {
        await sql`delete from private.news_event_vectors where input_id=${row.id} and seq=${row.cursor}`
        vectors.delete(row.id)
        return false
      }
      vectors.set(row.id, { id: row.id, version: row.version, unit })
      lastSequence = row.cursor
    }
    if (rows.length < 256) return true
  }
}

async function claimNews() {
  const sql = getBusinessDatabase().client
  return sql.begin(async (tx) => {
    const [lock] = await tx`select pg_try_advisory_xact_lock(734105983) as acquired`
    if (!lock.acquired) return
    const [busy] =
      await tx`select id from private.news_event_inputs where status='running' and lease_until>now() limit 1`
    if (busy) return
    const [job] = await tx<Job[]>`with next as (
      select id from private.news_event_inputs
      where (status='pending' and retry_at<=now()) or (status='running' and lease_until<=now())
      order by reported_at,id limit 1 for update skip locked
    ) update private.news_event_inputs i set status='running',token=${randomUUID()},lease_until=now()+interval '2 minutes'
      from next where i.id=next.id returning i.id,i.version::text,i.title,i.excerpt,i.url,i.reported_at,i.token`
    return job
  })
}

async function candidatesFor(input: Job, unit: Float32Array) {
  const sql = getBusinessDatabase().client
  const grouped = new Set<string>()
  const candidates: NewsCandidate[] = []
  const ranked = rankNews(unit, vectors.values(), input.id)
  for (let offset = 0; offset < ranked.length; offset += 12) {
    const best = ranked.slice(offset, offset + 12)
    const rows = await sql<
      NewsCandidate[]
    >`select i.id,i.version::text,i.title,i.excerpt,i.url,i.reported_at,e.node_id
      from private.news_event_inputs i left join private.news_event_evidence e on e.input_id=i.id and e.version=i.version
      where i.id in ${sql(best.map((x) => x.id))} and i.status not in ('withdrawn','pending','running')`
    const byId = new Map(rows.map((x) => [x.id, x]))
    for (const hit of best) {
      const row = byId.get(hit.id)
      if (!row || row.version !== hit.version) {
        vectors.delete(hit.id)
        continue
      }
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

async function repairVector(signal: AbortSignal) {
  const sql = getBusinessDatabase().client
  const [row] = await sql<
    NewsInput[]
  >`select i.id,i.version::text,i.title,i.excerpt,i.url,i.reported_at
    from private.news_event_inputs i where i.status in ('single','review','approved','dismissed')
    and not exists(select from private.news_event_vectors v where v.input_id=i.id and v.version=i.version)
    order by i.reported_at,i.id limit 1`
  if (!row) return false
  const { key } = await cachedEmbedding(row, signal)
  await sql`insert into private.news_event_vectors(input_id,version,cache_key)
    select id,version,${key} from private.news_event_inputs
    where id=${row.id} and version=${row.version}
    on conflict(input_id) do update set cache_key=excluded.cache_key,version=excluded.version,seq=default
    where news_event_vectors.version<>excluded.version`
  return true
}

export async function processNewsEventBatch() {
  const sql = getBusinessDatabase().client
  const deadline = Date.now() + 90_000
  let completed = 0
  let repaired = 0
  let retries = 0
  while (completed + repaired < 8 && Date.now() < deadline - 1000) {
    const signal = AbortSignal.timeout(Math.min(deadline - Date.now(), 45_000))
    if (await repairVector(signal)) {
      repaired++
      continue
    }
    const input = await claimNews()
    if (!input) break
    try {
      if (!(await refreshIndex(signal))) {
        await sql`update private.news_event_inputs set status='pending',token=null,lease_until=null where id=${input.id} and token=${input.token}`
        continue
      }
      const { key, unit } = await cachedEmbedding(input, signal)
      const candidates = await candidatesFor(input, unit)
      const suggestion = await decideNews(input, candidates, signal)
      const saved = await sql.begin(async (tx) => {
        const rows =
          await tx`update private.news_event_inputs set status=${suggestion.decision === 'unrelated' ? 'single' : 'review'},
          suggestion=${JSON.stringify(suggestion)}::text::jsonb,token=null,lease_until=null,failures=0
          where id=${input.id} and version=${input.version} and token=${input.token} and lease_until>now() returning id`
        if (!rows.length) return false
        await tx`insert into private.news_event_vectors(input_id,version,cache_key) values(${input.id},${input.version},${key})
          on conflict(input_id) do update set version=excluded.version,cache_key=excluded.cache_key,seq=default`
        return true
      })
      if (saved) completed++
    } catch {
      await sql`update private.news_event_inputs set status='pending',token=null,lease_until=null,failures=failures+1,
        retry_at=now()+least(60,1<<least(failures,6))*interval '1 minute'
        where id=${input.id} and token=${input.token} and version=${input.version}`
      retries++
      break
    }
  }
  return { completed, repaired, retries }
}

// Run with normal article retention. Keep unfinished inputs, review candidates and published evidence.
export async function retainNewsEventCache() {
  const sql = getBusinessDatabase().client
  const removed = await sql`with expired as (
    select i.id from private.news_event_inputs i
    where i.article_id is null and i.status in ('single','dismissed','withdrawn')
      and not exists(select from private.news_event_evidence e where e.input_id=i.id)
      and not exists(select from private.news_event_inputs r where r.status='review'
        and (r.suggestion->'candidates') @> jsonb_build_array(jsonb_build_object('id',i.id)))
      and not exists(select from private.news_event_inputs p where p.status in ('pending','running')
        and p.initial_backfill)
    order by i.reported_at limit 1000
  ) delete from private.news_event_inputs i using expired where i.id=expired.id returning i.id`
  for (const row of removed) vectors.delete(row.id)
  const retained = await sql`select distinct cache_key from private.news_event_vectors`
  const live = new Set(retained.map((r) => r.cache_key))
  let directory: import('node:fs').Dir
  try {
    directory = await opendir(cacheDir())
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return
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
      if ((await stat(/*turbopackIgnore: true*/ path)).mtimeMs < Date.now() - 7 * 86400_000)
        await unlink(path)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    }
  }
}
