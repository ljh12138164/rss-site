import { ArrowRight } from 'lucide-react'
import Link from 'next/link'
import { PaginatedArticleFeed } from '../../components/paginated-article-feed'
import { SectionOverview } from '../../components/section-overview'
import type { NewsFeeds } from '../../lib/hot-feed'
import { createPageMetadata } from '../../lib/seo'
import { newsSources } from '../../lib/technology-sources'

export const dynamic = 'force-dynamic'

export const metadata = createPageMetadata({
  title: '国内新闻',
  description: '新华社、央视、中新网、澎湃、界面和百度的新闻与热榜。',
  path: '/news'
})

export function NewsView({ feeds }: { feeds: NewsFeeds }) {
  return <SectionOverview basePath="/news" feeds={feeds} sources={newsSources} />
}

export default async function NewsPage() {
  return (
    <>
      <div className="mb-3 flex items-center justify-between gap-3 rounded-lg border border-border bg-card px-3.5 py-1">
        <Link
          className="inline-flex min-h-11 shrink-0 items-center gap-1 text-sm font-medium text-primary hover:underline"
          href="/news/events"
        >
          <span>新闻事件时间线</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>
      <PaginatedArticleFeed section="/news" />
    </>
  )
}
