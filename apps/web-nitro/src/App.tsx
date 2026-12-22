import { ArrowUpRight } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Route, Routes, useParams } from 'react-router-dom'
import { ArticleBookmarkButton } from './components/article-bookmark-button'
import { ArticleSummary } from './components/article-summary'
import { ArticleTranslation } from './components/article-translation'
import { DailyReportView } from './components/daily-report/daily-report-view'
import { EventTimeline } from './components/event-timeline'
import { EventTranslation } from './components/event-translation'
import { HomeDigestView } from './components/home-digest'
import { HoverPrefetchLink } from './components/hover-prefetch-link'
import { ModelDetailView } from './components/leaderboard/model-detail-view'
import { ModelLeaderboard } from './components/leaderboard/model-leaderboard'
import { NewsEventTimeline } from './components/news-event-timeline'
import { QueryProvider } from './components/query-provider'
import { ReactAriaProvider } from './components/react-aria-provider'
import { SectionOverview } from './components/section-overview'
import { ServiceWorker } from './components/service-worker'
import { SiteShell } from './components/site-shell'
import { SkillContent, SkillInstall } from './components/skill-content'
import { SkillLeaderboard } from './components/skill-leaderboard'
import { SourceDetailView } from './components/source-detail'
import { ThemeProvider } from './components/theme-provider'
import { looksLikeEnglish } from './lib/article-language'
import { createArticlePath } from './lib/article-route'
import { toSkillLists } from './lib/skill-search'
import { skillInstallCommand } from './shared/skills'
import { type InitialPageData, useInitialData } from './ssr-data'

function NotFoundView() {
  return (
    <div className="py-16 text-center">
      <h1 className="text-2xl font-bold text-foreground">页面不存在</h1>
      <p className="mt-2 text-sm text-muted-foreground">该内容可能已下线或链接有误。</p>
      <HoverPrefetchLink
        href="/"
        className="mt-6 inline-flex min-h-10 items-center rounded-sm bg-primary px-4 text-sm font-medium text-primary-foreground"
      >
        返回首页
      </HoverPrefetchLink>
    </div>
  )
}

