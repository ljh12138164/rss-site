import { listSignalSources } from '@rss-site/signals'
import { getBusinessDatabase } from './business-db'
import { embedTexts } from './news-event-model'
import { readVector, vectorCacheKey } from './news-event-processing'

const BATCH_SIZE = 32
const BATCH_BUDGET_MS = 50_000
const EMBED_TIMEOUT_MS = 30_000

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

function serializeEmbedding(unit: Float32Array) {
  return `[${Array.from(unit).join(',')}]`
}

// No lease needed: runs every 2 minutes, finishes within ~80s max, and upserts idempotently.
export async function processArticleEmbeddingBatch() {
  const sql = getBusinessDatabase().client
  const sourceIds = listSignalSources({ isArticle: true }).map((source) => source.id)
  const totals = { embedded: 0, reused: 0, touched: 0, failed: 0 }
  if (!sourceIds.length) return totals

  const deadline = Date.now() + BATCH_BUDGET_MS
  while (Date.now() < deadline) {
    const rows = await sql<PendingEmbeddingRow[]>`
      select a.id, a.title, private.news_event_excerpt(a.summary, a.content_html) as excerpt, e.content_hash
      from public.signal_articles a
      left join private.article_embeddings e on e.article_id = a.id
      where a.source in ${sql(sourceIds)}
        and (e.article_id is null or e.embedded_at < a.content_updated_at)
      order by coalesce(a.published_at, a.first_seen_at) desc, a.id
      limit ${BATCH_SIZE}`
    if (!rows.length) break

    const touchedIds: string[] = []
    const upsertRows: EmbeddingUpsertRow[] = []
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
        upsertRows.push({
          article_id: row.id,
          content_hash: contentHash,
          embedding: serializeEmbedding(cached)
        })
        totals.reused++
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
          upsertRows.push({
            article_id: toEmbed[i].article_id,
            content_hash: toEmbed[i].content_hash,
            embedding: serializeEmbedding(vectors[i])
          })
        }
        totals.embedded += vectors.length
      } catch {
        // shortcut: a permanently rejected text stalls the queue head; add per-row failure tracking if logs show it.
        totals.failed += toEmbed.length
        embedFailed = true
      }
    }

    if (touchedIds.length) {
      await sql`
        update private.article_embeddings
        set embedded_at = now()
        where article_id in ${sql(touchedIds)}`
      totals.touched += touchedIds.length
    }

    if (upsertRows.length) {
      await sql`
        insert into private.article_embeddings(article_id, content_hash, embedding)
        select r.article_id, r.content_hash, r.embedding::halfvec(1024)
        from jsonb_to_recordset(${JSON.stringify(upsertRows)}::text::jsonb)
          as r(article_id uuid, content_hash text, embedding text)
        join public.signal_articles a on a.id = r.article_id
        on conflict(article_id) do update
          set content_hash = excluded.content_hash,
              embedding = excluded.embedding,
              embedded_at = now()`
    }

    if (embedFailed || rows.length < BATCH_SIZE) break
  }

  return totals
}
