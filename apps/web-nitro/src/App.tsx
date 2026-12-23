import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Boxes,
  ChevronLeft,
  ChevronRight,
  Cpu,
  GitBranch
} from 'lucide-react'
import Link from 'next/link'
import { Route, Routes } from 'react-router-dom'
import { ArticleHydration } from './components/article-hydration'
import { ArticleReader } from './components/article-reader'
import { ArticleSummary } from './components/article-summary'
import { DailyReportView } from './components/daily-report/daily-report-view'
import { EventSources } from './components/event-sources'
import { EventTimeline } from './components/event-timeline'
import { EventTranslation } from './components/event-translation'
import { GoogleScripts } from './components/google-scripts'
import { HomeArticleList } from './components/home-article-list'
import { HomeDigestView } from './components/home-digest'
import { HotList } from './components/hot-list'
import { HoverPrefetchLink } from './components/hover-prefetch-link'
import { ModelDetailView } from './components/leaderboard/model-detail-view'
import { ModelLeaderboard } from './components/leaderboard/model-leaderboard'
import { NewsEventTimeline } from './components/news-event-timeline'
import { QueryProvider } from './components/query-provider'
import { ReactAriaProvider } from './components/react-aria-provider'
import { SectionLayout } from './components/section-layout'
import { ServiceWorker } from './components/service-worker'
import { FormattedDate, TranslatedRegion, TranslatedText } from './components/site-language'
import { SiteShell } from './components/site-shell'
import { SkillContent, SkillInstall } from './components/skill-content'
import { SkillLeaderboard } from './components/skill-leaderboard'
import { ThemeProvider } from './components/theme-provider'
import { TopProgressBar } from './components/top-progress-bar'
import { articleArchiveHref } from './lib/article-archive'
import { looksLikeEnglish } from './lib/article-language'
import { articleSummaryText } from './lib/article-summary-text'
import { parseSkillMetadata } from './lib/skill-metadata'
import { toSkillLists } from './lib/skill-search'
import {
  aiSources,
  financeSources,
  gameSources,
  newsSources,
  socialSources,
  technologyArticleSources
} from './lib/technology-sources'
import { AboutPage } from './pages/about-page'
import { AdminPage } from './pages/admin-page'
import { FollowingPage } from './pages/following-page'
import { McpPage } from './pages/mcp-page'
import { OutPage } from './pages/out-page'
import { PrivacyPage } from './pages/privacy-page'
import { ReadingListPage } from './pages/reading-list-page'
import { skillInstallCommand, skillPath } from './shared/skills'
import { type InitialPageData, useInitialData } from './ssr-data'

const SECTION_SOURCES = {
  ai: aiSources,
  technology: technologyArticleSources,
  news: newsSources,
  social: socialSources,
  finance: financeSources,
  games: gameSources
} as const

type SectionKey = keyof typeof SECTION_SOURCES

const skillDateOptions = {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Shanghai'
} satisfies Intl.DateTimeFormatOptions

function NotFoundView() {
  return (
    <SiteShell>
      <div className="mx-auto max-w-xl rounded-sm border border-border bg-card p-8 text-center">
        <h1 className="headline-display text-2xl text-foreground">页面不存在</h1>
        <p className="mt-3 text-sm text-muted-foreground">你访问的内容可能已移除或链接有误。</p>
        <HoverPrefetchLink
          href="/"
          className="mt-6 inline-flex min-h-10 items-center rounded-sm bg-primary px-4 text-sm font-medium text-primary-foreground"
        >
          返回首页
        </HoverPrefetchLink>
      </div>
    </SiteShell>
  )
}

function LeaderboardBanner() {
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-sm border border-border bg-card px-4 py-3">
      <div className="flex items-center gap-2.5 text-sm font-medium text-foreground">
        <Cpu className="size-4 text-primary" aria-hidden="true" />
        <span>
          <TranslatedText id="sourcePage.aiLeaderboardBanner" />
        </span>
      </div>
      <HoverPrefetchLink
        href="/leaderboard"
        className="inline-flex items-center gap-1 font-mono text-xs font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-ring"
      >
        <TranslatedText id="sourcePage.viewRankings" />
        <ArrowRight className="size-3.5" aria-hidden="true" />
      </HoverPrefetchLink>
    </div>
  )
}

