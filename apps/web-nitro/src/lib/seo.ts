import { articleSummaryText } from './article-summary-text'

export const SITE_NAME = '今日热点'
export const SITE_ALTERNATE_NAME = 'AI 热榜'
export const SITE_HOME_TITLE = '今日热点 - AI 热榜、科技新闻与财经快讯'
export const SITE_DESCRIPTION =
  '今日热点（AI 热榜）汇集 AI 官方动态、科技开发、国内新闻、财经快讯、游戏资讯、GitHub 开源排行与每日早报摘要，按栏目与信源实时追踪并提供可核对的原文链接。'
export const SITE_AUTHOR_NAME = 'LJH'
export const SITE_AUTHOR_URL = 'https://blog.ljhboard.cn/'
export const SITE_REPOSITORY_URL = 'https://github.com/ljh12138164/rss-site'
export const SITE_SAME_AS = [
  SITE_REPOSITORY_URL,
  'https://github.com/ljh12138164',
  SITE_AUTHOR_URL,
  'https://tools.ljhboard.cn/',
  'https://token.ljhboard.cn/'
] as const
export const HOMEPAGE_PUBLISHED_AT = '2026-09-01T00:00:00+08:00'
export const HOMEPAGE_CITATIONS = [
  'https://www.rssboard.org/rss-specification',
  'https://www.rfc-editor.org/rfc/rfc4287',
  'https://modelcontextprotocol.io/specification',
  'https://llmstxt.org/'
] as const

export interface StructuredFaqItem {
  question: string
  answer: string
}

export interface SeoMetadata {
  title: string
  description: string
  canonicalUrl: string
  robots?: string
  type?: 'website' | 'article'
  image?: string
  publishedTime?: string
  modifiedTime?: string
  jsonLd: unknown[]
  markdownAlternate?: string
}

export function articleDescription(summary: string | null | undefined, body: string) {
  if (summary?.trim()) return toMetaDescription(summary)
  return toMetaDescription(
    articleSummaryText(body.replace(/<\/(p|div|li|h[1-6])>|<br\s*\/?>/gi, ' '))
  )
}

export function toMetaDescription(value: string | null | undefined, limit = 160) {
  if (!value) return undefined
  const normalized = value.replace(/\s+/g, ' ').trim()
  if (normalized.length <= limit) return normalized
  const candidate = normalized.slice(0, limit)
  const sentenceEnd = Math.max(
    candidate.lastIndexOf('。'),
    candidate.lastIndexOf('！'),
    candidate.lastIndexOf('？'),
    candidate.lastIndexOf('.'),
    candidate.lastIndexOf('!'),
    candidate.lastIndexOf('?')
  )
  if (sentenceEnd >= Math.min(24, Math.floor(limit / 2))) {
    return candidate.slice(0, sentenceEnd + 1)
  }
  const wordEnd = candidate.lastIndexOf(' ')
  const end = wordEnd >= Math.floor(limit * 0.65) ? wordEnd : limit - 1
  return `${candidate.slice(0, end).trimEnd()}…`
}

export function halfWidthLength(value: string) {
  let width = 0
  for (const ch of value) {
    const code = ch.codePointAt(0) ?? 0
    width += code > 0x7f && ch !== '·' && ch !== '—' && ch !== '–' ? 2 : 1
  }
  return width
}

export function toMetaTitle(value: string, maxHalfWidth = 49) {
  const normalized = value.replace(/\s+/g, ' ').trim()
  if (halfWidthLength(normalized) <= maxHalfWidth) return normalized
  const ellipsis = '…'
  const budget = Math.max(8, maxHalfWidth - halfWidthLength(ellipsis))
  let width = 0
  let cutIndex = 0
  for (const ch of normalized) {
    const chWidth = halfWidthLength(ch)
    if (width + chWidth > budget) break
    width += chWidth
    cutIndex += ch.length
  }
  const candidate = normalized.slice(0, cutIndex).trimEnd()
  const clauseEnd = Math.max(
    candidate.lastIndexOf(' · '),
    candidate.lastIndexOf('：'),
    candidate.lastIndexOf(': '),
    candidate.lastIndexOf('，'),
    candidate.lastIndexOf(', '),
    candidate.lastIndexOf('、'),
    candidate.lastIndexOf(' ')
  )
  const trimmed =
    clauseEnd >= Math.floor(candidate.length * 0.6)
      ? candidate.slice(0, clauseEnd).trimEnd()
      : candidate
  return `${trimmed}${ellipsis}`
}

