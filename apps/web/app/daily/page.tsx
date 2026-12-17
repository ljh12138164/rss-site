import type { Metadata } from 'next'
import { HoverPrefetchLink } from '../../components/hover-prefetch-link'
import { TranslatedText } from '../../components/site-language'
import { SiteShell } from '../../components/site-shell'
import { getDailyArchive, getDailyReport } from '../../lib/daily-reports'
import { createPageMetadata } from '../../lib/seo'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = createPageMetadata({
  title: 'AI 科技早报 · 今日要闻与往期日报',
  description:
    '每日定时汇总 AI 大模型、科技工程与重要新闻精选摘要，支持按日期回溯往期日报并核对原始报道链接。',
  path: '/daily'
})

export default async function DailyPage() {
  const report = await getDailyReport()
  if (!report)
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
  const archive = await getDailyArchive(report.reportDate)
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
              className="text-primary hover:underline"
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
          <p className="text-sm leading-7">{report.content.overview.text}</p>
        </section>
        <nav aria-label="往期日报">
          <h2 className="font-semibold">往期日报</h2>
          <ul className="mt-2 divide-y divide-border">
            {archive.entries
              .filter((issue) => issue.report_date !== report.reportDate)
              .map((issue) => (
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
              className="text-primary hover:underline"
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