function DailyIndexView({ payload }: { payload: any }) {
  const report = payload?.report
  if (!report) {
    return (
      <SiteShell>
        <div className="mx-auto max-w-xl rounded-sm border border-border bg-card p-8 text-center">
          <h1 className="headline-display text-2xl">
            <TranslatedText id="daily.emptyTitle" />
          </h1>
          <HoverPrefetchLink
            href="/"
            className="mt-5 inline-flex min-h-10 items-center font-mono text-xs text-primary hover:underline"
          >
            <TranslatedText id="daily.backToAll" />
          </HoverPrefetchLink>
        </div>
      </SiteShell>
    )
  }
  const archive = payload?.archive ?? { entries: [] }
  return (
    <SiteShell>
      <section className="mx-auto max-w-3xl space-y-6">
        <header>
          <h1 className="headline-display text-3xl">
            <TranslatedText id="daily.archiveTitle" />
          </h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            <TranslatedText id="daily.archiveDescription" />{' '}
            <a
              className="text-primary underline underline-offset-2"
              href="/feeds/daily.xml"
              type="application/rss+xml"
            >
              <TranslatedText id="daily.archiveRss" />
            </a>
          </p>
        </header>
        <section className="space-y-2 rounded-sm border border-border bg-card p-5">
          <h2 className="text-lg font-semibold">
            <HoverPrefetchLink
              className="text-primary hover:underline"
              href={`/daily/${report.reportDate}`}
            >
              {report.reportDate} · {report.title}
            </HoverPrefetchLink>
          </h2>
          <p className="text-sm leading-7">{report.content?.overview?.text}</p>
        </section>
        <nav aria-label="往期日报">
          <h2 className="font-semibold">往期日报</h2>
          <ul className="mt-2 divide-y divide-border">
            {(archive.entries ?? [])
              .filter((issue: any) => issue.report_date !== report.reportDate)
              .map((issue: any) => (
                <li key={issue.report_date}>
                  <HoverPrefetchLink
                    className="block py-3 hover:underline"
                    href={`/daily/${issue.report_date}`}
                  >
                    <time dateTime={issue.report_date}>{issue.report_date}</time> · {issue.title}
                  </HoverPrefetchLink>
                </li>
              ))}
          </ul>
          {archive.previousMonth && (
            <HoverPrefetchLink
              className="inline-flex min-h-8 items-center text-primary underline underline-offset-2"
              href={`/daily/${archive.previousMonth.report_date}`}
            >
              查看上个月日报
            </HoverPrefetchLink>
          )}
        </nav>
        <nav aria-label="继续阅读" className="flex flex-wrap gap-4 text-sm text-primary">
          <HoverPrefetchLink href="/ai">AI 官方动态</HoverPrefetchLink>
          <HoverPrefetchLink href="/leaderboard">模型评测榜</HoverPrefetchLink>
          <HoverPrefetchLink href="/news/events">新闻事件时间线</HoverPrefetchLink>
        </nav>
      </section>
    </SiteShell>
  )
}

