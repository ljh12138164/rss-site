import { StrictMode } from 'react'
import { renderToString } from 'react-dom/server'
import { I18nextProvider } from 'react-i18next'
import type { StaticRouterProps } from 'react-router-dom'
import * as ReactRouterDom from 'react-router-dom'
import { AppShell } from './App'
import clientAssets from './entry-client.tsx?assets=client'
import serverAssets from './entry-server.tsx?assets=ssr'
import { createSsrI18n } from './i18n'
import { buildLeaderboardFaqItems } from './lib/leaderboard'
import {
  articleDescription,
  createArticleStructuredData,
  createDailyReportStructuredData,
  createEventStructuredData,
  createHomepageStructuredData,
  createLeaderboardStructuredData,
  createModelDetailStructuredData,
  createSkillStructuredData,
  type SeoMetadata,
  SITE_DESCRIPTION,
  SITE_HOME_TITLE,
  SITE_NAME,
  toMetaTitle
} from './lib/seo'
import { InitialDataProvider, type InitialPageData } from './ssr-data'

const StaticRouter =
  ReactRouterDom.StaticRouter ??
  (
    ReactRouterDom as unknown as {
      default?: { StaticRouter: React.ComponentType<StaticRouterProps> }
    }
  ).default?.StaticRouter ??
  ReactRouterDom.StaticRouter

const API_INTERNAL = (process.env.API_INTERNAL_URL || 'http://web:3000').replace(/\/$/, '')
const SITE_ORIGIN = (process.env.SITE_URL || 'https://news.ljhboard.cn').replace(/\/$/, '')

