import { createHash } from 'node:crypto'
import { renderArticleContent } from './article-content'
import { type ArticleSummary, extractNewsSummary, isArticleSummary } from './article-summary-result'
import { articleSummaryText, hasSummaryLength } from './article-summary-text'
import { getBusinessDatabase } from './business-db'
import { logNewsFailure } from './news-event-log'
import { summarizeInteractiveArticle } from './news-event-model'
import { readResultCache, writeResultCache } from './redis-cache'
import { DEFAULT_LOCALE, type SiteLocale } from './site-locale'

const maxHtmlBytes = 64 * 1024
const maxTextLength = 12_000
const cacheTtl = 7 * 24 * 60 * 60
let macBusy = false

export async function readMacArticleSummary(
  id: string,
  signal: AbortSignal,
  locale: SiteLocale = DEFAULT_LOCALE
): Promise<ArticleSummary | null> {
  // Bound interactive Mac work independently of the automatic queue.
  if (macBusy) return null
  macBusy = true
  try {
    signal.throwIfAborted()
    const sql = getBusinessDatabase().client
    const [row] = await sql<
      {
        title: string
        url: string
        content_html: string | null
        summary: string | null
        oversized: boolean
        result: unknown
      }[]
    >`select a.title, a.url,
        case when octet_length(a.content_html) <= ${maxHtmlBytes} then a.content_html end as content_html,
        case when octet_length(a.summary) <= ${maxHtmlBytes} then a.summary end as summary,
        (coalesce(octet_length(a.content_html), 0) > ${maxHtmlBytes}
          or coalesce(octet_length(a.summary), 0) > ${maxHtmlBytes}) as oversized,
        j.result
      from public.signal_articles a
      left join private.news_article_summaries j on j.article_id = a.id and j.finished
      where a.id = ${id}`
    signal.throwIfAborted()
    if (!row) return null
    const automatic = extractNewsSummary(row.result, locale)
    if (automatic) return automatic
    if (row.oversized) return null
    const toText = (html: string) => articleSummaryText(renderArticleContent(html, row.url))
    const body = toText(row.content_html ?? '')
    const basis = body ? 'content' : 'excerpt'
    const text = body || toText(row.summary ?? '')
    if (text.length > maxTextLength || !hasSummaryLength(text)) return null
    const digest = createHash('sha256')
      .update(JSON.stringify([row.title, text, basis]))
      .digest('hex')
    const key = `rss-site:interactive-mac-summary:v1:${locale}:${id}:${digest}`
    const cached = await readResultCache(key, isArticleSummary)
    signal.throwIfAborted()
    if (cached) return cached
    const generated = await summarizeInteractiveArticle(
      row.title,
      text,
      basis,
      locale,
      AbortSignal.any([signal, AbortSignal.timeout(55_000)])
    )
    signal.throwIfAborted()
    await writeResultCache(key, generated, cacheTtl)
    return generated
  } catch (error) {
    // The independent Agent still handles missing/oversized input and model/network errors.
    signal.throwIfAborted()
    logNewsFailure('interactive-summary', error)
    return null
  } finally {
    macBusy = false
  }
}