function SkillDetailView({ payload }: { payload: any }) {
  const detail = payload?.skill
  if (!detail) return <NotFoundView />
  const id: string = detail.skillId
  const related: { skillId: string; name: string }[] = payload?.related ?? []
  const feeds = payload?.feeds ?? {}
  const allTime = feeds['skills-all-time'] ?? { state: 'empty' }
  const trending = feeds['skills-trending'] ?? { state: 'empty' }
  const popularItem =
    allTime.state === 'ready' ? allTime.items.find((item: any) => item.sourceKey === id) : null
  const trendItem =
    trending.state === 'ready' ? trending.items.find((item: any) => item.sourceKey === id) : null
  const installs = trendItem ? parseSkillMetadata(trendItem.summary).installs : null
  const command = skillInstallCommand(detail)
  const headings: { id: string; text: string }[] = []
  const rawHtml: string = detail.contentHtml ?? ''
  const html = rawHtml.replace(
    /<h([2-6])>([\s\S]*?)<\/h\1>/g,
    (_match, level: string, text: string) => {
      const headingId = `skill-heading-${headings.length + 1}`
      headings.push({ id: headingId, text: articleSummaryText(text) })
      return `<h${level} id="${headingId}">${text}</h${level}>`
    }
  )
  const number = new Intl.NumberFormat('zh-CN')
  const summaryKey: string | undefined = payload?.summaryKey

  return (
    <SiteShell>
      <TranslatedRegion
        as="nav"
        labelId="common.breadcrumb"
        className="mb-8 flex flex-wrap gap-2 font-mono text-xs text-muted-foreground"
      >
        <HoverPrefetchLink className="transition-colors hover:text-primary" href="/">
          <TranslatedText id="common.allStories" />
        </HoverPrefetchLink>
        <span aria-hidden="true">/</span>
        <HoverPrefetchLink className="transition-colors hover:text-primary" href="/skills">
          Skills
        </HoverPrefetchLink>
        <span aria-hidden="true">/</span>
        <span aria-current="page" className="text-foreground">
          {detail.name}
        </span>
      </TranslatedRegion>
      <header>
        <p className="mb-3 font-mono text-sm text-muted-foreground">{detail.source}</p>
        <h1 className="headline-display text-balance break-words text-3xl sm:text-4xl">
          {detail.name}
        </h1>
        {detail.description && (
          <p className="mt-4 max-w-3xl text-pretty text-base leading-7 text-muted-foreground">
            {detail.description}
          </p>
        )}
        <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-sm tabular-nums">
          {detail.totalInstalls !== null && detail.totalInstalls !== undefined && (
            <span>
              <TranslatedText id="skills.totalInstalls" />{' '}
              <strong>{number.format(detail.totalInstalls)}</strong>
            </span>
          )}
          {popularItem && (
            <span>
              <TranslatedText id="skills.popularRank" /> <strong>#{popularItem.position}</strong>
            </span>
          )}
          {installs !== null && (
            <span>
              <TranslatedText id="skills.recentInstalls" />{' '}
              <strong>{number.format(installs)}</strong>
            </span>
          )}
          {trendItem && (
            <span>
              <TranslatedText id="skills.trendingRank" /> <strong>#{trendItem.position}</strong>
            </span>
          )}
          {!popularItem &&
            !trendItem &&
            allTime.state === 'ready' &&
            trending.state === 'ready' && (
              <span className="text-muted-foreground">
                <TranslatedText id="skills.unranked" />
              </span>
            )}
        </div>
      </header>
      {command && <SkillInstall command={command} />}
      {detail.skillMarkdown && summaryKey && (
        <ArticleSummary kind="skill" articleId={id} key={summaryKey} cacheKey={summaryKey} />
      )}
      <div className="mt-8 grid min-w-0 gap-10 lg:grid-cols-[minmax(0,1fr)_15rem]">
        <aside className="order-first space-y-4 self-start rounded-sm border border-border bg-card p-4 text-sm lg:order-last">
          <h2 className="border-b border-border/70 pb-2.5 font-semibold text-foreground">
            <TranslatedText id="skills.sourceInfo" />
          </h2>
          <p className="text-muted-foreground">
            {detail.sourceType === 'github' ? (
              'GitHub'
            ) : (
              <TranslatedText id="skills.websiteProvider" />
            )}
          </p>
          <div className="flex flex-wrap gap-3 lg:flex-col">
            {detail.installUrl && (
              <a
                href={detail.installUrl}
                target="_blank"
                rel="noopener noreferrer"
                data-outbound
                className="inline-flex items-center gap-1 text-primary hover:underline"
              >
                <span>
                  {detail.sourceType === 'github' ? (
                    <TranslatedText id="skills.sourceRepo" />
                  ) : (
                    <TranslatedText id="skills.sourceWebsite" />
                  )}
                </span>
                <ArrowUpRight className="size-3.5 shrink-0" aria-hidden="true" />
              </a>
            )}
            <a
              href={detail.upstreamUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-outbound
              className="inline-flex items-center gap-1 text-primary hover:underline"
            >
              <span>skills.sh</span>
              <ArrowUpRight className="size-3.5 shrink-0" aria-hidden="true" />
            </a>
          </div>
          <p className="font-mono text-xs leading-6 text-muted-foreground tabular-nums">
            <TranslatedText id="skills.fetchedAt" />
            <br />
            <FormattedDate
              date={detail.contentSyncedAt ?? detail.lastSeenAt}
              options={skillDateOptions}
            />
          </p>
          <p className="font-mono text-xs leading-6 text-muted-foreground tabular-nums">
            <TranslatedText id="skills.firstListed" />
            <br />
            <FormattedDate date={detail.firstSeenAt} options={skillDateOptions} />
          </p>
          {headings.length > 1 && (
            <div className="border-t border-border/70 pt-3">
              <h3 className="mb-2 text-xs font-semibold text-foreground">
                <TranslatedText id="common.toc" />
              </h3>
              <TranslatedRegion as="nav" labelId="skills.skillToc">
                <ul className="space-y-1.5">
                  {headings.map((heading) => (
                    <li key={heading.id}>
                      <a
                        href={`#${heading.id}`}
                        className="block py-1 text-xs text-muted-foreground hover:text-primary"
                      >
                        {heading.text}
                      </a>
                    </li>
                  ))}
                </ul>
              </TranslatedRegion>
            </div>
          )}
        </aside>
        <section className="min-w-0" aria-label="SKILL.md">
          {html && detail.skillMarkdown ? (
            <SkillContent html={html} markdown={detail.skillMarkdown} />
          ) : (
            <div className="rounded-sm border border-border bg-card px-5 py-8">
              <p>
                <TranslatedText id="skills.skillMdUnavailable" />
              </p>
              <a
                className="mt-4 inline-flex items-center gap-1 text-sm text-primary hover:underline"
                href={detail.upstreamUrl}
                target="_blank"
                rel="noopener noreferrer"
                data-outbound
              >
                <span>
                  <TranslatedText id="skills.viewSource" />
                </span>
                <ArrowUpRight className="size-3.5 shrink-0" aria-hidden="true" />
              </a>
            </div>
          )}
        </section>
      </div>
      {related.length > 0 && (
        <section className="mt-12 border-t border-border pt-6">
          <h2 className="font-medium">
            <TranslatedText id="skills.sameRepoSkills" />
          </h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {related.map((item) => (
              <li key={item.skillId}>
                <HoverPrefetchLink
                  className="inline-block min-h-11 py-2 text-primary hover:underline"
                  href={skillPath(item.skillId) ?? '/skills'}
                >
                  {item.name}
                </HoverPrefetchLink>
              </li>
            ))}
          </ul>
        </section>
      )}
    </SiteShell>
  )
}

function RoutedContent({ initial }: { initial: InitialPageData | null }) {
  const payload = initial?.payload
  if (initial?.status === 404 || initial?.route === 'not-found') return <NotFoundView />

  switch (initial?.route) {
    case 'home':
      return (
        <SiteShell>
          <HomeDigestView
            digest={{
              ranking: payload?.ranking ?? { state: 'unavailable' },
              sections: payload?.sections ?? []
            }}
            dailyReport={payload?.latestDaily ?? null}
            topModels={payload?.topModels ?? []}
          />
        </SiteShell>
      )
    case 'section': {
      const sectionId = (payload?.section?.id ?? '') as SectionKey
      const basePath = (payload?.section?.path ?? `/${sectionId}`) as
        | '/ai'
        | '/technology'
        | '/news'
        | '/social'
        | '/finance'
        | '/games'
      const sources = SECTION_SOURCES[sectionId] ?? []
      const initialPage = payload?.articles ?? { items: [], nextCursor: null }
      return (
        <SectionLayout basePath={basePath} sectionId={sectionId} sources={sources}>
          {sectionId === 'ai' && <LeaderboardBanner />}
          <ArticleHydration initialPage={initialPage} section={basePath}>
            <HomeArticleList key={`${basePath}:all`} section={basePath} initialPage={initialPage} />
          </ArticleHydration>
        </SectionLayout>
      )
    }
    case 'source': {
      const sectionId = (payload?.section?.id ?? '') as SectionKey
      const basePath = (payload?.section?.path ?? `/${sectionId}`) as
        | '/ai'
        | '/technology'
        | '/news'
        | '/social'
        | '/finance'
        | '/games'
      const sourceId: string | undefined = payload?.source?.id
      const sources = SECTION_SOURCES[sectionId] ?? []
      const initialPage = payload?.articles ?? { items: [], nextCursor: null }
      return (
        <SectionLayout basePath={basePath} sectionId={sectionId} sources={sources}>
          <ArticleHydration initialPage={initialPage} section={basePath} source={sourceId}>
            <HomeArticleList
              key={`${basePath}:${sourceId ?? 'all'}`}
              section={basePath}
              source={sourceId}
              initialPage={initialPage}
            />
          </ArticleHydration>
        </SectionLayout>
      )
    }
    case 'archive': {
      const secMeta = payload?.section
      const srcMeta = payload?.source
      const page = payload?.page ?? { items: [], nextCursor: null }
      if (!secMeta || !page.items?.length) return <NotFoundView />
      const basePath = `${secMeta.path}${srcMeta?.id ? `/${srcMeta.id}` : ''}`
      const filter = { section: secMeta.path, source: srcMeta?.id }
      const nextPageHref = page.nextCursor ? articleArchiveHref(filter, page.nextCursor) : undefined
      const labelNode = srcMeta?.name ? (
        srcMeta.name
      ) : (
        <TranslatedText id={`sections.${secMeta.id}.title` as any} />
      )
      return (
        <SiteShell>
          <header className="mb-8">
            <Link
              href={basePath}
              className="inline-flex min-h-11 items-center text-sm text-primary hover:underline focus-visible:outline-2 focus-visible:outline-primary"
            >
              <TranslatedText id="common.back" /> {labelNode}
            </Link>
            <h1 className="headline-display mt-3 text-balance text-4xl">
              {labelNode} <TranslatedText id="errors.archiveSuffix" />
            </h1>
          </header>
          <HotList
            returnTo={secMeta.path}
            source={srcMeta?.id}
            items={page.items.map((item: any) => ({
              ...item,
              publishedAt: item.publishedAt ? new Date(item.publishedAt) : null
            }))}
          />
          {nextPageHref && (
            <TranslatedRegion as="nav" labelId="errors.archivePagination" className="mt-6">
              <Link
                href={nextPageHref}
                prefetch={false}
                rel="nofollow"
                className="inline-flex min-h-11 items-center text-primary hover:underline focus-visible:outline-2 focus-visible:outline-primary"
              >
                <TranslatedText id="errors.nextPage" />
              </Link>
            </TranslatedRegion>
          )}
        </SiteShell>
      )
    }
    case 'article': {
      if (!payload?.article || !payload?.source) return <NotFoundView />
      return (
        <ArticleReader
          article={{ ...payload.article, source: payload.source.id }}
          source={payload.source}
          related={payload.sameSource ?? []}
          summaryKey={payload.summaryKey}
        />
      )
    }
    case 'daily':
      return <DailyIndexView payload={payload} />
    case 'daily-detail':
      if (!payload?.report) return <NotFoundView />
      return (
        <SiteShell>
          <DailyReportView
            report={payload.report}
            archive={payload.archive ?? { entries: [] }}
            articleLinks={payload.articleLinks ?? {}}
          />
        </SiteShell>
      )
    case 'ai-events':
      return (
        <SiteShell>
          <header className="mb-6 flex items-center gap-2.5 border-b border-border pb-4">
            <span
              aria-hidden="true"
              className="size-3 shrink-0 rounded-full"
              style={{ backgroundColor: 'var(--line-ai)' }}
            />
            <h1 className="headline-display text-2xl text-foreground sm:text-3xl">
              <TranslatedText id="events.title" />
            </h1>
          </header>
          <p className="mb-5 text-sm leading-6 text-muted-foreground">
            <TranslatedText id="events.intro" />
          </p>
          <EventTimeline initialPage={payload ?? { items: [], nextCursor: null }} />
        </SiteShell>
      )
    case 'ai-events-archive':
      return (
        <SiteShell>
          <header className="mb-8">
            <Link
              href="/ai/events"
              className="inline-flex min-h-11 items-center text-sm text-primary hover:underline focus-visible:outline-2 focus-visible:outline-primary"
            >
              <TranslatedText id="events.backToTimeline" />
            </Link>
            <h1 className="headline-display mt-3 text-balance text-4xl">
              <TranslatedText id="events.archiveTitle" />
            </h1>
          </header>
          <EventTimeline initialPage={payload ?? { items: [], nextCursor: null }} archive />
        </SiteShell>
      )
    case 'ai-event-detail': {
      const event = payload?.event
      if (!event) return <NotFoundView />
      const sources: any[] = payload?.sources ?? []
      const related: any[] = payload?.related ?? []
      const language = looksLikeEnglish(`${event.title}\n${event.summary ?? ''}`) ? 'en' : 'zh-CN'
      return (
        <SiteShell>
          <HoverPrefetchLink
            className="inline-flex min-h-11 items-center text-sm text-primary"
            href="/ai/events"
          >
            <TranslatedText id="events.backToTimeline" />
          </HoverPrefetchLink>
          <article className="mt-6 max-w-3xl">
            <EventSources sources={sources.map((link) => link.source)} />
            <EventTranslation
              slug={event.slug}
              title={event.title}
              summary={event.summary}
              canTranslate={language === 'en'}
              dateTime={event.occurred_at}
            />
            <section className="mt-10 border-t border-border pt-7">
              <h2 className="text-lg font-semibold">
                <TranslatedText id="events.relatedSources" />
              </h2>
              {sources.length ? (
                <ol className="mt-3 divide-y divide-border">
                  {sources.map((article) => (
                    <li key={article.id} className="py-4">
                      <p className="mb-2 text-xs text-muted-foreground">
                        {aiSources.find((src) => src.id === article.source)?.name ?? article.source}
                      </p>
                      <a
                        className="break-words text-primary hover:underline"
                        href={article.url}
                        target="_blank"
                        rel="noreferrer noopener external"
                        data-outbound
                      >
                        {article.title}
                      </a>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="mt-3 text-sm text-muted-foreground">
                  <TranslatedText id="events.noRelatedSources" />
                </p>
              )}
            </section>
            {related.length > 0 && (
              <section className="mt-10 border-t border-border pt-7">
                <h2 className="text-lg font-semibold">
                  <TranslatedText id="events.relatedEvents" />
                </h2>
                <ul className="mt-3 space-y-3">
                  {related.map((item) => (
                    <li key={item.id}>
                      <HoverPrefetchLink
                        className="text-primary hover:underline"
                        href={`/ai/events/${item.slug}`}
                      >
                        {item.title}
                      </HoverPrefetchLink>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </article>
        </SiteShell>
      )
    }
    case 'news-events': {
      const items: any[] = payload?.items ?? []
      const page: number = payload?.page ?? 1
      const hasNext = Boolean(payload?.hasNext)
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
    case 'news-event-detail': {
      const rows: any[] = payload?.entries ?? []
      if (!rows.length) return <NotFoundView />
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
    case 'skills': {
      const lists = toSkillLists(
        payload?.feeds ?? {
          'skills-all-time': { state: 'empty' },
          'skills-trending': { state: 'empty' }
        }
      )
      return (
        <SiteShell>
          <header className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
            <div className="flex items-center gap-2.5">
              <Boxes className="size-5 shrink-0 text-primary" aria-hidden="true" />
              <h1 className="headline-display text-2xl text-foreground sm:text-3xl">
                <TranslatedText id="skills.pageTitle" />
              </h1>
            </div>
            <span className="font-mono text-xs text-muted-foreground">
              <TranslatedText id="skills.updatedEvery6h" />
            </span>
          </header>
          <SkillLeaderboard feeds={lists} />
        </SiteShell>
      )
    }
    case 'skill-detail':
      return <SkillDetailView payload={payload} />
    case 'leaderboard': {
      const categories = payload?.categories ?? {
        overall: [],
        coding: [],
        reasoning: [],
        professional: [],
        knowledge: []
      }
      const faqItems: { question: string; answer: string }[] = payload?.faqItems ?? []
      const updatedDate: string | undefined = payload?.updatedDate
      return (
        <SiteShell>
          <header className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
            <div className="flex items-center gap-2.5">
              <Cpu className="size-5 shrink-0 text-primary" aria-hidden="true" />
              <h1 className="headline-display text-2xl text-foreground sm:text-3xl">
                <TranslatedText id="leaderboard.pageTitle" />
              </h1>
            </div>
            <span className="font-mono text-xs tabular-nums text-muted-foreground">
              <TranslatedText id="leaderboard.updatedEvery4h" />
              {updatedDate ? (
                <>
                  {' · '}
                  <TranslatedText id="leaderboard.updatedAtLabel" /> {updatedDate}
                </>
              ) : null}
            </span>
          </header>
          <ModelLeaderboard categories={categories} />
          {faqItems.length > 0 && (
            <section
              aria-labelledby="leaderboard-faq-heading"
              className="mt-10 border-t border-border pt-6"
            >
              <h2 id="leaderboard-faq-heading" className="text-base font-semibold text-foreground">
                <TranslatedText id="leaderboard.faqHeading" />
              </h2>
              <dl className="mt-4 grid gap-3 sm:grid-cols-2">
                {faqItems.map((item) => (
                  <div key={item.question} className="rounded-sm border border-border bg-card p-4">
                    <dt className="text-sm font-semibold leading-6 text-foreground">
                      {item.question}
                    </dt>
                    <dd className="mt-1.5 text-xs leading-6 text-muted-foreground sm:text-sm">
                      {item.answer}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
        </SiteShell>
      )
    }
    case 'leaderboard-detail':
      if (!payload?.slug) return <NotFoundView />
      return (
        <SiteShell>
          <ModelDetailView detail={payload} />
        </SiteShell>
      )
    case 'github': {
      const initialPage = payload?.articles ?? { items: [], nextCursor: null }
      return (
        <SiteShell>
          <header className="mb-6 flex flex-wrap items-center gap-2.5 border-b border-border pb-4">
            <span
              aria-hidden="true"
              className="size-3 shrink-0 rounded-full"
              style={{ backgroundColor: 'var(--line-tech)' }}
            />
            <h1 className="headline-display text-2xl text-foreground sm:text-3xl">
              <TranslatedText id="home.githubTitle" />
            </h1>
            <p className="w-full text-sm leading-6 text-muted-foreground">
              <TranslatedText id="home.githubDescription" />
            </p>
          </header>
          <ArticleHydration initialPage={initialPage} section="/technology" source="github">
            <HomeArticleList
              key="/technology:github"
              section="/technology"
              source="github"
              initialPage={initialPage}
            />
          </ArticleHydration>
        </SiteShell>
      )
    }
    case 'about':
      return <AboutPage />
    case 'privacy':
      return <PrivacyPage />
    case 'mcp':
      return <McpPage />
    case 'out':
      return <OutPage rawUrl={payload?.url} from={payload?.from} />
    case 'reading-list':
      return <ReadingListPage />
    case 'following':
      return <FollowingPage />
    case 'admin':
      return <AdminPage />
    default:
      return <NotFoundView />
  }
}

export function AppShell() {
  const initial = useInitialData()
  return (
    <ThemeProvider attribute="class" defaultTheme="dark" disableTransitionOnChange enableSystem>
      <QueryProvider>
        <ReactAriaProvider>
          <GoogleScripts pathname={initial?.pathname} />
          <ServiceWorker />
          <TopProgressBar />
          <Routes>
            <Route path="*" element={<RoutedContent initial={initial} />} />
          </Routes>
        </ReactAriaProvider>
      </QueryProvider>
    </ThemeProvider>
  )
}
