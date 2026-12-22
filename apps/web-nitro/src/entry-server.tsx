import { StrictMode } from 'react'
import { renderToString } from 'react-dom/server'
import { I18nextProvider } from 'react-i18next'
import type { StaticRouterProps } from 'react-router-dom'
import * as ReactRouterDom from 'react-router-dom'
import { AppShell } from './App'
import clientAssets from './entry-client.tsx?assets=client'
import serverAssets from './entry-server.tsx?assets=ssr'
import { createSsrI18n } from './i18n'
import { looksLikeEnglish } from './lib/article-language'
import { hasBilibiliDescription } from './lib/bilibili-video'
import { isSafeExternalImageUrl } from './lib/image-proxy'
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
  toMetaDescription,
  toMetaTitle
} from './lib/seo'
import { aiSourcePageText } from './lib/source-page-text'
import { InitialDataProvider, type InitialPageData } from './ssr-data'

const StaticRouter =
  ReactRouterDom.StaticRouter ??
  (
    ReactRouterDom as unknown as {
      default?: { StaticRouter: React.ComponentType<StaticRouterProps> }
    }
  ).default?.StaticRouter ??
  ReactRouterDom.StaticRouter

const API_INTERNAL = (process.env.API_INTERNAL_URL || 'http://rss-site-api:3000').replace(/\/$/, '')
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

const SECTION_SEO: Record<string, { title: string; description: string }> = {
  ai: {
    title: 'AI 新闻与大模型最新发布',
    description:
      '追踪大模型发布、产品更新和研究进展，汇集 OpenAI、ChatGPT、Claude、DeepSeek、Gemini 与通义千问等来源，可按平台查看原文或订阅 RSS。'
  },
  technology: {
    title: '科技开发热点与极客资讯',
    description:
      '聚合 GitHub Blog、Hacker News、V2EX、InfoQ、36氪与少数派等开发者社区及科技媒体最新动态，追踪编程工程、开源项目与前沿技术报道。'
  },
  news: {
    title: '国内要闻与实时热点新闻',
    description:
      '汇集新华社、央视新闻、中新网、澎湃新闻、界面新闻与百度热搜的权威媒体报道与社会热点，附事件时间线与原文出处。'
  },
  social: {
    title: '社交平台热榜与社区热议',
    description:
      '汇集哔哩哔哩、知乎、酷安、虎扑、少数派与今日头条的实时热搜榜单与热门话题，一站掌握社交平台讨论风向。'
  },
  finance: {
    title: '实时财经快讯与宏观市场要闻',
    description:
      '按时间查看财联社、金十数据与华尔街见闻的市场快讯，追踪宏观政策、公司公告和行业动态，并可回到报道原文核对细节。'
  },
  games: {
    title: '今日游戏热点与独立游戏资讯',
    description:
      '查看今天的主机、单机与独立游戏新闻。按来源浏览 3DM、机核和游民星空的报道，或从 indienova 与 80 Level 了解游戏开发。'
  }
}

const STATIC_PAGE_SEO: Record<
  string,
  { title: string; description: string; robots?: string; noIndexHeader?: boolean }
