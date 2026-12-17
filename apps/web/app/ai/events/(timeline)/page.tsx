import { dehydrate, HydrationBoundary, QueryClient } from '@tanstack/react-query'
import { EventTimeline } from '../../../../components/event-timeline'
import { TranslatedText } from '../../../../components/site-language'
import { SiteShell } from '../../../../components/site-shell'
import { getEventPage } from '../../../../lib/ai-events'
import { createPageMetadata } from '../../../../lib/seo'

export const dynamic = 'force-dynamic'
export function generateMetadata() {
  return createPageMetadata({
    title: 'AI 大模型与行业事件时间线',
    description:
      '按时间查看大模型发布、AI 产品更新及行业事件，回顾背景与发展过程，并核对相关新闻或官方出处。',
    path: '/ai/events'
  })
}
export default async function EventsPage() {
  const initialPage = await getEventPage()
  const client = new QueryClient()
  client.setQueryData(['ai-events'], { pages: [initialPage], pageParams: [null] })
  return (
    <SiteShell>
      <header className="mb-6 flex items-center gap-2.5 border-b border-border pb-4">
        <span
          aria-hidden="true"
          className="size-3 shrink-0 rounded-full"
          style={{ backgroundColor: 'var(--line-ai)' }}
        />
        <h1 className="headline-display text-2xl text-foreground sm:text-3xl">
          <TranslatedText id="events.title" />
        </h1>
      </header>
      <p className="mb-5 text-sm leading-6 text-muted-foreground">
        <TranslatedText id="events.intro" />
      </p>
      <HydrationBoundary state={dehydrate(client)}>
        <EventTimeline initialPage={initialPage} />
      </HydrationBoundary>
    </SiteShell>
  )
}
