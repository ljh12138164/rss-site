import type { SignalSource } from '@rss-site/signals'
import type { HotRanking } from '../shared/hot-ranking'
import type { HotItem } from './hot-feed'
import type { OutboundReturnPath } from './outbound-link'

export interface ArticleFilter {
  section?: OutboundReturnPath
  source?: string
  sources?: string[]
}

export interface HomeArticle extends Omit<HotItem, 'publishedAt'> {
  articleId: string
  publishedAt: string | null
  platform: SignalSource
  section: OutboundReturnPath
}

export interface HomeArticlePage {
  items: HomeArticle[]
  nextCursor: string | null
}

export interface HomeSectionPreview {
  path: OutboundReturnPath
  name: string
  tagline: string
  items: HomeArticle[]
}

export interface HomeDigest {
  ranking: HotRanking
  sections: HomeSectionPreview[]
}

export async function getHomeArticles(
  _cursor?: unknown,
  _signal?: unknown,
  _filter?: ArticleFilter
): Promise<HomeArticlePage> {
  return { items: [], nextCursor: null }
}
