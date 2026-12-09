import { ArrowRight, ArrowUpRight, Flame, GitMerge } from 'lucide-react'
import Link from 'next/link'
import type { HotRanking, HotReference } from '../../../shared/hot-ranking'
import { createArticlePath } from '../lib/article-route'
import { findSignalSource } from '../lib/technology-sources'
import { getTransitLine, getTransitLineColor } from '../lib/transit-lines'
import { CoverImage } from './cover-image'
import { FormattedDate, TranslatedText } from './site-language'
import { SourceIcon } from './source-icon'

const dateOptions = {
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'Asia/Shanghai'
} satisfies Intl.DateTimeFormatOptions

function referenceHref(ref: HotReference) {
  if (ref.available !== false) {
    return {
      internal: true as const,
      href: createArticlePath(ref.source, ref.title, ref.id)
    }
  }
  return { internal: false as const, href: ref.url }
}

function ReferenceLink({ reference }: { reference: HotReference }) {
  const source = findSignalSource(reference.source)
  const label = source?.shortName ?? reference.source
  const target = referenceHref(reference)
  const className =
    'inline-flex max-w-full items-center gap-1.5 rounded-lg border border-border bg-background/80 px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:border-primary/60 hover:bg-accent/50 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring'

  if (target.internal) {
    return (
      <Link href={target.href} title={reference.title} className={className}>
        {source && <SourceIcon source={source} className="size-3.5 shrink-0" />}
        <span className="truncate font-medium text-foreground">{label}</span>
        <span className="hidden truncate sm:inline">{reference.title}</span>
      </Link>
    )
  }

  return (
    <a
      href={target.href}
      target="_blank"
      rel="noreferrer noopener external"
      data-outbound
      title={reference.title}
      className={className}
    >
      {source && <SourceIcon source={source} className="size-3.5 shrink-0" />}
      <span className="truncate font-medium text-foreground">{label}</span>
      <span className="hidden truncate sm:inline">{reference.title}</span>
      <ArrowUpRight className="size-3 shrink-0" aria-hidden="true" />
    </a>
  )
}

