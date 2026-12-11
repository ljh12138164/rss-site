import { PaginatedArticleFeed } from '../../components/paginated-article-feed'
import { SectionOverview } from '../../components/section-overview'
import type { NewsFeeds } from '../../lib/hot-feed'
import { createPageMetadata } from '../../lib/seo'
import { newsSources } from '../../lib/technology-sources'

export const dynamic = 'force-dynamic'

export const metadata = createPageMetadata({
  title: '国内要闻与实时热点新闻',
  description:
    '汇集新华社、央视新闻、中新网、澎湃新闻、界面新闻与百度热搜的权威媒体报道与社会热点，附事件时间线与原文出处。',
  path: '/news'
})

export function NewsView({ feeds }: { feeds: NewsFeeds }) {
  return <SectionOverview basePath="/news" feeds={feeds} sources={newsSources} />
}

export default function NewsPage() {
  return <PaginatedArticleFeed section="/news" />
}