function ArticleView({ payload }: { payload: any }) {
  const article = payload?.article
  const source = payload?.source
  const section = payload?.section
  const sameSource = payload?.sameSource ?? []
  if (!article || !source || !section) return <NotFoundView />
  const bodyHtml = article.contentHtml ?? ''
  const isEnglish = looksLikeEnglish(
    `${article.title}\n${article.summary ?? ''}\n${bodyHtml.slice(0, 1200)}`
  )
  const canonicalPath =
    payload?.canonicalPath || createArticlePath(source.id, article.title, article.id)
  const metaNode = (
    <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
      <span>{source.name}</span>
      {article.author && <span>· {article.author}</span>}
      {article.publishedAt && (
        <time dateTime={article.publishedAt}>
          {new Date(article.publishedAt).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })}
        </time>
      )}
      <a
        href={article.url}
        target="_blank"
        rel="nofollow noopener noreferrer"
        className="inline-flex items-center gap-1 text-primary hover:underline"
      >
        查看原文 <ArrowUpRight className="size-3.5" aria-hidden="true" />
      </a>
      <ArticleBookmarkButton
        id={article.id}
        title={article.title}
        url={article.url}
        source={source.id}
        sourceName={source.name}
        section={section.path}
      />
      <a
        href={`/md${canonicalPath}.md`}
        className="inline-flex min-h-8 items-center rounded-sm border border-border px-2.5 font-mono text-xs text-muted-foreground hover:text-primary"
      >
        Markdown
      </a>
    </div>
  )
  const summaryNode = (
    <ArticleSummary articleId={article.id} cacheKey={`${article.id}:${article.lastSeenAt ?? ''}`} />
  )
  return (
    <article className="mx-auto max-w-3xl space-y-6">
      <nav
        aria-label="面包屑"
        className="flex flex-wrap items-center gap-2 font-mono text-xs text-muted-foreground"
      >
        <HoverPrefetchLink href="/" className="hover:text-primary">
          首页
        </HoverPrefetchLink>
        <span>/</span>
        <HoverPrefetchLink href={section.path} className="hover:text-primary">
          {section.title}
        </HoverPrefetchLink>
        <span>/</span>
        <HoverPrefetchLink href={`${section.path}/${source.id}`} className="hover:text-primary">
          {source.name}
        </HoverPrefetchLink>
      </nav>
      {bodyHtml ? (
        <ArticleTranslation
          articleId={article.id}
          source={source.id}
          title={article.title}
          contentHtml={bodyHtml}
          summary={article.summary ?? null}
          canTranslate={isEnglish}
          sourceLabel={source.name}
          metadata={metaNode}
          summaryControl={summaryNode}
        />
      ) : (
        <header className="space-y-4">
          <h1 className="headline-display text-2xl leading-snug text-foreground sm:text-3xl">
            {article.title}
          </h1>
          {metaNode}
          {summaryNode}
          {article.summary && (
            <p className="rounded-sm border border-border bg-card p-5 text-base leading-8 text-foreground/90">
              {article.summary}
            </p>
          )}
        </header>
      )}
      {sameSource.length > 0 && (
        <section className="border-t border-border pt-6">
          <h2 className="mb-3 text-sm font-semibold text-foreground">同源最新内容</h2>
          <ul className="space-y-2 text-sm">
            {sameSource.map((item: any) => (
              <li key={item.id}>
                <HoverPrefetchLink
                  href={item.path || createArticlePath(item.source, item.title, item.id)}
                  className="text-muted-foreground hover:text-primary"
                >
                  {item.title}
                </HoverPrefetchLink>
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  )
}

function AdminView() {
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header className="border-b border-border pb-4">
        <h1 className="headline-display text-2xl text-foreground">文章管理</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          管理员控制台（登录后可查看采集状态并编辑收录文章）。
        </p>
      </header>
      <ClientAdminPanel />
    </div>
  )
}

function ClientAdminPanel() {
  const [token, setToken] = useState('')
  const [items, setItems] = useState<any[]>([])
  const [status, setStatus] = useState('')

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem('rss_admin_token')
      if (saved) setToken(saved)
    } catch {}
  }, [])

  async function loadArticles(tok: string) {
    setStatus('加载中...')
    try {
      const res = await fetch('/api/admin/articles?page=0', {
        headers: { Authorization: `Bearer ${tok}` }
      })
      if (!res.ok) {
        setStatus(`加载失败（HTTP ${res.status}）`)
        return
      }
      const data = (await res.json()) as { items?: any[] }
      setItems(data.items ?? [])
      setStatus(`已加载 ${data.items?.length ?? 0} 条`)
    } catch {
      setStatus('网络请求失败')
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="password"
          value={token}
          onChange={(e) => setToken(e.target.value)}
          placeholder="Supabase Access Token"
          className="h-9 flex-1 rounded-sm border border-border bg-card px-3 text-sm"
        />
        <button
          type="button"
          onClick={() => {
            try {
              sessionStorage.setItem('rss_admin_token', token)
            } catch {}
            void loadArticles(token)
          }}
          className="h-9 cursor-pointer rounded-sm bg-primary px-4 text-sm font-medium text-primary-foreground"
        >
          加载文章
        </button>
      </div>
      {status && <p className="font-mono text-xs text-muted-foreground">{status}</p>}
      <ul className="divide-y divide-border rounded-sm border border-border bg-card">
        {items.map((a) => (
          <li key={a.id} className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
            <span className="truncate font-medium">{a.title}</span>
            <span className="shrink-0 font-mono text-xs text-muted-foreground">{a.source}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function StaticInfoPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <article className="mx-auto max-w-3xl space-y-5">
      <h1 className="headline-display text-2xl text-foreground sm:text-3xl">{title}</h1>
      <div className="space-y-4 text-sm leading-7 text-foreground/90">{children}</div>
    </article>
  )
}

function OutPage() {
  const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null
  const target = params?.get('url') ?? ''
  const valid = /^https?:\/\//i.test(target)
  return (
    <StaticInfoPage title="即将访问外部站点">
      {valid ? (
        <div className="space-y-4">
          <p>你即将离开今日热点，前往以下外部地址：</p>
          <p className="break-all rounded-sm border border-border bg-card p-3 font-mono text-xs">
            {target}
          </p>
          <a
            href={target}
            rel="nofollow noopener noreferrer"
            className="inline-flex h-10 items-center rounded-sm bg-primary px-4 text-sm font-medium text-primary-foreground"
          >
            继续访问
          </a>
        </div>
      ) : (
        <p>无效的外部链接。</p>
      )}
    </StaticInfoPage>
  )
}

function ReadingListView() {
  return (
    <StaticInfoPage title="稍后阅读">
      <p>你收藏的文章保存在当前浏览器本地 IndexedDB 中，无需登录。</p>
    </StaticInfoPage>
  )
}

function FollowingView() {
  return (
    <StaticInfoPage title="关注源">
      <p>选择感兴趣的频道或信源，生成专属定制 RSS（/feeds/custom.xml?sources=...）。</p>
    </StaticInfoPage>
  )
}

function McpDocView() {
  return (
    <StaticInfoPage title="MCP 服务接入文档">
      <p>
        本站提供免登录 Streamable HTTP MCP 服务，地址为{' '}
        <code className="rounded-sm bg-muted px-1.5 py-0.5 font-mono text-xs">
          https://news.ljhboard.cn/mcp
        </code>
        。
      </p>
      <pre className="overflow-x-auto rounded-sm border border-border bg-card p-4 font-mono text-xs leading-6">{`{
  "mcpServers": {
    "rss-site": {
      "url": "https://news.ljhboard.cn/mcp"
    }
  }
}`}</pre>
    </StaticInfoPage>
  )
}

function RoutedContent({ initial }: { initial: InitialPageData | null }) {
  const { section, source } = useParams()
  const payload = initial?.payload
  if (initial?.status === 404 || initial?.route === 'not-found') return <NotFoundView />

  switch (initial?.route) {
    case 'home':
      return (
        <HomeDigestView
          digest={{
            ranking: payload?.ranking ?? { state: 'unavailable' },
            sections: payload?.sections ?? []
          }}
          dailyReport={payload?.latestDaily ?? null}
          topModels={payload?.topModels ?? []}
        />
      )
    case 'section':
      return (
        <div className="space-y-6">
          <header className="border-b border-border pb-4">
            <h1 className="headline-display text-2xl text-foreground">
              {payload?.section?.title ?? section}
            </h1>
            {payload?.section?.description && (
              <p className="mt-1 text-sm text-muted-foreground">{payload.section.description}</p>
            )}
          </header>
          <SectionOverview
            basePath={payload?.section?.path ?? `/${section}`}
            feeds={payload?.feeds ?? {}}
            sources={payload?.sources ?? []}
          />
        </div>
      )
    case 'source':
      return (
        <div className="space-y-6">
          <header className="border-b border-border pb-4">
            <h1 className="headline-display text-2xl text-foreground">
              {payload?.source?.name ?? source}
            </h1>
            {payload?.source?.description && (
              <p className="mt-1 text-sm text-muted-foreground">{payload.source.description}</p>
            )}
          </header>
          <SourceDetailView
            source={payload?.source}
            feed={payload?.feed ?? { state: 'empty' }}
            basePath={payload?.section?.path ?? `/${section}`}
          />
        </div>
      )
    case 'article':
      return <ArticleView payload={payload} />
    case 'daily':
    case 'daily-detail':
      if (!payload?.report) return <NotFoundView />
      return (
        <DailyReportView
          report={payload.report}
          archive={payload.archive ?? { entries: [] }}
          articleLinks={payload.articleLinks ?? {}}
        />
      )
    case 'ai-events':
    case 'ai-events-archive':
      return (
        <div className="space-y-6">
          <h1 className="headline-display text-2xl text-foreground">AI 时间轴</h1>
          <EventTimeline
            initialPage={payload ?? { items: [], nextCursor: null }}
            archive={initial.route === 'ai-events-archive'}
          />
        </div>
      )
    case 'ai-event-detail':
      if (!payload?.event) return <NotFoundView />
      return (
        <article className="mx-auto max-w-3xl space-y-6">
          <h1 className="headline-display text-2xl text-foreground sm:text-3xl">
            {payload.event.title}
          </h1>
          <EventTranslation
            slug={payload.event.slug}
            title={payload.event.title}
            summary={payload.event.summary}
            canTranslate={looksLikeEnglish(`${payload.event.title} ${payload.event.summary ?? ''}`)}
            dateTime={payload.event.occurred_at}
          />
          <ul className="space-y-2 border-t border-border pt-4 text-sm">
            {(payload.sources ?? []).map((src: any) => (
              <li key={src.id}>
                <a
                  href={src.url}
                  target="_blank"
                  rel="nofollow noopener noreferrer"
                  className="text-primary hover:underline"
                >
                  {src.title}
                </a>
              </li>
            ))}
          </ul>
        </article>
      )
    case 'news-events':
      return (
        <div className="space-y-6">
          <h1 className="headline-display text-2xl text-foreground">事件脉络</h1>
          <ul className="divide-y divide-border rounded-sm border border-border bg-card">
            {(payload?.items ?? []).map((ev: any) => (
              <li key={ev.id} className="px-4 py-3">
                <HoverPrefetchLink
                  href={`/news/events/${ev.id}`}
                  className="font-medium text-foreground hover:text-primary"
                >
                  {ev.title}
                </HoverPrefetchLink>
                <p className="mt-1 font-mono text-xs text-muted-foreground">
                  {ev.nodes} 个进展节点
                </p>
              </li>
            ))}
          </ul>
        </div>
      )
    case 'news-event-detail':
      if (!payload?.entries?.length) return <NotFoundView />
      return (
        <div className="space-y-6">
          <h1 className="headline-display text-2xl text-foreground">{payload.title}</h1>
          <NewsEventTimeline entries={payload.entries} />
        </div>
      )
    case 'skills': {
      const lists = toSkillLists(
        payload?.feeds ?? {
          'skills-all-time': { state: 'empty' },
          'skills-trending': { state: 'empty' }
        }
      )
      return (
        <div className="space-y-6">
          <h1 className="headline-display text-2xl text-foreground">热门 Skills</h1>
          <SkillLeaderboard feeds={lists} />
        </div>
      )
    }
    case 'skill-detail': {
      const skill = payload?.skill
      if (!skill) return <NotFoundView />
      const installCmd = skillInstallCommand(skill)
      return (
        <article className="mx-auto max-w-3xl space-y-6">
          <h1 className="headline-display text-2xl text-foreground">{skill.name}</h1>
          {skill.description && (
            <p className="text-sm leading-7 text-muted-foreground">{skill.description}</p>
          )}
          {installCmd && <SkillInstall command={installCmd} />}
          {skill.contentHtml && (
            <SkillContent html={skill.contentHtml} markdown={skill.skillMarkdown ?? ''} />
          )}
        </article>
      )
    }
    case 'leaderboard':
      return (
        <div className="space-y-6">
          <h1 className="headline-display text-2xl text-foreground">AI 模型评测榜</h1>
          <ModelLeaderboard
            categories={
              payload?.categories ?? {
                overall: [],
                coding: [],
                reasoning: [],
                professional: [],
                knowledge: []
              }
            }
          />
        </div>
      )
    case 'leaderboard-detail':
      if (!payload?.slug) return <NotFoundView />
      return <ModelDetailView detail={payload} />
    case 'github':
      return (
        <div className="space-y-6">
          <h1 className="headline-display text-2xl text-foreground">GitHub 中文开源排行</h1>
          <SourceDetailView
            source={
              {
                id: 'github',
                name: 'GitHub Trending',
                code: 'GH',
                shortName: '开源榜',
                description: '每周热门中文开源项目',
                section: 'technology',
                itemLimit: 20,
                isArticle: false
              } as any
            }
            feed={payload?.feed ?? { state: 'empty' }}
            basePath="/github"
          />
        </div>
      )
    case 'about':
      return (
        <StaticInfoPage title="关于本站">
          <p>
            今日热点（AI 热榜）聚合
            AI、科技、国内新闻、财经、社交与游戏公开信源，所有条目均保留来源名称、发布时间与原文链接。
          </p>
          <p id="contact">
            开源仓库：
            <a
              className="text-primary hover:underline"
              href="https://github.com/ljh12138164/rss-site"
            >
              github.com/ljh12138164/rss-site
            </a>
          </p>
        </StaticInfoPage>
      )
    case 'privacy':
      return (
        <StaticInfoPage title="隐私说明">
          <p>浏览本站无需登录或授权。阅读列表与主题偏好仅存储在你的本地浏览器中。</p>
        </StaticInfoPage>
      )
    case 'mcp':
      return <McpDocView />
    case 'out':
      return <OutPage />
    case 'reading-list':
      return <ReadingListView />
    case 'following':
      return <FollowingView />
    case 'admin':
      return <AdminView />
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
          <ServiceWorker />
          <SiteShell>
            <Routes>
              <Route path="*" element={<RoutedContent initial={initial} />} />
            </Routes>
          </SiteShell>
        </ReactAriaProvider>
      </QueryProvider>
    </ThemeProvider>
  )
}
