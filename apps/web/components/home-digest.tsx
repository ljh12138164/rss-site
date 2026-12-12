import { ArrowRight, ArrowUpRight, Cpu, GitBranch, Newspaper } from 'lucide-react'
import type { DailyReport } from '../../../shared/daily-report'
import { createArticlePath } from '../lib/article-route'
import type { HomeDigest } from '../lib/home-articles'
import type { ModelLeaderboardItem } from '../lib/leaderboard'
import { getTransitLine } from '../lib/transit-lines'
import { EditorialMotion } from './editorial-motion'
import { HomeHotRanking } from './home-hot-ranking'
import { HoverPrefetchLink } from './hover-prefetch-link'
import { FormattedDate, TranslatedRegion, TranslatedText } from './site-language'

const compactDateOptions = {
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'Asia/Shanghai'
} satisfies Intl.DateTimeFormatOptions

export { HomeDigestView as HomeDigest }
export function HomeDigestView({
  digest,
  dailyReport,
  topModels
}: {
  digest: HomeDigest
  dailyReport?: DailyReport | null
  topModels?: ModelLeaderboardItem[]
}) {
  return (
    <EditorialMotion mode="home" className="space-y-8">
      {/* Compact station heading + mobile-only channel switcher (desktop uses sidebar) */}
      <header className="space-y-3.5">
        <div
          data-motion="hero-stagger"
          className="flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="headline-display text-2xl text-foreground sm:text-[1.75rem]">
              <TranslatedText id="common.allStories" />
            </h1>
            {digest.ranking.state === 'ready' && (
              <span className="inline-flex items-center gap-2 rounded-md border border-border bg-card px-2.5 py-1 font-mono text-[11px] font-medium tabular-nums text-muted-foreground">
                <span
                  aria-hidden="true"
                  className="live-signal-dot size-1.5 rounded-full bg-primary"
                />
                <span>
                  {digest.ranking.articleCount} <TranslatedText id="home.storiesAggregated" />
                </span>
              </span>
            )}
          </div>
          <HoverPrefetchLink
            href="/daily"
            className="inline-flex min-h-8 items-center gap-1.5 rounded-md border border-border bg-card px-2.5 py-1 font-mono text-xs font-medium text-primary transition-colors hover:border-strong xl:hidden"
          >
            <TranslatedText id="daily.title" />
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </HoverPrefetchLink>
        </div>

        <TranslatedRegion
          as="nav"
          labelId="home.quickChannelNav"
          className="-mx-4 overflow-x-auto overflow-y-hidden px-4 py-0.5 no-scrollbar sm:mx-0 sm:px-0 lg:hidden"
        >
          <ul data-motion="hero-stagger" className="flex min-w-max items-center gap-2 sm:flex-wrap">
            {digest.sections.map((section) => {
              const line = getTransitLine(section.path)
              return (
                <li key={section.path}>
                  <HoverPrefetchLink
                    href={section.path}
                    className="inline-flex min-h-9 items-center gap-2 rounded-md border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-strong hover:bg-accent"
                  >
                    <span
                      aria-hidden="true"
                      className="size-2 rounded-full"
                      style={{ backgroundColor: line?.cssVar ?? 'var(--primary)' }}
                    />
                    <span>
                      {line ? (
                        <TranslatedText id={`sections.${line.id}.shortTitle`} />
                      ) : (
                        section.name
                      )}
                    </span>
                    {line && (
                      <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                        {line.sourceCount}
                      </span>
                    )}
                  </HoverPrefetchLink>
                </li>
              )
            })}
          </ul>
        </TranslatedRegion>
      </header>

      <div className="grid min-w-0 gap-8 xl:grid-cols-[minmax(0,1fr)_312px]">
        <div className="min-w-0 space-y-10">
          <HomeHotRanking ranking={digest.ranking} />

          {/* Six Transit Channel Directory Index */}
          <section aria-labelledby="section-directory">
            <div
              data-motion="reveal"
              className="mb-3.5 flex items-center justify-between border-b border-border pb-2.5"
            >
              <h2
                id="section-directory"
                className="headline-display text-lg text-foreground sm:text-xl"
              >
                <TranslatedText id="home.latestByChannel" />
              </h2>
              <HoverPrefetchLink
                href="/following"
                className="text-xs font-medium text-muted-foreground transition-colors hover:text-primary"
              >
                <TranslatedText id="home.manageFollowed" />
              </HoverPrefetchLink>
            </div>

            <div
              data-motion="bento-grid"
              className="grid min-w-0 overflow-hidden rounded-lg border border-border bg-card md:grid-cols-2"
            >
              {digest.sections.map((section) => {
                const line = getTransitLine(section.path)
                const accent = line?.cssVar ?? 'var(--primary)'
                return (
                  <section
                    key={section.path}
                    data-motion="bento-item"
                    aria-labelledby={`digest-${section.path}`}
                    className="flex min-w-0 flex-col border-b border-border p-5 last:border-b-0 md:odd:border-r md:[&:nth-last-child(-n+2)]:border-b-0"
                  >
                    <div className="mb-3 flex items-center justify-between gap-2 border-b border-border/70 pb-2.5">
                      <h3
                        id={`digest-${section.path}`}
                        className="flex min-w-0 items-center gap-2 text-sm font-semibold text-foreground"
                      >
                        <span
                          aria-hidden="true"
                          className="size-2 shrink-0 rounded-full"
                          style={{ backgroundColor: accent }}
                        />
                        <span className="truncate">
                          {line ? (
                            <TranslatedText id={`sections.${line.id}.title`} />
                          ) : (
                            section.name
                          )}
                        </span>
                      </h3>
                      <HoverPrefetchLink
                        href={section.path}
                        className="inline-flex shrink-0 items-center gap-1 font-mono text-xs text-muted-foreground transition-colors hover:text-primary"
                      >
                        <TranslatedText id="home.enterChannel" />
                        <ArrowRight className="size-3" aria-hidden="true" />
                      </HoverPrefetchLink>
                    </div>

                    {section.items.length ? (
                      <ol className="divide-y divide-border/60">
                        {section.items.map((item) => {
                          const isGithub = item.platform.id === 'github'
                          const href = isGithub
                            ? item.url
                            : createArticlePath(item.platform.id, item.title, item.articleId)

                          return (
                            <li key={item.articleId} className="py-2.5 first:pt-0 last:pb-0">
                              {isGithub ? (
                                <a
                                  href={href}
                                  target="_blank"
                                  rel="noreferrer noopener external"
                                  data-outbound
                                  className="group block focus-visible:outline-2 focus-visible:outline-ring"
                                >
                                  <span className="line-clamp-2 text-sm font-medium leading-6 text-foreground group-hover:text-primary">
                                    {item.title}
                                    <ArrowUpRight
                                      className="ml-1 inline size-3 text-muted-foreground"
                                      aria-hidden="true"
                                    />
                                  </span>
                                  <span className="mt-1 flex items-center gap-2 font-mono text-[11px] tabular-nums text-muted-foreground">
                                    <span>{item.platform.shortName}</span>
                                    {item.publishedAt && (
                                      <span>
                                        ·{' '}
                                        <FormattedDate
                                          date={item.publishedAt}
                                          options={compactDateOptions}
                                        />
                                      </span>
                                    )}
                                  </span>
                                </a>
                              ) : (
                                <HoverPrefetchLink
                                  href={href}
                                  className="group block focus-visible:outline-2 focus-visible:outline-ring"
                                >
                                  <span className="line-clamp-2 text-sm font-medium leading-6 text-foreground group-hover:text-primary">
                                    {item.title}
                                  </span>
                                  <span className="mt-1 flex items-center gap-2 font-mono text-[11px] tabular-nums text-muted-foreground">
                                    <span>{item.platform.shortName}</span>
                                    {item.publishedAt && (
                                      <span>
                                        ·{' '}
                                        <FormattedDate
                                          date={item.publishedAt}
                                          options={compactDateOptions}
                                        />
                                      </span>
                                    )}
                                  </span>
                                </HoverPrefetchLink>
                              )}
                            </li>
                          )
                        })}
                      </ol>
                    ) : (
                      <p className="py-4 text-xs text-muted-foreground">
                        <TranslatedText id="home.noUpdates" />
                      </p>
                    )}
                  </section>
                )
              })}
            </div>
          </section>
        </div>

        {/* Slim Secondary Column: Daily Report & Leaderboard */}
        <aside className="min-w-0 space-y-5">
          <section
            data-motion="reveal"
            className="rounded-lg border border-border bg-card p-5"
            aria-labelledby="aside-daily"
          >
            <div className="mb-3 flex items-center justify-between border-b border-border/70 pb-2.5">
              <h2
                id="aside-daily"
                className="flex items-center gap-2 text-sm font-semibold text-foreground"
              >
                <Newspaper className="size-4 text-primary" aria-hidden="true" />
                <TranslatedText id="daily.title" />
              </h2>
              {dailyReport ? (
                <span className="font-mono text-xs tabular-nums text-muted-foreground">
                  {dailyReport.reportDate}
                </span>
              ) : null}
            </div>
            {dailyReport ? (
              <>
                <p lang="zh-CN" className="line-clamp-3 text-xs leading-6 text-muted-foreground">
                  {dailyReport.content.overview.text}
                </p>
                <ol className="mt-3 divide-y divide-border/60 border-t border-border/70">
                  {dailyReport.content.stories.slice(0, 4).map((story, idx) => (
                    <li key={story.id} className="py-2">
                      <HoverPrefetchLink
                        href={`/daily/${dailyReport.reportDate}#${story.id}`}
                        className="group flex items-baseline gap-2 text-xs leading-5 text-foreground transition-colors hover:text-primary"
                      >
                        <span className="font-mono font-semibold tabular-nums text-primary">
                          0{idx + 1}
                        </span>
                        <span lang="zh-CN" className="line-clamp-2 min-w-0">
                          {story.title}
                        </span>
                      </HoverPrefetchLink>
                    </li>
                  ))}
                </ol>
              </>
            ) : (
              <p className="text-xs leading-6 text-muted-foreground">
                <TranslatedText id="home.dailyFallback" />
              </p>
            )}
            <HoverPrefetchLink
              href="/daily"
              className="mt-3.5 inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-border bg-background py-2 text-xs font-medium text-foreground transition-colors hover:border-strong hover:text-primary"
            >
              <TranslatedText id="home.enterDaily" />
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </HoverPrefetchLink>
          </section>

          <section
            data-motion="reveal"
            className="rounded-lg border border-border bg-card p-5"
            aria-labelledby="aside-models"
          >
            <div className="mb-3 flex items-center justify-between border-b border-border/70 pb-2.5">
              <h2
                id="aside-models"
                className="flex items-center gap-2 text-sm font-semibold text-foreground"
              >
                <Cpu className="size-4 text-primary" aria-hidden="true" />
                <TranslatedText id="nav.modelBenchmarks" />
              </h2>
              <HoverPrefetchLink
                href="/leaderboard"
                className="font-mono text-xs text-muted-foreground transition-colors hover:text-primary"
              >
                <TranslatedText id="home.fullRankings" />
              </HoverPrefetchLink>
            </div>
            {topModels && topModels.length > 0 ? (
              <ol className="divide-y divide-border/60">
                {topModels.slice(0, 5).map((model) => (
                  <li key={model.slug} className="py-2 first:pt-0 last:pb-0">
                    <HoverPrefetchLink
                      href={model.url}
                      className="flex items-center justify-between gap-2 text-xs transition-colors hover:text-primary"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="font-mono font-semibold tabular-nums text-primary">
                          {String(model.rank).padStart(2, '0')}
                        </span>
                        <span className="truncate font-medium text-foreground">{model.name}</span>
                      </span>
                      <span className="shrink-0 font-mono font-semibold tabular-nums text-muted-foreground">
                        {model.overallScore}
                      </span>
                    </HoverPrefetchLink>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-xs leading-6 text-muted-foreground">
                <TranslatedText id="home.modelsFallback" />
              </p>
            )}
            <div className="mt-3.5 grid grid-cols-2 gap-2 border-t border-border/70 pt-3">
              <HoverPrefetchLink
                href="/github"
                className="inline-flex items-center justify-center gap-1.5 rounded-md border border-border bg-background py-2 text-xs font-medium text-foreground transition-colors hover:border-strong hover:text-primary"
              >
                <GitBranch className="size-3.5" aria-hidden="true" />
                <TranslatedText id="nav.openSource" />
              </HoverPrefetchLink>
              <HoverPrefetchLink
                href="/skills"
                className="inline-flex items-center justify-center gap-1.5 rounded-md border border-border bg-background py-2 text-xs font-medium text-foreground transition-colors hover:border-strong hover:text-primary"
              >
                <TranslatedText id="nav.trendingSkills" />
              </HoverPrefetchLink>
            </div>
          </section>
        </aside>
      </div>
    </EditorialMotion>
  )
}