export function createHomepageStructuredData(canonical: string, modifiedAt?: string) {
  const homepage = new URL('/', canonical).toString()
  const organizationId = `${homepage}#organization`
  const authorId = `${homepage}#author`
  const websiteId = `${homepage}#website`
  const webpageId = `${homepage}#webpage`
  const dateModified = modifiedAt ?? new Date().toISOString()
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': organizationId,
        name: SITE_NAME,
        alternateName: SITE_ALTERNATE_NAME,
        url: homepage,
        logo: new URL('/icon.svg', homepage).toString(),
        sameAs: [...SITE_SAME_AS],
        contactPoint: {
          '@type': 'ContactPoint',
          contactType: 'customer support',
          url: new URL('/about#contact', homepage).toString()
        }
      },
      {
        '@type': 'Person',
        '@id': authorId,
        name: SITE_AUTHOR_NAME,
        url: SITE_AUTHOR_URL,
        sameAs: ['https://github.com/ljh12138164', SITE_AUTHOR_URL]
      },
      {
        '@type': 'WebSite',
        '@id': websiteId,
        url: homepage,
        name: SITE_NAME,
        alternateName: SITE_ALTERNATE_NAME,
        description: SITE_DESCRIPTION,
        publisher: { '@id': organizationId },
        author: { '@id': authorId },
        sameAs: [...SITE_SAME_AS],
        inLanguage: 'zh-CN'
      },
      {
        '@type': 'WebPage',
        '@id': webpageId,
        url: homepage,
        name: SITE_NAME,
        headline: '今天的热点，在这里看。',
        description: SITE_DESCRIPTION,
        isPartOf: { '@id': websiteId },
        about: { '@id': organizationId },
        author: { '@id': authorId },
        publisher: { '@id': organizationId },
        datePublished: HOMEPAGE_PUBLISHED_AT,
        dateModified,
        citation: [...HOMEPAGE_CITATIONS],
        inLanguage: 'zh-CN'
      }
    ]
  }
}

export function createArticleStructuredData(input: {
  type: 'Article' | 'NewsArticle' | 'TechArticle'
  canonical: string
  title: string
  description?: string
  sourceUrl: string
  sourceName: string
  sectionName: string
  sectionPath: string
  sourcePath: string
  publishedAt?: string
  modifiedAt: string
  author?: string
  image?: string
  language: 'en' | 'zh-CN'
}) {
  const homepage = new URL('/', input.canonical).toString()
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': input.type,
        '@id': `${input.canonical}#article`,
        headline: input.title,
        ...(input.description ? { description: input.description } : {}),
        url: input.canonical,
        mainEntityOfPage: { '@type': 'WebPage', '@id': input.canonical },
        articleSection: input.sectionName,
        inLanguage: input.language,
        ...(input.publishedAt ? { datePublished: input.publishedAt } : {}),
        dateModified: input.modifiedAt,
        isAccessibleForFree: true,
        isBasedOn: input.sourceUrl,
        citation: input.sourceUrl,
        provider: { '@type': 'Organization', name: input.sourceName },
        ...(input.image ? { image: [input.image] } : {}),
        ...(input.author ? { author: { '@type': 'Person', name: input.author } } : {})
      },
      {
        '@type': 'BreadcrumbList',
        '@id': `${input.canonical}#breadcrumb`,
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: '首页', item: homepage },
          {
            '@type': 'ListItem',
            position: 2,
            name: input.sectionName,
            item: new URL(input.sectionPath, homepage).toString()
          },
          {
            '@type': 'ListItem',
            position: 3,
            name: input.sourceName,
            item: new URL(input.sourcePath, homepage).toString()
          },
          { '@type': 'ListItem', position: 4, name: input.title, item: input.canonical }
        ]
      }
    ]
  }
}

