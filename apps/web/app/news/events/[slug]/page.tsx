import { ArrowLeft, Clock, ExternalLink, Newspaper } from 'lucide-react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { cache } from 'react'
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

  const nodes = new Map<string, Array<(typeof rows)[number]>>()
  for (const row of rows) {
    const sources = nodes.get(row.id)
    if (sources) sources.push(row)
    else nodes.set(row.id, [row])
  }
  const entries = Array.from(nodes)

  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-6 sm:py-8">
      <nav aria-label="页面导航" className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <Link
          href="/news/events"
          className="inline-flex min-h-11 items-center gap-1.5 font-medium text-primary hover:underline"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>全部新闻事件</span>
        </Link>
        <span className="text-border" aria-hidden="true">
          /
        </span>
        <Link
          href="/news"
          className="inline-flex min-h-11 items-center text-muted-foreground hover:text-primary hover:underline"
        >
          国内新闻
        </Link>
      </nav>

      <header className="space-y-3 rounded-xl border border-border bg-card p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span className="tabular-nums">{entries.length} 条进展</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">{rows.length} 条来源</span>
        </div>
        <h1 className="break-words text-xl font-semibold leading-snug tracking-tight sm:text-2xl">
          {rows[0].title}
        </h1>
      </header>

      <ol className="relative ml-2 space-y-5 border-l-2 border-border pl-4 sm:ml-3 sm:space-y-6 sm:pl-6">
        {entries.map(([id, sources], index) => (
          <li key={id} className="relative">
            <span
              aria-hidden="true"
              className="absolute -left-[25px] top-5 flex h-4 w-4 items-center justify-center rounded-full border-2 border-primary bg-background sm:-left-[33px]"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-primary" />
            </span>

            <article className="rounded-xl border border-border bg-card p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-background px-2 py-0.5 font-medium tabular-nums text-primary">
                    进展 {index + 1}
                  </span>
                  <time
                    className="inline-flex items-center gap-1 tabular-nums"
                    dateTime={sources[0].reported_at}
                  >
                    <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      报道于{' '}
                      {new Date(sources[0].reported_at).toLocaleString('zh-CN', {
                        timeZone: 'Asia/Shanghai',
                        hour12: false
                      })}
                    </span>
                  </time>
                </div>
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Newspaper className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{sources.length} 篇来源</span>
                </span>
              </div>

              <h2 className="mt-2.5 break-words text-base font-semibold leading-snug sm:text-lg">
                {sources[0].fact}
              </h2>

              <ul className="mt-3.5 space-y-2.5 border-t border-border pt-3">
                {sources.map((s) => (
                  <li
                    key={s.evidence_id}
                    className="rounded-lg border border-border/80 bg-background p-3"
                  >
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm">
                      <span className="shrink-0 rounded border border-border bg-card px-2 py-0.5 text-xs font-medium">
                        {s.source}
                      </span>
                      {/^https?:\/\//i.test(s.url) ? (
                        <a
                          className="inline-flex min-w-0 items-center gap-1 break-words font-medium text-primary hover:underline"
                          target="_blank"
                          rel="noopener noreferrer"
                          href={s.url}
                        >
                          <span className="break-words">{s.article}</span>
                          <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        </a>
                      ) : (
                        <span className="min-w-0 break-words font-medium">{s.article}</span>
                      )}
                    </div>
                    <blockquote className="mt-2 border-l-2 border-primary/40 pl-3 text-sm leading-relaxed text-muted-foreground break-words">
                      {s.quote}
                    </blockquote>
                  </li>
                ))}
              </ul>
            </article>
          </li>
        ))}
      </ol>
      <footer className="border-t border-border pt-4 text-sm">
        <Link href="/about#contact" className="text-primary hover:underline">
          反馈事实或来源错误
        </Link>
      </footer>
    </main>
  )
}
