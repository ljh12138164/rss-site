'use client'

import { useQuery } from '@tanstack/react-query'
import { ChevronRight } from 'lucide-react'
import { useState } from 'react'
import type { NewsEventReport, readNewsEventTimelines } from '../lib/news-event-repository'
import { formatNewsEventDate, groupNewsEventSteps } from './news-event-timeline'
import { NewsEventTimelineModal } from './news-event-timeline-modal'

function EventProgressCard({
  eventId,
  title,
  entries,
  articleId
}: {
  eventId: string
  title: string
  entries: NewsEventReport[]
  articleId: string
}) {
  const [isOpen, setIsOpen] = useState(false)
  const steps = groupNewsEventSteps(entries)
  if (!steps.length) return null

  const currentIndex = steps.findIndex((step) =>
    step.reports.some((report) => report.article_id === articleId)
  )
  const anchorIndices =
    steps.length <= 3
      ? steps.map((_, index) => index)
      : Array.from(
          new Set([0, ...(currentIndex >= 0 ? [currentIndex] : []), steps.length - 1])
        ).sort((a, b) => a - b)

  const displayTitle = steps.at(-1)?.fact || title

  return (
    <section
      aria-labelledby={`article-event-${eventId}`}
      data-spotlight
      className="editorial-surface spotlight-surface relative mt-6 overflow-hidden rounded-xl"
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[2px] opacity-85"
        style={{
          background: 'linear-gradient(90deg, var(--line-news), transparent 72%)'
        }}
      />
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3.5 sm:px-6">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-xs tabular-nums text-muted-foreground">
            <span
              aria-hidden="true"
              className="size-2 shrink-0 rounded-full"
              style={{ backgroundColor: 'var(--line-news)' }}
            />
            <h2
              id={`article-event-${eventId}`}
              className="font-sans text-sm font-semibold text-foreground"
            >
              事件进展
            </h2>
            <span aria-hidden="true">·</span>
            <span>{steps.length} 条进展</span>
            {entries.length > steps.length && (
              <>
                <span aria-hidden="true">·</span>
                <span>{entries.length} 篇报道</span>
              </>
            )}
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">按时间从早到晚 · 北京时间</p>
        </div>

        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="inline-flex min-h-8 shrink-0 cursor-pointer items-center gap-1 rounded-full border border-border bg-background/70 px-3 text-xs font-medium text-foreground transition-colors hover:border-primary hover:bg-accent hover:text-primary focus-visible:outline-2 focus-visible:outline-ring"
        >
          <span>查看全部 {steps.length} 条进展</span>
          <ChevronRight className="size-3.5" aria-hidden="true" />
        </button>
      </header>

      <ol className="px-4 py-3.5 sm:px-5">
        {anchorIndices.map((stepIndex, anchorPos) => {
          const step = steps[stepIndex]
          const isFirst = stepIndex === 0
          const isLast = stepIndex === steps.length - 1
          const isCurrent = stepIndex === currentIndex
          const prevAnchor = anchorPos > 0 ? anchorIndices[anchorPos - 1] : null
          const gap = prevAnchor !== null ? stepIndex - prevAnchor - 1 : 0
          const hasNextAnchor = anchorPos < anchorIndices.length - 1

          return (
            <li key={step.id}>
              {gap > 0 && (
                <div className="grid grid-cols-[1rem_minmax(0,1fr)] gap-x-3">
                  <div aria-hidden="true" className="relative flex justify-center">
                    <span
                      className="h-full border-l border-dashed opacity-55"
                      style={{ borderColor: 'var(--line-news)' }}
                    />
                  </div>
                  <div className="pb-2.5">
                    <button
                      type="button"
                      onClick={() => setIsOpen(true)}
                      className="inline-flex min-h-7 cursor-pointer items-center gap-1 rounded-sm border border-dashed border-border px-2 py-0.5 font-mono text-[11px] tabular-nums text-muted-foreground transition-colors hover:border-primary hover:text-primary focus-visible:outline-2 focus-visible:outline-ring"
                    >
                      展开查看中间 {gap} 条进展
                    </button>
                  </div>
                </div>
              )}

              <div
                aria-current={isCurrent ? 'step' : undefined}
                className="grid grid-cols-[1rem_minmax(0,1fr)] gap-x-3"
              >
                <div aria-hidden="true" className="relative flex justify-center">
                  {hasNextAnchor && (
                    <span
                      className="absolute top-3 bottom-0 w-px opacity-40"
                      style={{ backgroundColor: 'var(--line-news)' }}
                    />
                  )}
                  {isCurrent ? (
                    <span className="relative mt-1.5 size-2.5 rounded-full bg-primary ring-4 ring-primary/20" />
                  ) : isLast ? (
                    <span
                      className="relative mt-1.5 size-2 rounded-full ring-2 ring-card"
                      style={{ backgroundColor: 'var(--line-news)' }}
                    />
                  ) : isFirst ? (
                    <span
                      className="relative mt-1.5 size-2 rounded-full border-2 bg-card ring-2 ring-card"
                      style={{ borderColor: 'var(--line-news)' }}
                    />
                  ) : (
                    <span className="relative mt-1.5 size-2 rounded-full bg-muted-foreground/65 ring-2 ring-card" />
                  )}
                </div>

                <div
                  className={
                    isCurrent
                      ? `min-w-0 ${hasNextAnchor ? 'mb-3 ' : ''}rounded-lg border border-primary/40 bg-primary/6 px-3.5 py-2.5`
                      : `min-w-0 ${hasNextAnchor ? 'pb-3' : ''}`
                  }
                >
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                    <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                      报道于{' '}
                      <time dateTime={step.reportedAt}>
                        {formatNewsEventDate(step.reportedAt, 'compact')}
                      </time>
                    </span>
                    {isCurrent && (
                      <span className="rounded-sm bg-primary px-1.5 py-0.5 font-mono text-[10px] leading-none font-semibold text-primary-foreground">
                        本篇报道
                      </span>
                    )}
                    {steps.length >= 2 && isFirst && (
                      <span className="rounded-sm border border-border bg-muted/60 px-1.5 py-0.5 font-mono text-[10px] leading-none text-muted-foreground">
                        最早
                      </span>
                    )}
                    {steps.length >= 2 && isLast && (
                      <span
                        className="rounded-sm border px-1.5 py-0.5 font-mono text-[10px] leading-none font-medium text-foreground"
                        style={{
                          borderColor: 'color-mix(in srgb, var(--line-news) 55%, transparent)'
                        }}
                      >
                        最新
                      </span>
                    )}
                    {step.reports.length > 1 && (
                      <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                        {step.reports.length} 家媒体
                      </span>
                    )}
                  </div>

                  <p className="mt-1 break-words text-sm leading-6 font-medium text-foreground">
                    {step.fact}
                  </p>
                </div>
              </div>
            </li>
          )
        })}
      </ol>

      <NewsEventTimelineModal
        eventId={eventId}
        title={displayTitle}
        nodeCount={steps.length}
        sourceCount={entries.length}
        articleId={articleId}
        initialEntries={entries}
        isOpen={isOpen}
        onOpenChange={setIsOpen}
      />
    </section>
  )
}

export function ArticleNewsEvent({ articleId }: { articleId: string }) {
  const { data } = useQuery({
    queryKey: ['news-event-timelines', articleId],
    queryFn: async ({ signal }): Promise<Awaited<ReturnType<typeof readNewsEventTimelines>>> => {
      const response = await fetch(`/api/news/events/article/${articleId}?timeline=1`, { signal })
      if (!response.ok) throw new Error('News events unavailable')
      return (await response.json()).items
    },
    staleTime: 60_000,
    retry: false
  })

  if (!data?.length) return null

  return (
    <>
      {data.map(({ id, title, entries }) => (
        <EventProgressCard
          key={id}
          eventId={id}
          title={title}
          entries={entries}
          articleId={articleId}
        />
      ))}
    </>
  )
}
