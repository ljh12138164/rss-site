import { ChevronDown, ExternalLink } from 'lucide-react'
import Link from 'next/link'
import { articleSource, createArticlePath } from '../lib/article-route'
import type { NewsEventReport } from '../lib/news-event-repository'
import { SourceIcon } from './source-icon'

export interface NewsEventStep {
  id: string
  fact: string
  reportedAt: string
  reports: NewsEventReport[]
}

const dateFormatter = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23'
})

export function formatNewsEventDate(iso: string, variant: 'full' | 'compact' = 'full'): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  const parts = new Map(dateFormatter.formatToParts(date).map((part) => [part.type, part.value]))
  const year = parts.get('year') ?? ''
  const month = parts.get('month') ?? ''
  const day = parts.get('day') ?? ''
  const hour = parts.get('hour') ?? ''
  const minute = parts.get('minute') ?? ''
  return variant === 'compact'
    ? `${month}-${day} ${hour}:${minute}`
    : `${year}-${month}-${day} ${hour}:${minute}`
}

export function groupNewsEventSteps(entries: NewsEventReport[]): NewsEventStep[] {
  const steps = new Map<string, NewsEventStep>()
  for (const entry of entries) {
    const existing = steps.get(entry.id)
    if (existing) {
      existing.reports.push(entry)
    } else {
      steps.set(entry.id, {
        id: entry.id,
        fact: entry.fact,
        reportedAt: entry.reported_at,
        reports: [entry]
      })
    }
  }
  return Array.from(steps.values())
}

function ReportRow({
  report,
  stepFact,
  articleId,
  onNavigate
}: {
  report: NewsEventReport
  stepFact: string
  articleId?: string
  onNavigate?: () => void
}) {
  const source = articleSource(report.source)?.source
  const isCurrent = articleId !== undefined && report.article_id === articleId
  const path =
    source?.isArticle && report.article_id && !isCurrent
      ? createArticlePath(report.source, report.article, report.article_id)
      : null
  const original = /^https?:\/\//i.test(report.url) ? report.url : null
  const trimmedQuote = report.quote.trim()
  const showQuote =
    Boolean(trimmedQuote) &&
    trimmedQuote !== stepFact.trim() &&
    trimmedQuote !== report.article.trim()

  return (
    <li className="py-2 first:pt-1.5 last:pb-0.5">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <div className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
          {source && <SourceIcon source={source} className="size-4" />}
          <span className="truncate font-medium text-foreground/85">
            {source?.shortName ?? report.source}
          </span>
          {isCurrent && (
            <span className="rounded-sm bg-primary/12 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-primary">
              本篇
            </span>
          )}
        </div>
        {original && (
          <a
            href={original}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`原文 ${report.article}`}
            className="inline-flex shrink-0 items-center gap-1 font-mono text-xs font-medium text-primary hover:underline"
          >
            <span>原文</span>
            <ExternalLink className="size-3" aria-hidden="true" />
          </a>
        )}
      </div>

      {path ? (
        <Link
          href={path}
          onClick={onNavigate}
          className="mt-1 block break-words text-sm leading-5 text-foreground transition-colors hover:text-primary hover:underline"
        >
          {report.article}
        </Link>
      ) : (
        <p className="mt-1 break-words text-sm font-medium leading-5 text-foreground">
          {report.article}
        </p>
      )}

      {showQuote && (
        <blockquote className="mt-1.5 border-l-2 border-border pl-2.5 break-words text-xs leading-5 text-muted-foreground">
          {trimmedQuote}
        </blockquote>
      )}
    </li>
  )
}

export function NewsEventTimeline({
  entries,
  articleId,
  showSources = true,
  onNavigate
}: {
  entries: NewsEventReport[]
  articleId?: string
  showSources?: boolean
  onNavigate?: () => void
}) {
  const steps = groupNewsEventSteps(entries)

  return (
    <ol className="space-y-4">
      {steps.map((step, index) => {
        const isFirst = index === 0
        const isLast = index === steps.length - 1
        const current =
          articleId !== undefined && step.reports.some((row) => row.article_id === articleId)

        return (
          <li
            key={step.id}
            aria-current={current ? 'step' : undefined}
            data-current-step={current ? 'true' : undefined}
            className="group relative grid grid-cols-[1.125rem_minmax(0,1fr)] gap-x-3"
          >
            <div aria-hidden="true" className="relative flex justify-center">
              <span
                className="absolute top-3.5 -bottom-4 w-[2px] opacity-35 group-last:hidden"
                style={{ backgroundColor: 'var(--line-news)' }}
              />
              {current ? (
                <span className="relative mt-1.5 size-2.5 rounded-full bg-primary ring-4 ring-primary/20" />
              ) : isLast ? (
                <span
                  className="relative mt-1.5 size-2.5 rounded-full ring-2 ring-background"
                  style={{ backgroundColor: 'var(--line-news)' }}
                />
              ) : isFirst ? (
                <span
                  className="relative mt-1.5 size-2.5 rounded-full border-2 bg-card ring-2 ring-background"
                  style={{ borderColor: 'var(--line-news)' }}
                />
              ) : (
                <span className="relative mt-1.5 size-2 rounded-full bg-muted-foreground/65 ring-2 ring-background" />
              )}
            </div>

            <div
              className={
                current
                  ? 'min-w-0 rounded-sm border border-primary/40 bg-primary/6 px-3.5 py-3'
                  : 'min-w-0 pb-1'
              }
            >
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                <span className="font-mono tabular-nums text-muted-foreground">
                  报道于{' '}
                  <time dateTime={step.reportedAt}>{formatNewsEventDate(step.reportedAt)}</time>
                </span>
                {current && (
                  <span className="rounded-sm bg-primary px-1.5 py-0.5 font-mono text-[11px] leading-none font-semibold text-primary-foreground">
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
                    style={{ borderColor: 'color-mix(in srgb, var(--line-news) 55%, transparent)' }}
                  >
                    最新
                  </span>
                )}
              </div>

              <p className="mt-1.5 break-words text-sm font-semibold leading-6 text-foreground sm:text-[0.9375rem]">
                {step.fact}
              </p>

              {showSources ? (
                <ul className="mt-2 divide-y divide-border/80 rounded-sm border border-border/80 bg-card/70 px-3 py-1">
                  {step.reports.map((report) => (
                    <ReportRow
                      key={report.evidence_id}
                      report={report}
                      stepFact={step.fact}
                      articleId={articleId}
                      onNavigate={onNavigate}
                    />
                  ))}
                </ul>
              ) : (
                <details open={current} className="group/sources mt-1.5">
                  <summary className="flex min-h-8 w-fit cursor-pointer list-none items-center gap-1.5 rounded-sm font-mono text-xs font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-primary [&::-webkit-details-marker]:hidden">
                    <ChevronDown
                      className="size-3.5 transition-transform group-open/sources:rotate-180"
                      aria-hidden="true"
                    />
                    {step.reports.length} 篇报道与来源
                  </summary>
                  <ul className="mt-1.5 divide-y divide-border/80 rounded-sm border border-border/80 bg-card/70 px-3 py-1">
                    {step.reports.map((report) => (
                      <ReportRow
                        key={report.evidence_id}
                        report={report}
                        stepFact={step.fact}
                        articleId={articleId}
                        onNavigate={onNavigate}
                      />
                    ))}
                  </ul>
                </details>
              )}
            </div>
          </li>
        )
      })}
    </ol>
  )
}