export function HomeHotRanking({ ranking }: { ranking: HotRanking }) {
  return (
    <section aria-labelledby="hot-ranking">
      <div
        data-motion="hero-stagger"
        className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3"
      >
        <div className="flex items-center gap-2">
          <GitMerge aria-hidden="true" className="size-4 text-primary" />
          <h2 id="hot-ranking" className="headline-display text-lg text-foreground sm:text-xl">
            <TranslatedText id="home.trendingAcrossSources" />
          </h2>
          {ranking.state === 'ready' && ranking.delayed && (
            <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2.5 py-0.5 font-mono text-[11px] font-medium text-amber-600 dark:text-amber-300">
              <TranslatedText id="home.updatesDelayed" />
            </span>
          )}
        </div>
        {ranking.state === 'ready' && (
          <time
            dateTime={ranking.computedAt}
            className="font-mono text-xs tabular-nums text-muted-foreground"
          >
            <FormattedDate date={new Date(ranking.computedAt)} options={dateOptions} /> ·{' '}
            {ranking.articleCount} <TranslatedText id="home.storiesAggregated" />
          </time>
        )}
      </div>

      {ranking.state === 'unavailable' ? (
        <div className="editorial-surface rounded-xl px-5 py-10 text-center">
          <p className="text-sm font-medium text-foreground">
            <TranslatedText id="home.rankingUnavailable" />
          </p>
          <p className="mt-1.5 text-xs text-muted-foreground">
            <TranslatedText id="common.refreshLater" />
          </p>
        </div>
      ) : !ranking.entries.length ? (
        <div className="editorial-surface rounded-xl px-5 py-10 text-center">
          <p className="text-sm font-medium text-foreground">
            <TranslatedText id="home.noMatchingStories" />
          </p>
        </div>
      ) : (
        <ol className="relative space-y-4">
          {ranking.entries.map((entry, index) => {
            const rank = index + 1
            const isLead = index === 0
            const leadRef = entry.references[0]
            const line = getTransitLine(leadRef?.section)
            const lineColor = getTransitLineColor(leadRef?.section)
            const leadTarget = leadRef ? referenceHref(leadRef) : null
            const hasImage = Boolean(entry.imageUrl?.trim())

            return (
              <li
                key={entry.eventId}
                data-motion={isLead ? 'hero-stagger' : 'reveal'}
                className="relative pl-8 sm:pl-10"
              >
                {/* Continuous vertical transit spine */}
                <span
                  aria-hidden="true"
                  className="absolute top-0 bottom-0 left-[9px] w-[2px] sm:left-[11px]"
                  style={{
                    backgroundColor: lineColor,
                    opacity: isLead ? 0.65 : 0.4,
                    top: isLead ? '22px' : 0,
                    bottom: index === ranking.entries.length - 1 ? 'calc(100% - 24px)' : '-16px'
                  }}
                />
                {/* Circular station / interchange node */}
                <span
                  aria-hidden="true"
                  className="absolute top-[16px] left-[2px] flex size-4 items-center justify-center rounded-full border-2 bg-background sm:left-[4px]"
                  style={{ borderColor: lineColor }}
                >
                  <span
                    className="size-1.5 rounded-full"
                    style={{
                      backgroundColor: rank <= 3 ? lineColor : 'transparent'
                    }}
                  />
                </span>

                <article
                  data-spotlight
                  data-motion={isLead ? 'tilt' : undefined}
                  className={
                    isLead
                      ? 'editorial-surface editorial-surface-interactive spotlight-surface group/lead relative rounded-2xl p-5 sm:p-6'
                      : 'editorial-surface editorial-surface-interactive spotlight-surface relative rounded-xl p-4 sm:p-5'
                  }
                >
                  {isLead && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 top-0 h-[2px] opacity-90"
                      style={{
                        background: `linear-gradient(90deg, ${lineColor}, transparent 70%)`
                      }}
                    />
                  )}
                  <div className="mb-2.5 flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums">
                    <span
                      className={
                        isLead
                          ? 'inline-flex items-center rounded-md bg-primary/15 px-2 py-0.5 font-bold text-primary'
                          : 'font-bold text-foreground'
                      }
                    >
                      {String(rank).padStart(2, '0')}
                    </span>
                    {line && (
                      <span
                        className="inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-background/70 px-2.5 py-0.5 font-sans text-xs font-medium"
                        style={{ color: line.cssVar }}
                      >
                        <span
                          aria-hidden="true"
                          className="size-1.5 rounded-full"
                          style={{ backgroundColor: line.cssVar }}
                        />
                        <TranslatedText id={`sections.${line.id}.shortTitle`} />
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 rounded-full border border-border/80 bg-background/70 px-2.5 py-0.5 text-[11px] text-foreground">
                      <GitMerge className="size-3 text-primary" aria-hidden="true" />
                      {entry.participants} <TranslatedText id="home.sourcesCount" />
                    </span>
                    <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 text-primary">
                      <Flame className="size-3.5" aria-hidden="true" />
                      <span className="font-semibold">{entry.heat.toFixed(1)}</span>
                    </span>
                  </div>

                  <div
                    className={
                      hasImage
                        ? isLead
                          ? 'grid min-w-0 grid-cols-[minmax(0,1fr)_104px] gap-4 sm:grid-cols-[minmax(0,1fr)_168px] sm:gap-6'
                          : 'grid min-w-0 grid-cols-[minmax(0,1fr)_88px] gap-4 sm:grid-cols-[minmax(0,1fr)_120px]'
                        : 'min-w-0'
                    }
                  >
                    <div className="min-w-0">
                      <h3
                        className={
                          isLead
                            ? 'headline-display text-lg leading-snug text-foreground sm:text-[1.35rem]'
                            : 'text-base font-semibold leading-snug text-foreground sm:text-[1.0625rem]'
                        }
                      >
                        {leadTarget ? (
                          leadTarget.internal ? (
                            <Link
                              href={leadTarget.href}
                              className="group inline-flex items-start gap-1.5 hover:text-primary focus-visible:outline-2 focus-visible:outline-ring"
                            >
                              <span className="min-w-0 wrap-anywhere">{entry.title}</span>
                              <ArrowRight
                                aria-hidden="true"
                                className="mt-1 size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary"
                              />
                            </Link>
                          ) : (
                            <a
                              href={leadTarget.href}
                              target="_blank"
                              rel="noreferrer noopener external"
                              data-outbound
                              className="group inline-flex items-start gap-1.5 hover:text-primary focus-visible:outline-2 focus-visible:outline-ring"
                            >
                              <span className="min-w-0 wrap-anywhere">{entry.title}</span>
                              <ArrowUpRight
                                aria-hidden="true"
                                className="mt-1 size-4 shrink-0 text-muted-foreground group-hover:text-primary"
                              />
                            </a>
                          )
                        ) : (
                          entry.title
                        )}
                      </h3>
                      <p
                        className={
                          isLead
                            ? 'mt-2.5 line-clamp-3 text-pretty text-sm leading-6 text-muted-foreground sm:text-[0.9375rem]'
                            : 'mt-2 line-clamp-2 text-pretty text-sm leading-6 text-muted-foreground'
                        }
                      >
                        {entry.summary}
                      </p>
                    </div>

                    {hasImage && (
                      <CoverImage
                        src={entry.imageUrl}
                        thumbSrc={entry.thumbnailUrl}
                        previewLabel={entry.title}
                        width={isLead ? 240 : 160}
                        height={isLead ? 150 : 100}
                        className={
                          isLead
                            ? 'w-[104px] rounded-xl sm:w-[168px]'
                            : 'w-[88px] rounded-lg sm:w-[120px]'
                        }
                      />
                    )}
                  </div>

                  {entry.references.length > 0 && (
                    <div className="mt-3.5 flex flex-wrap gap-2 border-t border-border/70 pt-3">
                      {entry.references.map((ref) => (
                        <ReferenceLink key={ref.id} reference={ref} />
                      ))}
                    </div>
                  )}
                </article>
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}
