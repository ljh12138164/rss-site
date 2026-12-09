import { ArrowRight, ArrowUpRight } from 'lucide-react'
import Link from 'next/link'
import { articleSource, createArticlePath } from '../lib/article-route'
import type { HotItem } from '../lib/hot-feed'
import type { HomeArticleNewsEvent } from '../lib/news-event-repository'
import type { OutboundReturnPath } from '../lib/outbound-link'
import { findSignalSource, type SignalSource } from '../lib/technology-sources'
import { ArticleBookmarkButton } from './article-bookmark-button'
import { CoverImage } from './cover-image'
import { GitHubRepositoryRow } from './github-repository-row'
import { formatNewsEventDate } from './news-event-timeline'
import { NewsEventTimelineTrigger } from './news-event-timeline-modal'
import { FormattedDate } from './site-language'
import { SourceIcon } from './source-icon'

const dateOptions = {
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'Asia/Shanghai'
} satisfies Intl.DateTimeFormatOptions

function resolveLatestEventDestination(
  event: HomeArticleNewsEvent,
  fallbackHref: string
): { href: string; isInternal: boolean } {
  const sourceEntry = articleSource(event.latest.source)?.source
  if (sourceEntry?.isArticle && event.latest.articleId) {
    return {
      href: createArticlePath(event.latest.source, event.latest.article, event.latest.articleId),
      isInternal: true
    }
  }
  if (/^https?:\/\//i.test(event.latest.url)) {
    return { href: event.latest.url, isInternal: false }
  }
  return {
    href: fallbackHref,
    isInternal: fallbackHref.startsWith('/')
  }
}

