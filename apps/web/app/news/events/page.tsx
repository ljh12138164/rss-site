import { ArrowLeft, ChevronLeft, ChevronRight, GitBranch } from 'lucide-react'
import Link from 'next/link'
import { notFound, permanentRedirect } from 'next/navigation'
import { cache } from 'react'
import { SiteShell } from '../../../components/site-shell'
import { listNewsEvents } from '../../../lib/news-event-repository'
import { createPageMetadata } from '../../../lib/seo'

export const dynamic = 'force-dynamic'
type Props = { searchParams: Promise<{ page?: string | string[] }> }
const getEventPage = cache((page: number) => listNewsEvents(undefined, 51, (page - 1) * 50))

async function readPage({ searchParams }: Props) {
  const value = (await searchParams).page
  if (value === '1') permanentRedirect('/news/events')
  if (value !== undefined && (typeof value !== 'string' || !/^[1-9]\d{0,4}$/.test(value)))
    notFound()
  const page = Number(value ?? 1)
  const events = await getEventPage(page)
  if (page > 1 && !events.length) notFound()
  return { page, events }
}

export async function generateMetadata(props: Props) {
  const { page, events } = await readPage(props)
  return {
    ...createPageMetadata({
      title: '新闻事件时间线',
      description: '按时间查看新闻进展、原文摘录和相关报道。',
      path: page === 1 ? '/news/events' : `/news/events?page=${page}`
    }),
    robots: { index: events.length > 0, follow: true }
  }
}

export default async function NewsEventsPage(props: Props) {
  const { page, events } = await readPage(props)
  const items = events.slice(0, 50)
  const hasNext = events.length > 50

  return (
    <SiteShell mainClassName="py-6 sm:py-8">
      <div className="mx-auto max-w-3xl space-y-6">
        <nav
          aria-label="页面导航"
          className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs text-muted-foreground"
        >
          <Link
            className="inline-flex min-h-10 items-center gap-1.5 font-medium text-primary hover:underline"
            href="/news"
          >
            <ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>国内新闻</span>
          </Link>
          {page > 1 && <span className="tabular-nums">第 {page} 页</span>}
          <Link
            className="inline-flex min-h-10 items-center text-primary hover:underline"
            href="/daily"
          >
            每日精选
          </Link>
        </nav>

        <header className="space-y-2 border-b border-border pb-4">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className="size-3 shrink-0 rounded-full"
              style={{ backgroundColor: 'var(--line-news)' }}
            />
            <h1 className="headline-display text-2xl text-foreground sm:text-3xl">
              新闻事件时间线
            </h1>
          </div>
          <p className="text-xs text-muted-foreground">按时间从早到晚 · 北京时间</p>
        </header>

        {!items.length ? (
          <section className="rounded-sm border border-border bg-card px-5 py-10 text-center">
            <GitBranch className="mx-auto h-6 w-6 text-muted-foreground" aria-hidden="true" />
            <p className="mt-3 text-sm text-muted-foreground">暂无事件时间线</p>
          </section>
        ) : (
          <ul
            className="divide-y divide-border overflow-hidden rounded-sm border border-border border-l-2 bg-card"
            style={{ borderLeftColor: 'var(--line-news)' }}
          >
            {items.map((e) => (
              <li key={e.id}>
                <Link
                  className="group flex min-h-11 items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-row-highlight sm:px-5 sm:py-4"
                  href={`/news/events/${e.id}`}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="break-words text-base font-medium leading-snug text-foreground group-hover:text-primary">
                      {e.title}
                    </p>
                    <p className="inline-flex items-center gap-1.5 font-mono text-xs tabular-nums text-muted-foreground">
                      <GitBranch
                        className="h-3.5 w-3.5 shrink-0"
                        style={{ color: 'var(--line-news)' }}
                        aria-hidden="true"
                      />
                      <span>{e.nodes} 条进展</span>
                    </p>
                  </div>
                  <ChevronRight
                    className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary"
                    aria-hidden="true"
                  />
                </Link>
              </li>
            ))}
          </ul>
        )}

        {(page > 1 || hasNext) && (
          <nav
            aria-label="分页导航"
            className="flex items-center justify-between gap-3 border-t border-border pt-4"
          >
            <div>
              {page > 1 && (
                <Link
                  className="inline-flex min-h-10 items-center gap-1 rounded-sm border border-border bg-card px-3.5 text-sm font-medium text-primary hover:border-primary"
                  href={`/news/events?page=${page - 1}`}
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  <span>上一页</span>
                </Link>
              )}
            </div>
            <span className="font-mono text-xs tabular-nums text-muted-foreground">
              第 {page} 页
            </span>
            <div>
              {hasNext && (
                <Link
                  className="inline-flex min-h-10 items-center gap-1 rounded-sm border border-border bg-card px-3.5 text-sm font-medium text-primary hover:border-primary"
                  href={`/news/events?page=${page + 1}`}
                >
                  <span>下一页</span>
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              )}
            </div>
          </nav>
        )}
      </div>
    </SiteShell>
  )
}