const PUBLIC_DYNAMIC_CACHE_ROUTES = new Set([
  '/',
  '/daily',
  '/ai',
  '/technology',
  '/news',
  '/social',
  '/finance',
  '/games',
  '/github',
  '/skills',
  '/ai/events'
])
const SECTIONS = new Set(['ai', 'technology', 'news', 'social', 'finance', 'games'])

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem("theme")||"dark";var d=t==="dark"||(t==="system"&&window.matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",d);document.documentElement.style.colorScheme=d?"dark":"light";}catch(e){}})();`

function esc(v: string): string {
  return v
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

function escJson(v: unknown): string {
  return JSON.stringify(v).replaceAll('<', '\\u003c')
}

async function fetchPageJSON(path: string): Promise<{ status: number; data: any }> {
  try {
    const res = await fetch(`${API_INTERNAL}${path}`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(8000)
    })
    const data = await res.json().catch(() => null)
    return { status: res.status, data }
  } catch {
    return { status: 503, data: null }
  }
}

function renderAssets() {
  const assets = clientAssets.merge(serverAssets)
  const cssHrefs = assets.css.map((c) => c.href).filter((h) => !h.includes('vendor-media'))
  const jsHrefs = assets.js
    .map((j) => j.href)
    .filter(
      (h) => !/(?:vendor-mermaid|vendor-media|vendor-editor|katex|cover-image-lightbox)/.test(h)
    )
  const cssTags = cssHrefs.map((h) => `<link rel="stylesheet" href="${esc(h)}" />`).join('')
  const preloadTags = jsHrefs.map((h) => `<link rel="modulepreload" href="${esc(h)}" />`).join('')
  const entry = assets.entry ? `<script type="module" src="${esc(assets.entry)}"></script>` : ''
  const linkHeader = cssHrefs.map((h) => `<${h}>; rel=preload; as=style`).join(', ')
  return { cssTags, preloadTags, entry, linkHeader }
}

function buildHead(seo: SeoMetadata, assets: ReturnType<typeof renderAssets>): string {
  const jsonLd = seo.jsonLd.length
    ? `<script id="seo-jsonld" type="application/ld+json">${escJson(seo.jsonLd)}</script>`
    : ''
  const mdAlt = seo.markdownAlternate
    ? `<link rel="alternate" type="text/markdown" href="${esc(seo.markdownAlternate)}" />`
    : ''
  return [
    `<meta charset="utf-8" />`,
    `<meta name="viewport" content="width=device-width, initial-scale=1" />`,
    `<meta name="msvalidate.01" content="1D97E9469470F8C3242E298438BF37AD" />`,
    `<meta name="baidu-site-verification" content="codeva-DbvPspLmOE" />`,
    `<meta name="description" content="${esc(seo.description)}" />`,
    `<meta name="robots" content="${esc(seo.robots ?? 'index, follow')}" />`,
    `<meta property="og:type" content="${seo.type ?? 'website'}" />`,
    `<meta property="og:locale" content="zh_CN" />`,
    `<meta property="og:site_name" content="${esc(SITE_NAME)}" />`,
    `<meta property="og:title" content="${esc(seo.title)}" />`,
    `<meta property="og:description" content="${esc(seo.description)}" />`,
    `<meta property="og:url" content="${esc(seo.canonicalUrl)}" />`,
    seo.image ? `<meta property="og:image" content="${esc(seo.image)}" />` : '',
    `<meta name="twitter:card" content="${seo.image ? 'summary_large_image' : 'summary'}" />`,
    `<meta name="twitter:title" content="${esc(seo.title)}" />`,
    `<meta name="twitter:description" content="${esc(seo.description)}" />`,
    `<link rel="canonical" href="${esc(seo.canonicalUrl)}" />`,
    mdAlt,
    `<link rel="icon" href="/icon.svg?v=2" type="image/svg+xml" />`,
    `<link rel="shortcut icon" href="/favicon.ico?v=2" />`,
    `<link rel="alternate" type="application/rss+xml" title="今日热点 · 每日日报 RSS" href="/feeds/daily.xml" />`,
    `<link rel="alternate" type="application/rss+xml" title="今日热点 · AI 动态 RSS" href="/feeds/ai.xml" />`,
    `<link rel="alternate" type="application/rss+xml" title="今日热点 · 科技热点 RSS" href="/feeds/technology.xml" />`,
    `<title>${esc(seo.title)}</title>`,
    `<script>${THEME_INIT_SCRIPT}</script>`,
    assets.cssTags,
    assets.preloadTags,
    jsonLd
  ]
    .filter(Boolean)
    .join('\n    ')
}

export default {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url)
    const pathname = url.pathname
    const locale: 'zh-CN' | 'en' = url.searchParams.get('lang') === 'en' ? 'en' : 'zh-CN'
    const canonical = `${SITE_ORIGIN}${pathname}`
    let status = 200
    let initialData: InitialPageData = { route: 'not-found', locale, pathname, status: 404 }
    let seo: SeoMetadata = {
      title: `页面不存在 · ${SITE_NAME}`,
      description: SITE_DESCRIPTION,
      canonicalUrl: canonical,
      robots: 'noindex, follow',
      jsonLd: []
    }
    let noIndexHeader = false
    let varyAccept = false

    const parts = pathname.split('/').filter(Boolean)

    if (pathname === '/') {
      const [homeRes, lbRes] = await Promise.all([
        fetchPageJSON('/internal/pages/home'),
        fetchPageJSON('/internal/pages/leaderboard?category=overall')
      ])
      const payload = homeRes.data ?? {
        ranking: { state: 'unavailable' },
        sections: [],
        latestDaily: null
      }
      payload.topModels = (lbRes.data?.items ?? []).slice(0, 5)
      initialData = { route: 'home', locale, pathname, payload }
      seo = {
        title: SITE_HOME_TITLE,
        description: SITE_DESCRIPTION,
        canonicalUrl: `${SITE_ORIGIN}/`,
        jsonLd: [createHomepageStructuredData(`${SITE_ORIGIN}/`)]
      }
    } else if (pathname === '/daily' || (parts[0] === 'daily' && parts.length === 2)) {
      const date = parts[1]
      const res = await fetchPageJSON(
        date ? `/internal/pages/daily/${encodeURIComponent(date)}` : '/internal/pages/daily'
      )
      if (res.status === 200 && res.data?.report) {
        const rep = res.data.report
        const desc = rep.content?.overview?.text || SITE_DESCRIPTION
        const citations = (rep.sources ?? []).map((s: any) => s.url).filter(Boolean)
        initialData = {
          route: date ? 'daily-detail' : 'daily',
          locale,
          pathname,
          payload: res.data
        }
        seo = {
          title: `${toMetaTitle(`${rep.reportDate} 日报 · ${rep.title}`)} · ${SITE_NAME}`,
          description: desc,
          canonicalUrl: `${SITE_ORIGIN}/daily/${rep.reportDate}`,
          type: 'article',
          publishedTime: rep.publishedAt,
          jsonLd: [
            createDailyReportStructuredData({
              canonical: `${SITE_ORIGIN}/daily/${rep.reportDate}`,
              reportDate: rep.reportDate,
              title: rep.title,
              description: desc,
              publishedAt: rep.publishedAt,
              citations
            })
          ]
        }
      } else {
        status = 404
      }
    } else if (pathname === '/ai/events' || pathname === '/ai/events/archive') {
      const isArchive = pathname.endsWith('/archive')
      const res = await fetchPageJSON('/internal/pages/ai/events')
      initialData = {
        route: isArchive ? 'ai-events-archive' : 'ai-events',
        locale,
        pathname,
        payload: res.data ?? { items: [], nextCursor: null }
      }
      noIndexHeader = isArchive
      seo = {
        title: `AI 时间轴 · ${SITE_NAME}`,
        description: '按时间脉络整理的 AI 行业关键事件与一手出处。',
        canonicalUrl: canonical,
        robots: isArchive ? 'noindex, follow' : 'index, follow',
        jsonLd: []
      }
    } else if (parts[0] === 'ai' && parts[1] === 'events' && parts.length === 3) {
      const res = await fetchPageJSON(`/internal/pages/ai/events/${encodeURIComponent(parts[2])}`)
      if (res.status === 200 && res.data?.event) {
        const ev = res.data.event
        initialData = { route: 'ai-event-detail', locale, pathname, payload: res.data }
        seo = {
          title: `${toMetaTitle(ev.title)} · ${SITE_NAME}`,
          description: ev.summary || SITE_DESCRIPTION,
          canonicalUrl: canonical,
          type: 'article',
          jsonLd: [
            createEventStructuredData({
              canonical,
              title: ev.title,
              description: ev.summary,
              publishedAt: ev.first_published_at,
              modifiedAt: ev.updated_at,
              language: 'zh-CN',
              citations: (res.data.sources ?? []).map((s: any) => s.url).filter(Boolean)
            })
          ]
        }
      } else {
        status = res.status === 410 ? 410 : 404
      }
    } else if (pathname === '/news/events') {
      const res = await fetchPageJSON('/internal/pages/news/events')
      initialData = { route: 'news-events', locale, pathname, payload: res.data ?? { items: [] } }
      seo = {
        title: `事件脉络 · ${SITE_NAME}`,
        description: '跨媒体聚类的国内新闻事件进展时间线。',
        canonicalUrl: canonical,
        jsonLd: []
      }
    } else if (parts[0] === 'news' && parts[1] === 'events' && parts.length === 3) {
      const res = await fetchPageJSON(`/internal/pages/news/events/${encodeURIComponent(parts[2])}`)
      if (res.status === 200 && res.data?.entries?.length) {
        initialData = { route: 'news-event-detail', locale, pathname, payload: res.data }
        seo = {
          title: `${toMetaTitle(res.data.title)} · ${SITE_NAME}`,
          description: `${res.data.title} 最新进展时间线。`,
          canonicalUrl: canonical,
          jsonLd: []
        }
      } else {
        status = 404
      }
    } else if (pathname === '/github') {
      const res = await fetchPageJSON('/internal/pages/github')
      initialData = {
        route: 'github',
        locale,
        pathname,
        payload: res.data ?? { feed: { state: 'empty' } }
      }
      seo = {
        title: `GitHub 中文开源排行 · ${SITE_NAME}`,
        description: 'GitHub Trending 中文开源项目周榜。',
        canonicalUrl: canonical,
        jsonLd: []
      }
    } else if (pathname === '/skills') {
      const res = await fetchPageJSON('/internal/pages/skills')
      initialData = { route: 'skills', locale, pathname, payload: res.data ?? { feeds: {} } }
      seo = {
        title: `热门 Skills · ${SITE_NAME}`,
        description: 'skills.sh 热门与趋势 AI Agent Skills 榜单与安装命令。',
        canonicalUrl: canonical,
        jsonLd: []
      }
    } else if (parts[0] === 'skills' && parts.length >= 3) {
      const skillId = parts.slice(1).join('/')
      const res = await fetchPageJSON(`/internal/pages/skills/${skillId}`)
      if (res.status === 200 && res.data?.skill) {
        const sk = res.data.skill
        initialData = { route: 'skill-detail', locale, pathname, payload: res.data }
        seo = {
          title: `${toMetaTitle(sk.name)} · Skills · ${SITE_NAME}`,
          description: sk.description || SITE_DESCRIPTION,
          canonicalUrl: canonical,
          jsonLd: [
            createSkillStructuredData({
              canonical,
              name: sk.name,
              description: sk.description || sk.name,
              source: sk.source,
              installUrl: sk.installUrl,
              upstreamUrl: sk.upstreamUrl,
              publishedAt: sk.firstSeenAt,
              modifiedAt: sk.contentSyncedAt
            })
          ]
        }
      } else {
        status = 404
      }
    } else if (pathname === '/leaderboard') {
      const cats = ['overall', 'coding', 'reasoning', 'professional', 'knowledge']
      const results = await Promise.all(
        cats.map((c) => fetchPageJSON(`/internal/pages/leaderboard?category=${c}`))
      )
      const categories: Record<string, any[]> = {}
      cats.forEach((c, i) => {
        categories[c] = results[i].data?.items ?? []
      })
      const updated = new Date().toISOString()
      initialData = { route: 'leaderboard', locale, pathname, payload: { categories } }
      seo = {
        title: `AI 模型评测榜 · ${SITE_NAME}`,
        description: '前沿 AI 大模型综合、编程、科研推理与专业办公 Agent 公开基准排名。',
        canonicalUrl: canonical,
        jsonLd: [
          createLeaderboardStructuredData({
            canonical,
            updatedAt: updated,
            models: categories.overall,
            faqItems: buildLeaderboardFaqItems(categories, updated.slice(0, 10))
          })
        ]
      }
    } else if (parts[0] === 'leaderboard' && parts.length === 2) {
      const res = await fetchPageJSON(`/internal/pages/leaderboard/${encodeURIComponent(parts[1])}`)
      if (res.status === 200 && res.data?.slug) {
        initialData = { route: 'leaderboard-detail', locale, pathname, payload: res.data }
        const desc = `${res.data.name}（${res.data.creator}）综合评测评分 ${res.data.overallScore}，查看各项基准原始分与证据链。`
        seo = {
          title: `${toMetaTitle(res.data.name)} 评测 · ${SITE_NAME}`,
          description: desc,
          canonicalUrl: canonical,
          jsonLd: [
            createModelDetailStructuredData({
              canonical,
              name: res.data.name,
              creator: res.data.creator,
              description: desc,
              releasedAt: res.data.releasedAt
            })
          ]
        }
      } else {
        status = 404
      }
    } else if (parts[0] === 'archive') {
      noIndexHeader = true
      initialData = {
        route: 'section',
        locale,
        pathname,
        payload: { section: { title: '历史归档', path: pathname }, sources: [], feeds: {} }
      }
      seo = {
        title: `归档 · ${SITE_NAME}`,
        description: SITE_DESCRIPTION,
        canonicalUrl: canonical,
        robots: 'noindex, follow',
        jsonLd: []
      }
    } else if (parts.length === 1 && SECTIONS.has(parts[0])) {
      const res = await fetchPageJSON(`/internal/pages/section/${parts[0]}`)
      if (res.status === 200 && res.data?.section) {
        initialData = { route: 'section', locale, pathname, payload: res.data }
        seo = {
          title: `${res.data.section.title} · ${SITE_NAME}`,
          description: res.data.section.description || SITE_DESCRIPTION,
          canonicalUrl: canonical,
          jsonLd: []
        }
      } else {
        status = 404
      }
    } else if (parts.length === 2 && SECTIONS.has(parts[0])) {
      const res = await fetchPageJSON(
        `/internal/pages/source/${parts[0]}/${encodeURIComponent(parts[1])}`
      )
      if (res.status === 200 && res.data?.source) {
        initialData = { route: 'source', locale, pathname, payload: res.data }
        seo = {
          title: `${res.data.source.name} · ${SITE_NAME}`,
          description: res.data.source.description || SITE_DESCRIPTION,
          canonicalUrl: canonical,
          jsonLd: []
        }
      } else {
        status = 404
      }
    } else if (parts.length === 3 && SECTIONS.has(parts[0])) {
      varyAccept = true
      const res = await fetchPageJSON(
        `/internal/pages/article/${parts[0]}/${encodeURIComponent(parts[1])}/${encodeURIComponent(parts[2])}`
      )
      if (res.status === 200 && res.data?.status === 301 && res.data?.redirect) {
        return Response.redirect(`${SITE_ORIGIN}${res.data.redirect}`, 301)
      }
      if (res.status === 200 && res.data?.article) {
        const a = res.data.article
        const src = res.data.source
        const sec = res.data.section
        const artCanon = `${SITE_ORIGIN}${res.data.canonicalPath}`
        const desc = articleDescription(a.summary, a.contentHtml ?? '') ?? SITE_DESCRIPTION
        initialData = { route: 'article', locale, pathname, payload: res.data }
        seo = {
          title: `${toMetaTitle(a.title)} · ${SITE_NAME}`,
          description: desc,
          canonicalUrl: artCanon,
          robots: a.isIndexable ? 'index, follow' : 'noindex, follow',
          type: 'article',
          image: a.imageUrl?.startsWith('https://') ? a.imageUrl : undefined,
          publishedTime: a.publishedAt ?? undefined,
          modifiedTime: a.lastSeenAt,
          markdownAlternate: `${SITE_ORIGIN}/md${res.data.canonicalPath}.md`,
          jsonLd: [
            createArticleStructuredData({
              type: sec.id === 'news' ? 'NewsArticle' : 'TechArticle',
              canonical: artCanon,
              title: a.title,
              description: desc,
              sourceUrl: a.url,
              sourceName: src.name,
              sectionName: sec.title,
              sectionPath: sec.path,
              sourcePath: `${sec.path}/${src.id}`,
              publishedAt: a.publishedAt ?? undefined,
              modifiedAt: a.lastSeenAt,
              author: a.author ?? undefined,
              image: a.imageUrl?.startsWith('https://') ? a.imageUrl : undefined,
              language: 'zh-CN'
            })
          ]
        }
      } else {
        status = res.status === 410 ? 410 : 404
      }
    } else if (
      ['about', 'privacy', 'mcp', 'out', 'reading-list', 'following', 'admin'].includes(
        parts[0] ?? ''
      ) &&
      parts.length === 1
    ) {
      const route = parts[0]
      const titles: Record<string, string> = {
        about: '关于本站',
        privacy: '隐私说明',
        mcp: 'MCP 服务接入文档',
        out: '外部链接跳转',
        'reading-list': '稍后阅读',
        following: '关注源',
        admin: '文章管理'
      }
      initialData = { route, locale, pathname, payload: {} }
      noIndexHeader = ['out', 'reading-list', 'following', 'admin'].includes(route)
      seo = {
        title: `${titles[route]} · ${SITE_NAME}`,
        description: SITE_DESCRIPTION,
        canonicalUrl: canonical,
        robots: noIndexHeader ? 'noindex, follow' : 'index, follow',
        jsonLd: []
      }
    }

    const ssrI18n = createSsrI18n(locale)
    const appHtml = renderToString(
      <StrictMode>
        <I18nextProvider i18n={ssrI18n}>
          <InitialDataProvider value={initialData}>
            <StaticRouter location={url.pathname + url.search}>
              <AppShell />
            </StaticRouter>
          </InitialDataProvider>
        </I18nextProvider>
      </StrictMode>
    )

    const assets = renderAssets()
    const html = `<!doctype html>
<html lang="${locale}">
  <head>
    ${buildHead(seo, assets)}
  </head>
  <body>
    <div id="root">${appHtml}</div>
    <script id="__INITIAL_DATA__" type="application/json">${escJson(initialData)}</script>
    ${assets.entry}
  </body>
</html>`

    const headers: Record<string, string> = {
      'content-type': 'text/html; charset=utf-8',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'strict-origin-when-cross-origin',
      'x-frame-options': 'DENY',
      'cross-origin-opener-policy': 'same-origin',
      'strict-transport-security': 'max-age=31536000; includeSubDomains',
      'permissions-policy': 'camera=(), microphone=(), geolocation=()'
    }
    if (assets.linkHeader) {
      headers.link = assets.linkHeader
    }
    if (varyAccept) {
      headers.vary = 'Accept'
    }
    if (noIndexHeader) {
      headers['x-robots-tag'] = 'noindex, follow'
    }
    // Strictly match deploy-rss-site $news_reject regex for Nginx microcache!
    if (status === 200 && PUBLIC_DYNAMIC_CACHE_ROUTES.has(pathname)) {
      headers['cache-control'] = 'public, max-age=0, s-maxage=300, stale-while-revalidate=600'
      headers['cloudflare-cdn-cache-control'] = 'public, max-age=300, stale-while-revalidate=600'
    } else if (status >= 400 || pathname.startsWith('/admin') || pathname.startsWith('/out')) {
      headers['cache-control'] = 'no-store'
    } else if (pathname.startsWith('/news/events') || pathname.startsWith('/leaderboard/')) {
      headers['cache-control'] = 'public, max-age=0, s-maxage=60, stale-while-revalidate=300'
      headers['cloudflare-cdn-cache-control'] = 'no-store'
    } else {
      headers['cache-control'] = 'public, max-age=0, s-maxage=300, stale-while-revalidate=600'
    }

    return new Response(html, { status, headers })
  }
}
