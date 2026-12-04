import { isArticleSummary } from './article-summary-result'
import { getBusinessDatabase } from './business-db'
import { readResultCache, writeResultCache } from './redis-cache'

const ttlSeconds = 7 * 24 * 60 * 60

export async function readNewsSummary(id: string) {
  const sql = getBusinessDatabase().client
  const [row] = await sql`select revision from private.news_article_summaries
    where article_id=${id} and result is not null`
  if (!row) return null

  const key = `rss-site:news-summary:${id}:${row.revision}`
  const cached = await readResultCache(key, isArticleSummary)
  if (cached) return cached

  const [stored] = await sql`select result from private.news_article_summaries
    where article_id=${id} and revision=${row.revision}`
  if (!isArticleSummary(stored?.result)) return null
  await writeResultCache(key, stored.result, ttlSeconds)
  return stored.result
}
