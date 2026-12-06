'use client'

import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight, LocateFixed, X } from 'lucide-react'
import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Dialog, Heading, Modal, ModalOverlay } from 'react-aria-components'
import type { NewsEventReport } from '../lib/news-event-repository'
import { ActionButton } from './action-button'
import { groupNewsEventSteps, NewsEventTimeline } from './news-event-timeline'

interface NewsEventTimelineModalProps {
  eventId: string
  title: string
  nodeCount?: number
  sourceCount?: number
  articleId?: string
  initialEntries?: NewsEventReport[]
  isOpen: boolean
  onOpenChange: (open: boolean) => void
}

export function NewsEventTimelineModal({
  eventId,
  title,
  nodeCount,
  sourceCount,
  articleId,
  initialEntries,
  isOpen,
  onOpenChange
}: NewsEventTimelineModalProps) {
  const scrollContainerRef = useRef<HTMLDivElement>(null)

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['news-event-timeline', eventId],
    queryFn: async ({
      signal
    }): Promise<{ id: string; title: string; entries: NewsEventReport[] }> => {
      const response = await fetch(`/api/news/events/${eventId}`, { signal })
      if (!response.ok) throw new Error('Event timeline unavailable')
      return response.json()
    },
    enabled: isOpen && !initialEntries,
    staleTime: 60_000,
    retry: false
  })

  const entries = initialEntries ?? data?.entries ?? []
  const steps = groupNewsEventSteps(entries)
  const actualNodeCount = steps.length || nodeCount || 0
  const actualReportCount = entries.length || sourceCount || 0
  const displayTitle = title || steps.at(-1)?.fact || data?.title || '事件时间线'
  const hasCurrentStep =
    articleId !== undefined && entries.some((entry) => entry.article_id === articleId)

  const scrollToCurrentStep = useCallback(() => {
    const target = scrollContainerRef.current?.querySelector<HTMLElement>('[aria-current="step"]')
    if (target && typeof target.scrollIntoView === 'function') {
      target.scrollIntoView({ block: 'center', behavior: 'instant' })
    }
  }, [])

  useEffect(() => {
    if (!isOpen || !hasCurrentStep) return
    scrollToCurrentStep()
  }, [isOpen, hasCurrentStep, scrollToCurrentStep])

  return (
    <ModalOverlay
      isOpen={isOpen}
      isDismissable
      onOpenChange={onOpenChange}
      className="fixed inset-0 z-50 flex items-stretch justify-center bg-black/55 backdrop-blur-xs sm:items-center sm:p-4"
    >
      <Modal className="flex h-[var(--visual-viewport-height,100dvh)] w-full flex-col overflow-hidden bg-popover text-popover-foreground shadow-2xl sm:h-auto sm:max-h-[min(84dvh,48rem)] sm:max-w-2xl sm:rounded-sm sm:border sm:border-strong">
        <Dialog className="flex min-h-0 flex-1 flex-col outline-none">
          <header className="shrink-0 border-b border-border bg-popover px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-3 sm:px-6 sm:pt-5 sm:pb-3.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 font-mono text-xs tabular-nums text-muted-foreground">
                <span
                  aria-hidden="true"
                  className="size-2 shrink-0 rounded-full"
                  style={{ backgroundColor: 'var(--line-news)' }}
                />
                <span className="font-semibold text-foreground">事件时间线</span>
                {actualNodeCount > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{actualNodeCount} 条进展</span>
                  </>
                )}
                {actualReportCount > actualNodeCount && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{actualReportCount} 篇报道</span>
                  </>
                )}
              </div>
              <ActionButton
                variant="ghost"
                size="icon"
                aria-label="关闭事件时间线"
                onPress={() => onOpenChange(false)}
                className="-mr-1.5 size-9 shrink-0"
              >
                <X className="size-4" aria-hidden="true" />
              </ActionButton>
            </div>

            <Heading
              slot="title"
              className="mt-1.5 break-words text-base font-semibold leading-6 text-foreground sm:text-lg"
            >
              {displayTitle}
            </Heading>

            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>按时间从早到晚 · 北京时间</span>
              {hasCurrentStep && (
                <button
                  type="button"
                  onClick={scrollToCurrentStep}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-sm border border-primary/35 bg-primary/8 px-2 py-0.5 font-mono text-[11px] font-medium text-primary transition-colors hover:bg-primary/14 focus-visible:outline-2 focus-visible:outline-primary"
                >
                  <LocateFixed className="size-3" aria-hidden="true" />
                  定位到本篇报道
                </button>
              )}
            </div>
          </header>

          <div
            ref={scrollContainerRef}
            className="min-h-0 flex-1 overflow-y-auto slim-scrollbar px-4 py-4 sm:px-6 sm:py-5"
          >
            {isLoading && !entries.length ? (
              <div
                role="status"
                aria-busy="true"
                aria-label="正在加载事件时间线"
                className="space-y-4"
              >
                {[0, 1, 2].map((item) => (
                  <div key={item} className="grid grid-cols-[1.125rem_minmax(0,1fr)] gap-x-3">
                    <div className="flex justify-center pt-1.5">
                      <span className="size-2.5 rounded-full bg-skeleton" />
                    </div>
                    <div className="space-y-2 pb-2">
                      <div className="skeleton-shimmer h-3 w-36 rounded-sm bg-skeleton" />
                      <div className="skeleton-shimmer h-4 w-5/6 rounded-sm bg-skeleton" />
                      <div className="skeleton-shimmer h-12 w-full rounded-sm bg-skeleton" />
                    </div>
                  </div>
                ))}
              </div>
            ) : isError && !entries.length ? (
              <div className="rounded-sm border border-border bg-card p-5 text-center">
                <p className="text-sm text-muted-foreground">
                  事件时间线暂时无法加载，请稍后重试。
                </p>
                <ActionButton variant="outline" className="mt-3" onPress={() => void refetch()}>
                  重试
                </ActionButton>
              </div>
            ) : entries.length ? (
              <NewsEventTimeline
                entries={entries}
                articleId={articleId}
                showSources
                onNavigate={() => onOpenChange(false)}
              />
            ) : (
              <p className="py-6 text-center text-sm text-muted-foreground">暂无更多进展记录。</p>
            )}
          </div>

          <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-border bg-popover px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-3">
            <Link
              href={`/news/events/${eventId}`}
              onClick={() => onOpenChange(false)}
              className="inline-flex min-h-9 items-center gap-1 text-xs font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-primary"
            >
              <span>独立页查看 / 分享</span>
              <ArrowUpRight className="size-3.5" aria-hidden="true" />
            </Link>
            <span className="hidden font-mono text-[11px] text-muted-foreground sm:inline">
              Esc 关闭
            </span>
          </footer>
        </Dialog>
      </Modal>
    </ModalOverlay>
  )
}

export function NewsEventTimelineTrigger({
  eventId,
  title,
  nodeCount,
  sourceCount,
  label,
  articleId,
  initialEntries,
  className
}: {
  eventId: string
  title: string
  nodeCount?: number
  sourceCount?: number
  label: string
  articleId?: string
  initialEntries?: NewsEventReport[]
  className?: string
}) {
  const [isOpen, setIsOpen] = useState(false)

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className={
          className ??
          'inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-sm border border-border bg-card px-2.5 text-xs font-medium text-foreground transition-colors hover:border-primary hover:text-primary focus-visible:outline-2 focus-visible:outline-ring'
        }
      >
        {label}
      </button>
      <NewsEventTimelineModal
        eventId={eventId}
        title={title}
        nodeCount={nodeCount}
        sourceCount={sourceCount}
        articleId={articleId}
        initialEntries={initialEntries}
        isOpen={isOpen}
        onOpenChange={setIsOpen}
      />
    </>
  )
}