export function createDailyReportStructuredData(input: {
  canonical: string
  reportDate: string
  title: string
  description: string
  publishedAt: string
  citations: string[]
}) {
  const homepage = new URL('/', input.canonical).toString()
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Article',
        '@id': `${input.canonical}#article`,
        headline: `${input.reportDate} AI 科技早报 · ${input.title}`,
        description: input.description,
        url: input.canonical,
        mainEntityOfPage: { '@type': 'WebPage', '@id': input.canonical },
        datePublished: input.publishedAt,
        dateModified: input.publishedAt,
        inLanguage: 'zh-CN',
        isAccessibleForFree: true,
        author: { '@type': 'Person', name: SITE_AUTHOR_NAME, url: SITE_AUTHOR_URL },
        publisher: {
          '@type': 'Organization',
          name: SITE_NAME,
          url: homepage,
          logo: new URL('/icon.svg', homepage).toString()
        },
        citation: input.citations
      },
      {
        '@type': 'BreadcrumbList',
        '@id': `${input.canonical}#breadcrumb`,
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: '首页', item: homepage },
          {
            '@type': 'ListItem',
            position: 2,
            name: '今日日报',
            item: new URL('/daily', homepage).toString()
          },
          {
            '@type': 'ListItem',
            position: 3,
            name: `${input.reportDate} 日报`,
            item: input.canonical
          }
        ]
      }
    ]
  }
}

export function createEventStructuredData(input: {
  canonical: string
  title: string
  description: string
  publishedAt: string
  modifiedAt: string
  language: 'en' | 'zh-CN'
  citations: string[]
}) {
  const homepage = new URL('/', input.canonical).toString()
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Article',
        '@id': `${input.canonical}#article`,
        headline: input.title,
        description: input.description,
        url: input.canonical,
        mainEntityOfPage: { '@type': 'WebPage', '@id': input.canonical },
        datePublished: input.publishedAt,
        dateModified: input.modifiedAt,
        inLanguage: input.language,
        about: { '@type': 'Thing', name: '人工智能' },
        isAccessibleForFree: true,
        citation: input.citations
      },
      {
        '@type': 'BreadcrumbList',
        '@id': `${input.canonical}#breadcrumb`,
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: '首页', item: homepage },
          {
            '@type': 'ListItem',
            position: 2,
            name: 'AI 时间轴',
            item: new URL('/ai/events', homepage).toString()
          },
          { '@type': 'ListItem', position: 3, name: input.title, item: input.canonical }
        ]
      }
    ]
  }
}

