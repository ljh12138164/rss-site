import { ArrowLeft } from 'lucide-react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { cache } from 'react'
import { NewsEventTimeline } from '../../../../components/news-event-timeline'
import { SiteShell } from '../../../../components/site-shell'
import { readNewsEvent } from '../../../../lib/news-event-repository'
import { createPageMetadata } from '../../../../lib/seo'

export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ slug: string }> }

const readTimeline = cache(async (slug: string) => {
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(slug)) notFound()
  const rows = await readNewsEvent(slug)
  if (!rows.length) notFound()
  return rows
})

export async function generateMetadata({ params }: Props) {
  const { slug } = await params
  const [first] = await readTimeline(slug)
  return createPageMetadata({
    title: `${first.title} · 新闻事件时间线`,
    description: first.quote,
    path: `/news/events/${slug}`
  })
}

export default async function NewsTimeline({ params }: Props) {
  const { slug } = await params
  const rows = await readTimeline(slug)

  const nodeCount = new Set(rows.map((row) => row.id)).size

  return (
    <SiteShell mainClassName="py-6 sm:py-8">
      <article className="mx-auto max-w-3xl space-y-6">
        <nav
          aria-label="页面导航"
          className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs text-muted-foreground"
        >
          <Link
            href="/news/events"
            className="inline-flex min-h-10 items-center gap-1.5 font-medium text-primary hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>全部新闻事件</span>
          </Link>
          <span className="text-border" aria-hidden="true">
            /
          </span>
          <Link href="/news" className="inline-flex min-h-10 items-center hover:text-primary">
            国内新闻
          </Link>
        </nav>

        <header
          className="space-y-3 rounded-sm border border-border border-l-2 bg-card p-4 sm:p-5"
          style={{ borderLeftColor: 'var(--line-news)' }}
        >
          <div className="flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums text-muted-foreground">
            <span
              aria-hidden="true"
              className="size-2 shrink-0 rounded-full"
              style={{ backgroundColor: 'var(--line-news)' }}
            />
            <span className="font-semibold text-foreground">新闻事件时间线</span>
            <span aria-hidden="true">·</span>
            <span>{nodeCount} 条进展</span>
            <span aria-hidden="true">·</span>
            <span>{rows.length} 篇报道</span>
          </div>
          <h1 className="headline-display break-words text-xl leading-snug text-foreground sm:text-2xl">
            {rows[0].title}
          </h1>
          <p className="text-xs text-muted-foreground">按时间从早到晚 · 北京时间</p>
        </header>

        <NewsEventTimeline entries={rows} showSources />

        <footer className="border-t border-border pt-4 text-sm">
          <Link href="/about#contact" className="text-primary hover:underline">
            反馈事实或来源错误
          </Link>
        </footer>
      </article>
    </SiteShell>
  )
}
