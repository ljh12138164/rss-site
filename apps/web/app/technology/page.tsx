import { PaginatedArticleFeed } from '../../components/paginated-article-feed'
import { SectionOverview } from '../../components/section-overview'
import type { TechnologyFeeds } from '../../lib/hot-feed'
import { createPageMetadata } from '../../lib/seo'
import { technologyArticleSources } from '../../lib/technology-sources'

export const dynamic = 'force-dynamic'

export const metadata = createPageMetadata({
  title: '科技开发热点与极客资讯',
  description:
    '聚合 GitHub Blog、Hacker News、V2EX、InfoQ、36氪与少数派等开发者社区及科技媒体最新动态，追踪编程工程、开源项目与前沿技术报道。',
  path: '/technology'
})

export function TechnologyView({ feeds }: { feeds: TechnologyFeeds }) {
  return <SectionOverview basePath="/technology" feeds={feeds} sources={technologyArticleSources} />
}

export default async function TechnologyPage() {
  return <PaginatedArticleFeed section="/technology" />
}