export function createLeaderboardStructuredData(input: {
  canonical: string
  updatedAt: string
  models: { name: string; slug: string; creator: string; overallScore: string; rank: number }[]
  faqItems: StructuredFaqItem[]
}) {
  const homepage = new URL('/', input.canonical).toString()
  const graph: Record<string, unknown>[] = [
    {
      '@type': 'Dataset',
      '@id': `${input.canonical}#dataset`,
      name: 'AI 大模型公开基准评测排行榜',
      description:
        '覆盖综合能力、代码编程、逻辑科研、专业办公 Agent 与知识问答维度的前沿 AI 大模型公开基准排行榜，每 4 小时同步更新。',
      url: input.canonical,
      inLanguage: 'zh-CN',
      isAccessibleForFree: true,
      dateModified: input.updatedAt,
      creator: { '@type': 'Organization', name: SITE_NAME, url: homepage }
    },
    {
      '@type': 'ItemList',
      '@id': `${input.canonical}#list`,
      name: 'AI 模型综合评测排行',
      numberOfItems: input.models.length,
      itemListElement: input.models.slice(0, 20).map((m, i) => ({
        '@type': 'ListItem',
        position: m.rank || i + 1,
        name: `${m.name}（${m.creator} · ${m.overallScore} 分）`,
        url: new URL(`/leaderboard/${m.slug}`, homepage).toString()
      }))
    },
    {
      '@type': 'BreadcrumbList',
      '@id': `${input.canonical}#breadcrumb`,
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: '首页', item: homepage },
        { '@type': 'ListItem', position: 2, name: 'AI 模型评测榜', item: input.canonical }
      ]
    }
  ]
  if (input.faqItems.length > 0) {
    graph.push({
      '@type': 'FAQPage',
      '@id': `${input.canonical}#faq`,
      url: `${input.canonical}#faq`,
      inLanguage: 'zh-CN',
      dateModified: input.updatedAt,
      mainEntity: input.faqItems.map((item) => ({
        '@type': 'Question',
        name: item.question,
        acceptedAnswer: { '@type': 'Answer', text: item.answer }
      }))
    })
  }
  return { '@context': 'https://schema.org', '@graph': graph }
}

export function createModelDetailStructuredData(input: {
  canonical: string
  name: string
  creator: string
  description: string
  releasedAt?: string
  modifiedAt?: string
}) {
  const homepage = new URL('/', input.canonical).toString()
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'TechArticle',
        '@id': `${input.canonical}#article`,
        headline: `${input.name} 评测成绩与证据链`,
        description: input.description,
        url: input.canonical,
        mainEntityOfPage: { '@type': 'WebPage', '@id': input.canonical },
        ...(input.releasedAt ? { datePublished: input.releasedAt } : {}),
        ...(input.modifiedAt ? { dateModified: input.modifiedAt } : {}),
        inLanguage: 'zh-CN',
        isAccessibleForFree: true,
        about: { '@type': 'Thing', name: `${input.creator} ${input.name}` },
        publisher: { '@type': 'Organization', name: SITE_NAME, url: homepage }
      },
      {
        '@type': 'BreadcrumbList',
        '@id': `${input.canonical}#breadcrumb`,
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: '首页', item: homepage },
          {
            '@type': 'ListItem',
            position: 2,
            name: 'AI 模型评测榜',
            item: new URL('/leaderboard', homepage).toString()
          },
          { '@type': 'ListItem', position: 3, name: input.name, item: input.canonical }
        ]
      }
    ]
  }
}

export function createSkillStructuredData(input: {
  canonical: string
  name: string
  description: string
  source: string
  installUrl?: string | null
  upstreamUrl: string
  publishedAt?: string | null
  modifiedAt?: string | null
}) {
  const homepage = new URL('/', input.canonical).toString()
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'SoftwareApplication',
        '@id': `${input.canonical}#software`,
        name: input.name,
        description: input.description,
        url: input.canonical,
        applicationCategory: 'DeveloperApplication',
        operatingSystem: 'Cross-platform',
        isAccessibleForFree: true,
        author: { '@type': 'Organization', name: input.source },
        ...(input.installUrl ? { codeRepository: input.installUrl } : {}),
        sameAs: [input.upstreamUrl, ...(input.installUrl ? [input.installUrl] : [])],
        ...(input.publishedAt ? { datePublished: input.publishedAt } : {}),
        ...(input.modifiedAt ? { dateModified: input.modifiedAt } : {})
      },
      {
        '@type': 'BreadcrumbList',
        '@id': `${input.canonical}#breadcrumb`,
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: '首页', item: homepage },
          {
            '@type': 'ListItem',
            position: 2,
            name: '热门 Skills',
            item: new URL('/skills', homepage).toString()
          },
          { '@type': 'ListItem', position: 3, name: input.name, item: input.canonical }
        ]
      }
    ]
  }
}

export function serializeStructuredData(value: unknown) {
  return JSON.stringify(value).replace(/</g, '\\u003c')
}
