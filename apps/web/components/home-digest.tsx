import { ArrowRight, ArrowUpRight, Cpu, GitBranch, Newspaper } from 'lucide-react'
import Link from 'next/link'
import type { DailyReport } from '../../../shared/daily-report'
import { createArticlePath } from '../lib/article-route'
import type { HomeDigest } from '../lib/home-articles'
import type { ModelLeaderboardItem } from '../lib/leaderboard'
import { getTransitLine } from '../lib/transit-lines'
import { EditorialMotion } from './editorial-motion'
import { HomeHotRanking } from './home-hot-ranking'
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
    <EditorialMotion mode="home" className="space-y-9">
      {/* Compact station heading + mobile-ready 6-line pills */}
      <header className="space-y-4">
        <div
          data-motion="hero-stagger"
          className="flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="headline-display text-2xl text-foreground sm:text-[1.875rem]">
              <TranslatedText id="common.allStories" />
            </h1>
            {digest.ranking.state === 'ready' && (
              <span className="inline-flex items-center gap-2 rounded-full border border-border bg-card/90 px-3 py-1 font-mono text-[11px] font-medium tabular-nums text-muted-foreground shadow-xs">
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
          <Link
            href="/daily"
            className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 font-mono text-xs font-medium text-primary transition-colors hover:border-primary/60 xl:hidden"
          >
            <TranslatedText id="daily.title" />
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>

        <TranslatedRegion
          as="nav"
          labelId="home.quickChannelNav"
          className="-mx-4 overflow-x-auto overflow-y-hidden px-4 py-0.5 no-scrollbar sm:mx-0 sm:px-0"
        >
          <ul data-motion="hero-stagger" className="flex min-w-max items-center gap-2 sm:flex-wrap">
            {digest.sections.map((section) => {
              const line = getTransitLine(section.path)
              return (
                <li key={section.path}>
                  <Link
                    href={section.path}
                    data-spotlight
                    className="spotlight-surface inline-flex min-h-9 items-center gap-2 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-medium text-foreground shadow-xs transition-[border-color,background-color,transform] duration-150 hover:-translate-y-px hover:border-strong hover:bg-accent"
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
                  </Link>
                </li>
              )
            })}
          </ul>
        </TranslatedRegion>
      </header>

      <div className="grid min-w-0 gap-8 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-11">
          <HomeHotRanking ranking={digest.ranking} />

          {/* Six Transit Channel Bento Boards */}
          <section aria-labelledby="section-directory">
            <div
              data-motion="reveal"
              className="mb-4 flex items-center justify-between border-b border-border pb-3"
            >
              <h2
                id="section-directory"
                className="headline-display text-lg text-foreground sm:text-xl"
              >
                <TranslatedText id="home.latestByChannel" />
              </h2>
              <Link
                href="/following"
                className="inline-flex min-h-8 items-center rounded-full px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-primary"
              >
                <TranslatedText id="home.manageFollowed" />
              </Link>
            </div>

            <div data-motion="bento-grid" className="grid min-w-0 gap-4 md:grid-cols-2">
              {digest.sections.map((section) => {
                const line = getTransitLine(section.path)
                const accent = line?.cssVar ?? 'var(--primary)'
                return (
                  <section
                    key={section.path}
                    data-motion="bento-item"
                    data-spotlight
                    aria-labelledby={`digest-${section.path}`}
                    className="editorial-surface editorial-surface-interactive spotlight-surface relative flex min-w-0 flex-col rounded-xl p-5"
                  >
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 top-0 h-[2px] opacity-85"
                      style={{
                        background: `linear-gradient(90deg, ${accent}, transparent 75%)`
                      }}
                    />
                    <div className="mb-3.5 flex items-center justify-between gap-2 border-b border-border/70 pb-3">
                      <h3
                        id={`digest-${section.path}`}
                        className="flex min-w-0 items-center gap-2 text-sm font-semibold text-foreground"
                      >
                        <span
                          aria-hidden="true"
                          className="size-2.5 shrink-0 rounded-full"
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
                      <Link
                        href={section.path}
                        className="inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 font-mono text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-primary"
                      >
                        <TranslatedText id="home.enterChannel" />
                        <ArrowRight className="size-3" aria-hidden="true" />
                      </Link>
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
                                <Link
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
                                </Link>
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
            data-spotlight
            className="editorial-surface editorial-surface-interactive spotlight-surface relative rounded-xl p-5"
            aria-labelledby="aside-daily"
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-primary via-primary/35 to-transparent"
            />
            <div className="mb-3 flex items-center justify-between border-b border-border/70 pb-2.5">
              <h2
                id="aside-daily"
                className="flex items-center gap-2 text-sm font-semibold text-foreground"
              >
                <Newspaper className="size-4 text-primary" aria-hidden="true" />
                <TranslatedText id="daily.title" />
              </h2>
              {dailyReport ? (
                <span className="rounded-md bg-muted px-2 py-0.5 font-mono text-[11px] tabular-nums text-muted-foreground">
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
                      <Link
                        href={`/daily/${dailyReport.reportDate}#${story.id}`}
                        className="group flex items-baseline gap-2 text-xs leading-5 text-foreground transition-colors hover:text-primary"
                      >
                        <span className="font-mono font-semibold tabular-nums text-primary">
                          0{idx + 1}
                        </span>
                        <span lang="zh-CN" className="line-clamp-2 min-w-0">
                          {story.title}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ol>
              </>
            ) : (
              <p className="text-xs leading-6 text-muted-foreground">
                <TranslatedText id="home.dailyFallback" />
              </p>
            )}
            <Link
              href="/daily"
              className="mt-3.5 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-border bg-background/80 py-2 text-xs font-medium text-foreground transition-colors hover:border-primary/60 hover:bg-accent hover:text-primary"
            >
              <TranslatedText id="home.enterDaily" />
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </section>

          <section
            data-motion="reveal"
            data-spotlight
            className="editorial-surface editorial-surface-interactive spotlight-surface rounded-xl p-5"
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
              <Link
                href="/leaderboard"
                className="font-mono text-xs text-muted-foreground transition-colors hover:text-primary"
              >
                <TranslatedText id="home.fullRankings" />
              </Link>
            </div>
            {topModels && topModels.length > 0 ? (
              <ol className="divide-y divide-border/60">
                {topModels.slice(0, 5).map((model) => (
                  <li key={model.slug} className="py-2 first:pt-0 last:pb-0">
                    <Link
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
                    </Link>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-xs leading-6 text-muted-foreground">
                <TranslatedText id="home.modelsFallback" />
              </p>
            )}
            <div className="mt-3.5 grid grid-cols-2 gap-2 border-t border-border/70 pt-3">
              <Link
                href="/github"
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-border bg-background/80 py-2 text-xs font-medium text-foreground transition-colors hover:border-primary/60 hover:bg-accent hover:text-primary"
              >
                <GitBranch className="size-3.5" aria-hidden="true" />
                <TranslatedText id="nav.openSource" />
              </Link>
              <Link
                href="/skills"
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-border bg-background/80 py-2 text-xs font-medium text-foreground transition-colors hover:border-primary/60 hover:bg-accent hover:text-primary"
              >
                <TranslatedText id="nav.trendingSkills" />
              </Link>
            </div>
          </section>
        </aside>
      </div>
    </EditorialMotion>
  )
}
