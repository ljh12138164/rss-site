import { PaginatedArticleFeed } from '../../components/paginated-article-feed'
import { SectionOverview } from '../../components/section-overview'
import type { FinanceFeeds } from '../../lib/hot-feed'
import { createPageMetadata } from '../../lib/seo'
import { financeSources } from '../../lib/technology-sources'

export const dynamic = 'force-dynamic'

export const metadata = createPageMetadata({
  title: '财经快讯与宏观市场热点',
  description:
    '聚合华尔街见闻、财联社、金十数据、第一财经与证券时报的实时财经快讯、市场解读与宏观政策动向。',
  path: '/finance'
})

export function FinanceView({ feeds }: { feeds: FinanceFeeds }) {
  return <SectionOverview basePath="/finance" feeds={feeds} sources={financeSources} />
}

export default async function FinancePage() {
  return <PaginatedArticleFeed section="/finance" />
}
