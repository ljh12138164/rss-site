import { ArrowRight, Cpu } from 'lucide-react'
import { HoverPrefetchLink } from '../../components/hover-prefetch-link'
import { PaginatedArticleFeed } from '../../components/paginated-article-feed'
import { SectionOverview } from '../../components/section-overview'
import { TranslatedText } from '../../components/site-language'
import type { AiFeeds } from '../../lib/hot-feed'
import { createPageMetadata } from '../../lib/seo'
import { aiSources } from '../../lib/technology-sources'

export const dynamic = 'force-dynamic'

export const metadata = createPageMetadata({
  title: 'AI 新闻与大模型最新发布',
  description:
    '追踪大模型发布、产品更新和研究进展，汇集 OpenAI、ChatGPT、Claude、DeepSeek、Gemini 与通义千问等来源，可按平台查看原文或订阅 RSS。',
  path: '/ai'
})

export function AiView({ feeds }: { feeds: AiFeeds }) {
  return <SectionOverview basePath="/ai" feeds={feeds} sources={aiSources} />
}

export function LeaderboardBanner() {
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

export default async function AiPage() {
  return (
    <>
      <LeaderboardBanner />
      <PaginatedArticleFeed section="/ai" />
    </>
  )
}
