import type { HomeArticleNewsEvent } from './news-event-repository'
import type {
  AiSourceId,
  FinanceSourceId,
  GameSourceId,
  NewsSourceId,
  SkillSourceId,
  SocialSourceId,
  TechnologySourceId
} from './technology-sources'

export interface HotItem {
  articleId?: string | null
  sourceKey: string
  title: string
  url: string
  imageUrl?: string | null
  thumbnailUrl?: string | null
  summary: string | null
  author: string | null
  publishedAt: Date | string | null
  position: number
  newsEvent?: HomeArticleNewsEvent
}

export type FeedResult =
  | {
      state: 'ready'
      items: HotItem[]
      status: { itemCount: number; lastSuccessAt: Date | string }
    }
  | { state: 'empty' }
  | { state: 'error' }

export type TechnologyFeeds = Record<TechnologySourceId, FeedResult>
export type SkillFeeds = Record<SkillSourceId, FeedResult>
export type NewsFeeds = Record<NewsSourceId, FeedResult>
export type AiFeeds = Record<AiSourceId, FeedResult>
export type SocialFeeds = Record<SocialSourceId, FeedResult>
export type FinanceFeeds = Record<FinanceSourceId, FeedResult>
export type GameFeeds = Record<GameSourceId, FeedResult>

export function compareHotItemsByPublishedAt(
  left: Pick<HotItem, 'publishedAt'>,
  right: Pick<HotItem, 'publishedAt'>
): number {
  const lt = left.publishedAt ? new Date(left.publishedAt).getTime() : NaN
  const rt = right.publishedAt ? new Date(right.publishedAt).getTime() : NaN
  const hasL = Number.isFinite(lt)
  const hasR = Number.isFinite(rt)
  if (hasL && hasR) return rt - lt
  if (hasL) return -1
  if (hasR) return 1
  return 0
}
