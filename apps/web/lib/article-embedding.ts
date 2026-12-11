import { randomUUID } from 'node:crypto'
import { listSignalSources } from '@rss-site/signals'
import type { TransactionSql } from 'postgres'
import { ARTICLE_EMBEDDING_RETENTION_DAYS } from '../../../server/api/src/setup/cron'
import { getBusinessDatabase } from './business-db'
import { embedTexts } from './news-event-model'
import { readVector, vectorCacheKey } from './news-event-processing'

const BATCH_SIZE = 32
const UPSERT_CHUNK_SIZE = 8
const LEASE_MINUTES = 2
const BATCH_BUDGET_MS = 50_000
const EMBED_TIMEOUT_MS = 30_000
const DB_TIMEOUT_MS = '30000'

interface PendingEmbeddingRow {
  id: string
  title: string
  excerpt: string | null
  content_hash: string | null
}

interface EmbeddingUpsertRow {
  article_id: string
  content_hash: string
  embedding: string
}

interface UpsertEntry {
  kind: 'reused' | 'embedded'
  row: EmbeddingUpsertRow
}

function serializeEmbedding(unit: Float32Array) {
  return `[${Array.from(unit).join(',')}]`
}

async function withExtendedTimeout<T>(
  sql: ReturnType<typeof getBusinessDatabase>['client'],
  action: (tx: TransactionSql) => Promise<T>
) {
  return sql.begin(async (tx) => {
    await tx`select set_config('statement_timeout', ${DB_TIMEOUT_MS}, true)`
    return action(tx)
  })
}

export async function processArticleEmbeddingBatch() {
  const sql = getBusinessDatabase().client
  const sourceIds = listSignalSources({ isArticle: true }).map((source) => source.id)
  const totals = { embedded: 0, reused: 0, touched: 0, failed: 0 }
  if (!sourceIds.length) return totals

  // Lease outside transactions so HTTP calls to Mac never pin a pooled connection or transaction.
  const owner = randomUUID()
  const [lease] = await sql<{ owner: string }[]>`
    update private.article_embedding_worker_lease
    set owner = ${owner}, lease_until = now() + ${LEASE_MINUTES} * interval '1 minute'
    where singleton and (lease_until is null or lease_until <= now())
    returning owner`
  if (!lease) return totals

  try {
    const deadline = Date.now() + BATCH_BUDGET_MS
    for (let batch = 0; Date.now() < deadline; batch++) {
      if (batch > 0) {
        const [renewed] = await sql<{ owner: string }[]>`
          update private.article_embedding_worker_lease
          set lease_until = now() + ${LEASE_MINUTES} * interval '1 minute'
          where singleton and owner = ${owner} and lease_until > now()
          returning owner`
        if (!renewed) break
      }

      const rows = await withExtendedTimeout(
        sql,
        (tx) =>
          tx<PendingEmbeddingRow[]>`
          with pending as (
            select a.id, coalesce(a.published_at, a.first_seen_at) as sort_at
            from public.signal_articles a
            left join private.article_embeddings e on e.article_id = a.id
            where a.source in ${tx(sourceIds)}
              and coalesce(a.published_at, a.first_seen_at) >= now() - ${ARTICLE_EMBEDDING_RETENTION_DAYS} * interval '1 day'
              and (e.article_id is null or e.embedded_at < a.content_updated_at)
            order by coalesce(a.published_at, a.first_seen_at) desc, a.id
            limit ${BATCH_SIZE}
          )
          select a.id, a.title, private.news_event_excerpt(a.summary, a.content_html) as excerpt, e.content_hash
          from pending p
          join public.signal_articles a on a.id = p.id
          left join private.article_embeddings e on e.article_id = p.id
          order by p.sort_at desc, a.id`
      )
      if (!rows.length) break

      const touchedIds: string[] = []
      const upsertEntries: UpsertEntry[] = []
      const toEmbed: { article_id: string; content_hash: string; text: string }[] = []

      for (const row of rows) {
        const excerpt = row.excerpt ?? ''
        const contentHash = vectorCacheKey({ title: row.title, excerpt })
        if (row.content_hash === contentHash) {
          touchedIds.push(row.id)
          continue
        }
        const cached = await readVector(contentHash)
        if (cached) {
          upsertEntries.push({
            kind: 'reused',
            row: {
              article_id: row.id,
              content_hash: contentHash,
              embedding: serializeEmbedding(cached)
            }
          })
          continue
        }
        toEmbed.push({
          article_id: row.id,
          content_hash: contentHash,
          text: `${row.title}\n${excerpt}`
        })
      }

      let embedFailed = false
      if (toEmbed.length) {
        try {
          const vectors = await embedTexts(
            toEmbed.map((item) => item.text),
            AbortSignal.timeout(EMBED_TIMEOUT_MS),
            'search-embed'
          )
          for (let i = 0; i < toEmbed.length; i++) {
            upsertEntries.push({
              kind: 'embedded',
              row: {
                article_id: toEmbed[i].article_id,
                content_hash: toEmbed[i].content_hash,
                embedding: serializeEmbedding(vectors[i])
              }
            })
          }
        } catch {
          // shortcut: a permanently rejected text stalls the queue head; add per-row failure tracking if logs show it.
          totals.failed += toEmbed.length
          embedFailed = true
        }
      }

      if (touchedIds.length) {
        await withExtendedTimeout(
          sql,
          (tx) =>
            tx`
            update private.article_embeddings
            set embedded_at = now()
            where article_id in ${tx(touchedIds)}`
        )
        totals.touched += touchedIds.length
      }

      for (let offset = 0; offset < upsertEntries.length; offset += UPSERT_CHUNK_SIZE) {
        const chunk = upsertEntries.slice(offset, offset + UPSERT_CHUNK_SIZE)
        const payload = JSON.stringify(chunk.map((entry) => entry.row))
        await withExtendedTimeout(
          sql,
          (tx) =>
            tx`
            insert into private.article_embeddings(article_id, content_hash, embedding)
            select r.article_id, r.content_hash, r.embedding::halfvec(1024)
            from jsonb_to_recordset(${payload}::text::jsonb)
              as r(article_id uuid, content_hash text, embedding text)
            join public.signal_articles a on a.id = r.article_id
            on conflict(article_id) do update
              set content_hash = excluded.content_hash,
                  embedding = excluded.embedding,
                  embedded_at = now()`
        )
        for (const entry of chunk) {
          totals[entry.kind]++
        }
      }

      if (embedFailed || rows.length < BATCH_SIZE) break
    }

    return totals
  } finally {
    await sql`
      update private.article_embedding_worker_lease
      set owner = null, lease_until = null
      where singleton and owner = ${owner}`.catch(() => {})
  }
}
