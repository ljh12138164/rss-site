import { PaginatedArticleFeed } from '../../components/paginated-article-feed'
import { TranslatedText } from '../../components/site-language'
import { SiteShell } from '../../components/site-shell'
import { createPageMetadata } from '../../lib/seo'

export const dynamic = 'force-dynamic'

export const metadata = createPageMetadata({
  title: 'GitHub Trending 中文开源项目周榜',
  description:
    '查看 GitHub Trending 的中文项目周榜，了解热门开源项目的用途、编程语言、Stars 和 Forks，并直接访问 GitHub 仓库。',
  path: '/github'
})

export function GithubRankingHeader({ loading = false }: { loading?: boolean }) {
  const Title = loading ? 'p' : 'h1'
  return (
    <header className="mb-6 flex flex-wrap items-center gap-2.5 border-b border-border pb-4">
      <span
        aria-hidden="true"
        className="size-3 shrink-0 rounded-full"
        style={{ backgroundColor: 'var(--line-tech)' }}
      />
      <Title className="headline-display text-2xl text-foreground sm:text-3xl">
        <TranslatedText id="home.githubTitle" />
      </Title>
      {!loading && (
        <p className="w-full text-sm leading-6 text-muted-foreground">
          <TranslatedText id="home.githubDescription" />
        </p>
      )}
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
