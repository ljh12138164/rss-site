import { PaginatedArticleFeed } from '../../components/paginated-article-feed'
import { SectionOverview } from '../../components/section-overview'
import type { FinanceFeeds } from '../../lib/hot-feed'
import { createPageMetadata } from '../../lib/seo'
import { financeSources } from '../../lib/technology-sources'

export const dynamic = 'force-dynamic'

export const metadata = createPageMetadata({
  title: '实时财经快讯与宏观市场要闻',
  description:
    '按时间查看财联社、金十数据与华尔街见闻的市场快讯，追踪宏观政策、公司公告和行业动态，并可回到报道原文核对细节。',
  path: '/finance'
})

export function FinanceView({ feeds }: { feeds: FinanceFeeds }) {
  return <SectionOverview basePath="/finance" feeds={feeds} sources={financeSources} />
}

export default async function FinancePage() {
  return <PaginatedArticleFeed section="/finance" />
}