> = {
  about: {
    title: '关于今日热点（AI 热榜）',
    description:
      '了解今日热点（AI 热榜）的信源收录标准、AI 日报生成机制、时间线串联与 RSS / MCP 订阅方式。'
  },
  privacy: {
    title: '隐私说明',
    description: '了解浏览 AI 热榜时的主题偏好、搜索请求及第三方链接如何处理。'
  },
  mcp: {
    title: '接入 MCP 服务',
    description:
      '在 Codex CLI、Claude Code、Cursor、Claude Desktop 等客户端接入今日热点 MCP 服务，按平台或分类查询最新 100 条热点。'
  },
  out: {
    title: '即将离开本站',
    description: '确认目标地址后继续访问第三方原文。',
    robots: 'noindex, nofollow',
    noIndexHeader: true
  },
  'reading-list': {
    title: '稍后阅读',
    description: '保存在本地浏览器中的收藏文章与阅读记录。',
    robots: 'noindex, follow',
    noIndexHeader: true
  },
  following: {
    title: '关注源',
    description: '管理你关注与隐藏的信源，按时间浏览订阅更新。',
    robots: 'noindex, follow',
    noIndexHeader: true
  },
  admin: {
    title: '文章管理',
    description: '热点更新管理工作台。',
    robots: 'noindex, follow',
    noIndexHeader: true
  }
}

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
        jsonLd: [createHomepageStructuredData(`${SITE_ORIGIN}/`, payload.latestDaily?.publishedAt)]
      }
    } else if (pathname === '/daily') {
      const res = await fetchPageJSON('/internal/pages/daily')
      initialData = { route: 'daily', locale, pathname, payload: res.data ?? { report: null } }
      seo = {
        title: `AI 科技早报 · 今日要闻与往期日报 · ${SITE_NAME}`,
        description:
          '每日定时汇总 AI 大模型、科技工程与重要新闻精选摘要，支持按日期回溯往期日报并核对原始报道链接。',
        canonicalUrl: `${SITE_ORIGIN}/daily`,
        jsonLd: []
      }
    } else if (parts[0] === 'daily' && parts.length === 2) {
      const date = parts[1]
      const res = await fetchPageJSON(`/internal/pages/daily/${encodeURIComponent(date)}`)
      if (res.status === 200 && res.data?.report) {
        const rep = res.data.report
        const desc = toMetaDescription(rep.content?.overview?.text) ?? rep.title
        const citations = (rep.sources ?? []).map((s: any) => s.url).filter(Boolean)
        initialData = { route: 'daily-detail', locale, pathname, payload: res.data }
        seo = {
          title: `${toMetaTitle(`${rep.reportDate} AI 科技早报 · ${rep.title}`)} · ${SITE_NAME}`,
          description: desc,
          canonicalUrl: `${SITE_ORIGIN}/daily/${rep.reportDate}`,
          type: 'article',
          publishedTime: rep.publishedAt,
          modifiedTime: rep.publishedAt,
          jsonLd: [
            createDailyReportStructuredData({
              canonical: `${SITE_ORIGIN}/daily/${rep.reportDate}`,
              reportDate: rep.reportDate,
              title: rep.title,
              description: rep.content?.overview?.text ?? rep.title,
              publishedAt: rep.publishedAt,
              citations
            })
          ]
        }
      } else {
        status = 404
      }
    } else if (pathname === '/ai/events') {
      const res = await fetchPageJSON('/internal/pages/ai/events')
      initialData = {
        route: 'ai-events',
        locale,
        pathname,
        payload: res.data ?? { items: [], nextCursor: null }
      }
      seo = {
        title: `AI 大模型与行业事件时间线 · ${SITE_NAME}`,
        description:
          '按时间查看大模型发布、AI 产品更新及行业事件，回顾背景与发展过程，并核对相关新闻或官方出处。',
        canonicalUrl: `${SITE_ORIGIN}/ai/events`,
        jsonLd: []
      }
    } else if (pathname === '/ai/events/archive') {
      const cursor = url.searchParams.get('cursor')
      if (!cursor) {
        return Response.redirect(`${SITE_ORIGIN}/ai/events`, 302)
      }
      const res = await fetchPageJSON(
        `/internal/pages/ai/events?cursor=${encodeURIComponent(cursor)}`
      )
      if (res.status === 200 && res.data?.items?.length) {
        initialData = { route: 'ai-events-archive', locale, pathname, payload: res.data }
        noIndexHeader = true
        seo = {
          title: `AI 时间轴 · 更早事件 · ${SITE_NAME}`,
          description: '回顾更早的 AI 事件、摘要与真实来源。',
          canonicalUrl: `${SITE_ORIGIN}/ai/events/archive?cursor=${encodeURIComponent(cursor)}`,
          robots: 'noindex, follow',
          jsonLd: []
        }
      } else {
        status = 404
      }
    } else if (parts[0] === 'ai' && parts[1] === 'events' && parts.length === 3) {
      const res = await fetchPageJSON(`/internal/pages/ai/events/${encodeURIComponent(parts[2])}`)
      if (res.status === 200 && res.data?.event) {
        const ev = res.data.event
        const language = looksLikeEnglish(`${ev.title}\n${ev.summary ?? ''}`) ? 'en' : 'zh-CN'
        initialData = { route: 'ai-event-detail', locale, pathname, payload: res.data }
        seo = {
          title: `${toMetaTitle(ev.title)} · ${SITE_NAME}`,
          description: toMetaDescription(ev.summary) ?? ev.title,
          canonicalUrl: canonical,
          type: 'article',
          publishedTime: ev.first_published_at,
          modifiedTime: ev.updated_at,
          jsonLd: [
            createEventStructuredData({
              canonical,
              title: ev.title,
              description: ev.summary,
              publishedAt: ev.first_published_at,
              modifiedAt: ev.updated_at,
              language,
              citations: (res.data.sources ?? []).map((s: any) => s.url).filter(Boolean)
            })
          ]
        }
      } else {
        status = res.status === 410 ? 410 : 404
      }
    } else if (pathname === '/news/events') {
      const pageParam = url.searchParams.get('page')
      if (pageParam === '1') {
        return Response.redirect(`${SITE_ORIGIN}/news/events`, 301)
      }
      if (pageParam && !/^[1-9]\d{0,4}$/.test(pageParam)) {
        status = 404
      } else {
        const page = Number(pageParam ?? 1)
        const res = await fetchPageJSON(`/internal/pages/news/events?page=${page}`)
        if (res.status === 200 && (page === 1 || res.data?.items?.length)) {
          initialData = {
            route: 'news-events',
            locale,
            pathname,
            payload: res.data ?? { items: [], page, hasNext: false }
          }
          seo = {
            title: `新闻事件时间线 · ${SITE_NAME}`,
            description: '按时间查看新闻进展、原文摘录和相关报道。',
            canonicalUrl: page === 1 ? canonical : `${canonical}?page=${page}`,
            robots: res.data?.items?.length ? 'index, follow' : 'noindex, follow',
            jsonLd: []
          }
        } else {
          status = 404
        }
      }
    } else if (parts[0] === 'news' && parts[1] === 'events' && parts.length === 3) {
      const res = await fetchPageJSON(`/internal/pages/news/events/${encodeURIComponent(parts[2])}`)
      if (res.status === 200 && res.data?.entries?.length) {
        initialData = { route: 'news-event-detail', locale, pathname, payload: res.data }
        seo = {
          title: `${toMetaTitle(`${res.data.entries[0].title} · 新闻事件时间线`)} · ${SITE_NAME}`,
          description: res.data.entries[0].quote || `${res.data.title} 最新进展时间线。`,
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
        payload: res.data ?? { feed: { state: 'empty' }, articles: { items: [], nextCursor: null } }
      }
      seo = {
        title: `GitHub Trending 中文开源项目周榜 · ${SITE_NAME}`,
        description:
          '查看 GitHub Trending 的中文项目周榜，了解热门开源项目的用途、编程语言、Stars 和 Forks，并直接访问 GitHub 仓库。',
        canonicalUrl: canonical,
        jsonLd: []
      }
    } else if (pathname === '/skills') {
      const res = await fetchPageJSON('/internal/pages/skills')
      const feeds = res.data?.feeds
      const hasFeeds = Boolean(feeds?.['skills-all-time'] && feeds?.['skills-trending'])
      if (res.status !== 200 || !hasFeeds) status = 503
      initialData = {
        route: 'skills',
        locale,
        pathname,
        payload: hasFeeds
          ? res.data
          : {
              feeds: {
                'skills-all-time': { state: 'error' },
                'skills-trending': { state: 'error' }
              }
            }
      }
      seo = {
        title: `热门 AI Agent Skills 精选排行 · ${SITE_NAME}`,
        description:
          '聚合 skills.sh 当前最热门与增长最快的 AI Agent Skills，查看技能文档、安装命令与 GitHub 原始仓库。',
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
          title: `${toMetaTitle(`${sk.name} · 技能说明与安装`)} · ${SITE_NAME}`,
          description: `${sk.description ?? `${sk.name} 的用途与安装方式`}。查看技能文档、安装命令和原始仓库。`,
          canonicalUrl: canonical,
          robots: sk.skillMarkdown ? 'index, follow' : 'noindex, follow',
          jsonLd: [
            createSkillStructuredData({
              canonical,
              name: sk.name,
              description: sk.description ?? `${sk.name} 的用途与安装方式`,
              source: sk.source,
              installUrl: sk.installUrl,
              upstreamUrl: sk.upstreamUrl,
              publishedAt: sk.firstSeenAt,
              modifiedAt: sk.contentSyncedAt ?? sk.lastSeenAt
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
      const now = new Date()
      const updatedAt = now.toISOString()
      const updatedDate = now.toLocaleDateString('sv-SE', { timeZone: 'Asia/Shanghai' })
      const faqItems = buildLeaderboardFaqItems(categories, updatedDate)
      initialData = {
        route: 'leaderboard',
        locale,
        pathname,
        payload: { categories, faqItems, updatedDate }
      }
      seo = {
        title: `AI 大模型排行榜 · 公开基准评测 · ${SITE_NAME}`,
        description:
          '前沿大模型能力排行榜，涵盖代码编程、科研推理、办公 Agent 与知识问答等细分维度的公开基准评测。',
        canonicalUrl: canonical,
        jsonLd: [
          createLeaderboardStructuredData({
            canonical,
            updatedAt,
            models: categories.overall,
            faqItems
          })
        ]
      }
    } else if (parts[0] === 'leaderboard' && parts.length === 2) {
      const res = await fetchPageJSON(`/internal/pages/leaderboard/${encodeURIComponent(parts[1])}`)
      if (res.status === 200 && res.data?.slug) {
        const d = res.data
        const rank = d.rank ? `当前排名第 ${d.rank} 名` : '暂无综合排名'
        const desc = `${d.name}（${d.creator}）综合评分 ${d.overallScore}，${rank}，包含 ${d.evidenceSections?.length ?? 0} 个领域实测明细与基准成绩。`
        initialData = { route: 'leaderboard-detail', locale, pathname, payload: d }
        seo = {
          title: `${toMetaTitle(`${d.name} 评测成绩与证据链`)} · ${SITE_NAME}`,
          description: desc,
          canonicalUrl: canonical,
          type: 'article',
          publishedTime: d.releasedAt || undefined,
          jsonLd: [
            createModelDetailStructuredData({
              canonical,
              name: d.name,
              creator: d.creator,
              description: desc,
              releasedAt: d.releasedAt || undefined
            })
          ]
        }
      } else {
        status = 404
      }
    } else if (parts[0] === 'archive' && (parts.length === 2 || parts.length === 3)) {
      const section = parts[1]
      const source = parts[2]
      const cursor = url.searchParams.get('cursor')
      if (!cursor) {
        return Response.redirect(`${SITE_ORIGIN}/${section}${source ? `/${source}` : ''}`, 302)
      }
      const qs = new URLSearchParams({ section: `/${section}`, cursor })
      if (source) qs.set('source', source)
      const res = await fetchPageJSON(`/internal/pages/archive?${qs.toString()}`)
      if (res.status === 200 && res.data?.page?.items?.length) {
        const label = res.data.source?.name ?? res.data.section?.title ?? section
        noIndexHeader = true
        initialData = { route: 'archive', locale, pathname, payload: res.data }
        seo = {
          title: `${label} 历史文章 · ${SITE_NAME}`,
          description: `浏览${label}的更早文章，查看标题、摘要与原始来源。`,
          canonicalUrl: `${canonical}?cursor=${encodeURIComponent(cursor)}`,
          robots: 'noindex, follow',
          jsonLd: []
        }
      } else {
        status = 404
      }
    } else if (parts.length === 1 && SECTIONS.has(parts[0])) {
      const res = await fetchPageJSON(`/internal/pages/section/${parts[0]}`)
      if (res.status === 200 && res.data?.section) {
        const meta = SECTION_SEO[parts[0]]
        initialData = { route: 'section', locale, pathname, payload: res.data }
        seo = {
          title: `${meta?.title ?? res.data.section.title} · ${SITE_NAME}`,
          description: meta?.description ?? res.data.section.description ?? SITE_DESCRIPTION,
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
        const src = res.data.source
        const meta =
          parts[0] === 'ai'
            ? aiSourcePageText(src)
            : { title: src.name, description: src.description || SITE_DESCRIPTION }
        initialData = { route: 'source', locale, pathname, payload: res.data }
        seo = {
          title: `${meta.title} · ${SITE_NAME}`,
          description: meta.description,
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
        const isBilibili = src.id === 'bilibili'
        const rawDesc = articleDescription(
          a.summary,
          a.summary?.trim() ? '' : (a.contentHtml ?? '')
        )
        const desc = isBilibili && !hasBilibiliDescription(rawDesc) ? a.title : (rawDesc ?? a.title)
        const modifiedAt = a.contentUpdatedAt ?? a.lastSeenAt
        const previewImg =
          a.isIndexable && a.imageUrl?.startsWith('https://') && isSafeExternalImageUrl(a.imageUrl)
            ? a.imageUrl
            : undefined
        const language = looksLikeEnglish(`${a.title}\n${a.contentHtml || a.summary || ''}`)
          ? 'en'
          : 'zh-CN'
        initialData = { route: 'article', locale, pathname, payload: res.data }
        seo = {
          title: `${toMetaTitle(a.title)} · ${SITE_NAME}`,
          description: desc,
          canonicalUrl: artCanon,
          robots: a.isIndexable ? 'index, follow' : 'noindex, follow',
          type: 'article',
          image: previewImg,
          publishedTime: a.publishedAt ?? undefined,
          modifiedTime: modifiedAt,
          markdownAlternate: `${SITE_ORIGIN}/md${res.data.canonicalPath}.md`,
          jsonLd: [
            createArticleStructuredData({
              type:
                sec.id === 'news' || sec.id === 'finance'
                  ? 'NewsArticle'
                  : sec.id === 'ai' || sec.id === 'technology'
                    ? 'TechArticle'
                    : 'Article',
              canonical: artCanon,
              title: a.title,
              ...(a.summary ? { description: a.summary } : {}),
              sourceUrl: a.url,
              sourceName: src.name,
              sectionName: sec.title,
              sectionPath: sec.path,
              sourcePath: `${sec.path}/${src.id}`,
              publishedAt: a.publishedAt ?? undefined,
              modifiedAt,
              author: a.author ?? undefined,
              image: previewImg,
              language
            })
          ]
        }
      } else {
        status = res.status === 410 ? 410 : 404
      }
    } else if (parts.length === 1 && parts[0] in STATIC_PAGE_SEO) {
      const route = parts[0]
      const meta = STATIC_PAGE_SEO[route]
      initialData = {
        route,
        locale,
        pathname,
        payload:
          route === 'out'
            ? {
                url: url.searchParams.get('url') ?? '',
                from: url.searchParams.get('from') ?? ''
              }
            : {}
      }
      noIndexHeader = Boolean(meta.noIndexHeader)
      seo = {
        title: `${meta.title} · ${SITE_NAME}`,
        description: meta.description,
        canonicalUrl: canonical,
        robots: meta.robots ?? 'index, follow',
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
      headers['x-robots-tag'] = pathname.startsWith('/out')
        ? 'noindex, nofollow'
        : 'noindex, follow'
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
