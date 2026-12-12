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
  title: 'AI 最新动态与大模型前沿资讯',
  description:
    '汇集 OpenAI、Anthropic、Google DeepMind、Hugging Face 与机器之心等 AI 官方博客、大模型发布与前沿研究动态。',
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