export function HotList({
  items,
  returnTo = '/technology',
  source
}: {
  items: (HotItem & { platform?: SignalSource; section?: OutboundReturnPath })[]
  returnTo?: OutboundReturnPath
  source?: string
}) {
  if (!items.length) return null

  return (
    <ol
      data-motion="reveal"
      className="editorial-surface divide-y divide-border/70 overflow-hidden rounded-xl"
    >
      {items.map((item) => {
        const sourceId = item.platform?.id ?? source
        const platform = item.platform ?? (sourceId ? findSignalSource(sourceId) : undefined)
        if (sourceId === 'github') {
          return (
            <GitHubRepositoryRow
              item={item}
              key={`${sourceId}:${item.sourceKey}`}
              returnTo={returnTo}
            />
          )
        }
        const internalHref =
          sourceId && item.articleId
            ? createArticlePath(sourceId, item.title, item.articleId)
            : null
        const isInternal = Boolean(internalHref)
        const href = internalHref ?? item.url
        const LinkComponent = isInternal ? Link : 'a'
        const outboundProps = isInternal
          ? {}
          : { target: '_blank', rel: 'noreferrer noopener external', 'data-outbound': '' }
        const hasImage = Boolean(item.imageUrl?.trim())

        if (item.newsEvent) {
          const event = item.newsEvent
          const destination = resolveLatestEventDestination(event, href)
          const EventLinkComponent = destination.isInternal ? Link : 'a'
          const eventOutboundProps = destination.isInternal
            ? {}
            : { target: '_blank', rel: 'noreferrer noopener external', 'data-outbound': '' }
          const earliestSource = findSignalSource(event.earliest.source)
          const latestSource = findSignalSource(event.latest.source)
          const latestDateCandidate = new Date(event.latest.reportedAt)
          const latestDate = Number.isNaN(latestDateCandidate.getTime())
            ? item.publishedAt
            : latestDateCandidate
          const hiddenStepCount = Math.max(0, event.nodeCount - 2)

          return (
            <li
              className="group/row spotlight-surface relative px-4 py-4 transition-colors hover:bg-row-highlight focus-within:bg-row-highlight sm:px-6 sm:py-5"
              data-spotlight
              key={`event:${event.id}`}
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-[2px] opacity-85"
                style={{
                  background: 'linear-gradient(90deg, var(--line-news), transparent 72%)'
                }}
              />
              <article className="min-w-0">
                <div
                  className={
                    hasImage
                      ? 'grid min-w-0 grid-cols-[minmax(0,1fr)_88px] gap-4 sm:grid-cols-[minmax(0,1fr)_120px]'
                      : 'min-w-0'
                  }
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] tabular-nums text-muted-foreground">
                      <span
                        aria-hidden="true"
                        className="size-1.5 shrink-0 rounded-full"
                        style={{ backgroundColor: 'var(--line-news)' }}
                      />
                      <span className="font-semibold text-foreground">事件进展</span>
                      <span aria-hidden="true">·</span>
                      <span>{event.nodeCount} 条进展</span>
                      {event.sourceCount > event.nodeCount && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{event.sourceCount} 篇报道</span>
                        </>
                      )}
                    </div>

                    <EventLinkComponent
                      className="group mt-1.5 block min-w-0 text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                      href={destination.href}
                      {...eventOutboundProps}
                    >
                      <span className="flex min-w-0 items-start gap-1.5 text-[0.9375rem] font-semibold leading-6 group-hover:text-primary sm:text-base">
                        <span
                          className="min-w-0 line-clamp-2 wrap-anywhere"
                          title={event.latest.fact}
                        >
                          {event.latest.fact}
                        </span>
                        {destination.isInternal ? (
                          <ArrowRight
                            aria-hidden="true"
                            className="mt-1 size-3.5 shrink-0 text-muted-foreground group-hover:text-primary"
                          />
                        ) : (
                          <ArrowUpRight
                            aria-hidden="true"
                            className="mt-1 size-3.5 shrink-0 text-muted-foreground group-hover:text-primary"
                          />
                        )}
                      </span>
                    </EventLinkComponent>
                  </div>

                  {hasImage && (
                    <CoverImage
                      src={item.imageUrl}
                      thumbSrc={item.thumbnailUrl}
                      previewLabel={event.latest.fact}
                      width={160}
                      height={100}
                      className="w-[88px] rounded-lg sm:w-[120px]"
                    />
                  )}
                </div>

                <div className="mt-3 rounded-lg border border-border/80 bg-background/60 px-3.5 py-3 dark:bg-background/35">
                  <div className="grid grid-cols-[0.875rem_minmax(0,1fr)] gap-x-2.5">
                    <div aria-hidden="true" className="relative flex justify-center">
                      <span
                        className="absolute top-2.5 bottom-0 w-px opacity-45"
                        style={{ backgroundColor: 'var(--line-news)' }}
                      />
                      <span
                        className="relative mt-1 size-2 shrink-0 rounded-full border-2 bg-card"
                        style={{ borderColor: 'var(--line-news)' }}
                      />
                    </div>
                    <div className="min-w-0 pb-2">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] tabular-nums text-muted-foreground">
                        <span className="font-semibold text-foreground/80">最早</span>
                        <span>
                          报道于{' '}
                          <time dateTime={event.earliest.reportedAt}>
                            {formatNewsEventDate(event.earliest.reportedAt, 'compact')}
                          </time>
                        </span>
                        {earliestSource && (
                          <span className="font-sans text-muted-foreground/90">
                            · {earliestSource.shortName}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 line-clamp-1 break-words text-xs leading-5 text-muted-foreground">
                        {event.earliest.fact}
                      </p>
                    </div>

                    {hiddenStepCount > 0 && (
                      <>
                        <div aria-hidden="true" className="relative flex justify-center">
                          <span
                            className="h-full border-l border-dashed opacity-55"
                            style={{ borderColor: 'var(--line-news)' }}
                          />
                        </div>
                        <p className="pb-2 font-mono text-[11px] tabular-nums text-muted-foreground">
                          中间含 {hiddenStepCount} 条进展
                        </p>
                      </>
                    )}

                    <div aria-hidden="true" className="relative flex justify-center">
                      <span
                        className="relative mt-1 size-2 shrink-0 rounded-full"
                        style={{ backgroundColor: 'var(--line-news)' }}
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] tabular-nums text-muted-foreground">
                        <span className="font-semibold text-foreground">最新</span>
                        <span>
                          报道于{' '}
                          <time dateTime={event.latest.reportedAt}>
                            {formatNewsEventDate(event.latest.reportedAt, 'compact')}
                          </time>
                        </span>
                        {latestSource && (
                          <span className="font-sans text-muted-foreground/90">
                            · {latestSource.shortName}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 line-clamp-2 break-words text-xs font-medium leading-5 text-foreground">
                        {event.latest.fact}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-2.5 flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1.5 font-mono text-xs text-muted-foreground">
                  <NewsEventTimelineTrigger
                    eventId={event.id}
                    title={event.latest.fact || event.title}
                    nodeCount={event.nodeCount}
                    sourceCount={event.sourceCount}
                    label={`查看全部 ${event.nodeCount} 条进展`}
                  />
                  {platform && (
                    <Link
                      href={`${item.section ?? returnTo}/${platform.id}`}
                      aria-label={`浏览 ${platform.name}`}
                      className="inline-flex min-h-8 max-w-full items-center gap-1.5 font-sans hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                    >
                      <SourceIcon className="size-3.5 shrink-0" source={platform} />
                      <span className="truncate font-medium">{platform.shortName}</span>
                    </Link>
                  )}
                  {latestDate ? (
                    <time
                      className="whitespace-nowrap tabular-nums"
                      dateTime={latestDate.toISOString()}
                    >
                      <FormattedDate date={latestDate} options={dateOptions} />
                    </time>
                  ) : null}
                  <ArticleBookmarkButton
                    id={item.articleId ?? item.sourceKey}
                    title={event.latest.fact}
                    url={destination.href}
                    source={sourceId}
                    sourceName={platform?.name}
                    section={returnTo.replace(/^\//, '')}
                    variant="icon"
                    className="ml-auto size-8 shrink-0"
                  />
                </div>
              </article>
            </li>
          )
        }

        return (
          <li
            className="group/row spotlight-surface px-4 py-4 transition-colors hover:bg-row-highlight focus-within:bg-row-highlight sm:px-6 sm:py-5"
            data-spotlight
            key={`${sourceId ?? ''}:${item.sourceKey}`}
          >
            <article className="min-w-0">
              <div
                className={
                  hasImage
                    ? 'grid min-w-0 grid-cols-[minmax(0,1fr)_88px] gap-4 sm:grid-cols-[minmax(0,1fr)_120px]'
                    : 'min-w-0'
                }
              >
                <div className="min-w-0">
                  <LinkComponent
                    className="group block min-w-0 text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                    href={href}
                    {...outboundProps}
                  >
                    <span className="flex min-w-0 items-start gap-1.5 text-[0.9375rem] font-semibold leading-6 group-hover:text-primary sm:text-base">
                      <span className="min-w-0 line-clamp-2 wrap-anywhere" title={item.title}>
                        {item.title}
                      </span>
                      {internalHref ? (
                        <ArrowRight
                          aria-hidden="true"
                          className="mt-1 size-3.5 shrink-0 text-muted-foreground group-hover:text-primary"
                        />
                      ) : (
                        <ArrowUpRight
                          aria-hidden="true"
                          className="mt-1 size-3.5 shrink-0 text-muted-foreground group-hover:text-primary"
                        />
                      )}
                    </span>
                    {item.summary ? (
                      <span className="mt-1.5 line-clamp-2 text-pretty text-sm leading-6 text-muted-foreground">
                        {item.summary}
                      </span>
                    ) : null}
                  </LinkComponent>

                  <div className="mt-2.5 flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-xs text-muted-foreground">
                    {platform && (
                      <Link
                        href={`${item.section ?? returnTo}/${platform.id}`}
                        aria-label={`浏览 ${platform.name}`}
                        className="inline-flex min-h-8 max-w-full items-center gap-1.5 font-sans hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                      >
                        <SourceIcon className="size-3.5 shrink-0" source={platform} />
                        <span className="truncate font-medium">{platform.shortName}</span>
                      </Link>
                    )}
                    {item.author ? <span className="max-w-28 truncate">{item.author}</span> : null}
                    {item.publishedAt ? (
                      <time
                        className="whitespace-nowrap tabular-nums"
                        dateTime={item.publishedAt.toISOString()}
                      >
                        <FormattedDate date={item.publishedAt} options={dateOptions} />
                      </time>
                    ) : null}
                    <ArticleBookmarkButton
                      id={item.articleId ?? item.sourceKey}
                      title={item.title}
                      url={internalHref ?? item.url}
                      source={sourceId}
                      sourceName={platform?.name}
                      section={returnTo.replace(/^\//, '')}
                      variant="icon"
                      className="ml-auto size-8 shrink-0"
                    />
                  </div>
                </div>

                {hasImage && (
                  <CoverImage
                    src={item.imageUrl}
                    thumbSrc={item.thumbnailUrl}
                    previewLabel={item.title}
                    width={160}
                    height={100}
                    className="w-[88px] rounded-lg sm:w-[120px]"
                  />
                )}
              </div>
            </article>
          </li>
        )
      })}
    </ol>
  )
}
