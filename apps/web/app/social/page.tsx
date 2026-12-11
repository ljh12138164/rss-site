import { PaginatedArticleFeed } from '../../components/paginated-article-feed'
import { SectionOverview } from '../../components/section-overview'
import type { SocialFeeds } from '../../lib/hot-feed'
import { createPageMetadata } from '../../lib/seo'
import { socialSources } from '../../lib/technology-sources'

export const dynamic = 'force-dynamic'

export const metadata = createPageMetadata({
  title: '社交平台热榜与社区热议',
  description:
    '汇集哔哩哔哩、知乎、酷安、虎扑、少数派与今日头条的实时热搜榜单与热门话题，一站掌握社交平台讨论风向。',
  path: '/social'
})

export function SocialView({ feeds }: { feeds: SocialFeeds }) {
  return <SectionOverview basePath="/social" feeds={feeds} sources={socialSources} />
}

export default async function SocialPage() {
  return <PaginatedArticleFeed section="/social" />
}
