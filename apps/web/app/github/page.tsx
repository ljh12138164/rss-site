import { PaginatedArticleFeed } from '../../components/paginated-article-feed'
import { TranslatedText } from '../../components/site-language'
import { SiteShell } from '../../components/site-shell'
import { createPageMetadata } from '../../lib/seo'

export const dynamic = 'force-dynamic'

export const metadata = createPageMetadata({
  title: 'GitHub 中文开源项目周榜',
  description:
    '每日更新的 GitHub Trending 中文开源项目榜单，查看仓库中文简介、编程语言、Stars 增长与 Forks 趋势。',
  path: '/github'
})

export function GithubRankingHeader() {
  return (
    <header className="mb-6 flex flex-wrap items-center gap-2.5 border-b border-border pb-4">
      <span
        aria-hidden="true"
        className="size-3 shrink-0 rounded-full"
        style={{ backgroundColor: 'var(--line-tech)' }}
      />
      <h1 className="headline-display text-2xl text-foreground sm:text-3xl">
        <TranslatedText id="home.githubTitle" />
      </h1>
    </header>
  )
}

export default function GithubRankingPage() {
  return (
    <SiteShell>
      <GithubRankingHeader />
      <PaginatedArticleFeed section="/technology" source="github" />
    </SiteShell>
  )
}
