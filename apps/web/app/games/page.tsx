import { PaginatedArticleFeed } from '../../components/paginated-article-feed'
import { SectionOverview } from '../../components/section-overview'
import type { GameFeeds } from '../../lib/hot-feed'
import { createPageMetadata } from '../../lib/seo'
import { gameSources } from '../../lib/technology-sources'

export const dynamic = 'force-dynamic'

export const metadata = createPageMetadata({
  title: '游戏资讯与独立游戏热点',
  description:
    '汇聚 3DM、机核、游民星空、游侠网、indienova、触乐与 80 Level 的游戏新闻、深度专题与游戏开发资讯。',
  path: '/games'
})

export function GamesView({ feeds }: { feeds: GameFeeds }) {
  return <SectionOverview basePath="/games" feeds={feeds} sources={gameSources} />
}

export default async function GamesPage() {
  return <PaginatedArticleFeed section="/games" />
}
