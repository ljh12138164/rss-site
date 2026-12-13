import { convert } from 'markdown-for-agents'
import { renderArticleContent } from '../../../../../lib/article-content'
import {
  articleSource,
  canIndexArticleSource,
  createArticlePath,
  normalizeArticleSlugSegment
} from '../../../../../lib/article-route'
import { readContentStatus } from '../../../../../lib/business-queries'
import {
  createResultCacheKey,
  readResultCache,
  writeResultCache
} from '../../../../../lib/redis-cache'
import { getNewsArticle, type SignalArticle } from '../../../../../lib/signal-article'
import { siteUrl } from '../../../../../lib/site-url'

export const dynamic = 'force-dynamic'

const pending = new Map<string, Promise<string>>()
async function articleBody(article: SignalArticle, section: string) {
  if (!article.contentHtml) return ''
  const html = article.contentHtml
  const key = createResultCacheKey('article-markdown', 'v1', [
    article.id,
    article.url,
    section,
    html
  ])
  const existing = pending.get(key)
  if (existing) return existing
  const task = (async () => {
    const cached = await readResultCache(key, (value): value is string => typeof value === 'string')
    if (cached !== null) return cached
    const clean = renderArticleContent(html, article.url, section)
    if (!clean) return ''
    const body = convert(clean, { frontmatter: false, baseUrl: article.url }).markdown.trim()
    if (body && Buffer.byteLength(body) <= 128 * 1024) await writeResultCache(key, body, 600)
    return body
  })()
  pending.set(key, task)
  try {
    return await task
  } finally {
    pending.delete(key)
  }
}

function plain(value: string) {
  return value
    .replace(/\s+/g, ' ')
    .replace(/[\\*_\x60[\]<>]/g, '\\$&')
    .trim()
}

type Params = { section: string; source: string; slug: string }
export async function GET(request: Request, { params }: { params: Promise<Params> }) {
  const { section, source, slug } = await params
  const headers = new Headers({
    Vary: 'Accept',
    'Cache-Control': 'private, no-store',
    'Cloudflare-CDN-Cache-Control': 'no-store',
    'X-Robots-Tag': 'noindex, follow',
    'X-Content-Type-Options': 'nosniff'
  })
  function error(status: number) {
    return new Response(null, { status, headers })
  }
  const entry = articleSource(source)
  if (!entry || entry.section.id !== section || !slug.endsWith('.md')) return error(404)
  const normalized = normalizeArticleSlugSegment(encodeURIComponent(slug.slice(0, -3)))
  if (normalized.kind !== 'ok') return error(404)
  try {
    const status = await readContentStatus('news', normalized.id, source, section)
    if (status !== 200) return error(status)
    const article = await getNewsArticle(normalized.id, entry.source.id)
    if (!article) return error(404)
    const path = createArticlePath(article.source, article.title, article.id)
    const canonical = siteUrl(path)
    headers.set('Content-Type', 'text/markdown; charset=utf-8')
    headers.set('Link', `<${canonical}>; rel="canonical"`)
    headers.set('Content-Location', siteUrl(`/md${path}.md`))
    if (
      request.headers.get('x-article-negotiated') === '1' &&
      article.isIndexable &&
      canIndexArticleSource(article.source)
    )
      headers.delete('X-Robots-Tag')
    if (request.method === 'HEAD') return new Response(null, { headers })
    const body = await articleBody(article, section)
    const text = `${[
      `# ${plain(article.title)}`,
      `来源：${plain(entry.source.name)}`,
      article.author && `作者：${plain(article.author)}`,
      article.publishedAt && `发布时间：${article.publishedAt.toISOString()}`,
      `站内详情：<${canonical}>`,
      /^https?:\/\//i.test(article.url) && `原文：<${new URL(article.url).href}>`,
      body || (article.summary && `摘要：${plain(article.summary)}`)
    ]
      .filter(Boolean)
      .join('\n\n')}\n`
    return new Response(text, { headers })
  } catch {
    headers.set('Retry-After', '60')
    return error(503)
  }
}
