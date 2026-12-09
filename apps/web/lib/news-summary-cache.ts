import { extractNewsSummary, isArticleSummary } from './article-summary-result'
import { getBusinessDatabase } from './business-db'
import { readResultCache, writeResultCache } from './redis-cache'
import { DEFAULT_LOCALE, type SiteLocale } from './site-locale'

const ttlSeconds = 7 * 24 * 60 * 60

export async function readNewsSummary(id: string, locale: SiteLocale = DEFAULT_LOCALE) {
  const sql = getBusinessDatabase().client
  const [row] = await sql`select revision from private.news_article_summaries
    where article_id=${id} and result is not null`
  if (!row) return null

  const key =
    locale === DEFAULT_LOCALE
      ? `rss-site:news-summary:${id}:${row.revision}`
      : `rss-site:news-summary:${locale}:${id}:${row.revision}`
  const cached = await readResultCache(key, isArticleSummary)
  if (cached) return cached

  const [stored] = await sql`select result from private.news_article_summaries
    where article_id=${id} and revision=${row.revision}`
  const summary = extractNewsSummary(stored?.result, locale)
  if (!summary) return null
  await writeResultCache(key, summary, ttlSeconds)
  return summary
}
