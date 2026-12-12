import { PaginatedArticleFeed } from '../../components/paginated-article-feed'
import { SectionOverview } from '../../components/section-overview'
import type { GameFeeds } from '../../lib/hot-feed'
import { createPageMetadata } from '../../lib/seo'
import { gameSources } from '../../lib/technology-sources'

export const dynamic = 'force-dynamic'

export const metadata = createPageMetadata({
  title: '今日游戏热点与独立游戏资讯',
  description:
    '查看今天的主机、单机与独立游戏新闻。按来源浏览 3DM、机核和游民星空的报道，或从 indienova 与 80 Level 了解游戏开发。',
  path: '/games'
})

export function GamesView({ feeds }: { feeds: GameFeeds }) {
  return <SectionOverview basePath="/games" feeds={feeds} sources={gameSources} />
}

export default async function GamesPage() {
  return <PaginatedArticleFeed section="/games" />
}
