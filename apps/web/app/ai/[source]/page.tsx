import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { PaginatedArticleFeed } from '../../../components/paginated-article-feed'
import { SourceDetailView } from '../../../components/source-detail'
import type { FeedResult } from '../../../lib/hot-feed'
import { rssSourcesPath } from '../../../lib/rss-selection'
import { createPageMetadata } from '../../../lib/seo'
import { aiSourcePageText } from '../../../lib/source-page-text'
import { type AiSource, getAiSource, isAiSourceId } from '../../../lib/technology-sources'

export const dynamic = 'force-static'
export const revalidate = 7200
export const dynamicParams = true

type Props = { params: Promise<{ source: string }> }

export function generateStaticParams() {
  return []
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { source: sourceId } = await params
  if (!isAiSourceId(sourceId)) notFound()

  const source = getAiSource(sourceId)
  const metadata = createPageMetadata({
    ...aiSourcePageText(source),
    path: `/ai/${source.id}`
  })
  return {
    ...metadata,
    alternates: {
      ...metadata.alternates,
      types: {
        'application/rss+xml': [{ title: `${source.name} RSS`, url: rssSourcesPath([source.id]) }]
      }
    }
  }
}

export function AiSourceView({ source, feed }: { source: AiSource; feed: FeedResult }) {
  return <SourceDetailView basePath="/ai" feed={feed} source={source} />
}

export default async function AiSourcePage({ params }: Props) {
  const { source: sourceId } = await params
  if (!isAiSourceId(sourceId)) notFound()

  return <PaginatedArticleFeed section="/ai" source={sourceId} />
}
