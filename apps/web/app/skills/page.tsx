import { Boxes } from 'lucide-react'
import { TranslatedText } from '../../components/site-language'
import { SiteShell } from '../../components/site-shell'
import { SkillLeaderboard } from '../../components/skill-leaderboard'
import { getSkillFeeds } from '../../lib/hot-feed'
import { createPageMetadata } from '../../lib/seo'
import { toSkillLists } from '../../lib/skill-search'

export const dynamic = 'force-dynamic'

export const metadata = createPageMetadata({
  title: '热门 AI Agent Skills 精选排行',
  description:
    '聚合 skills.sh 当前最热门与增长最快的 AI Agent Skills，查看技能文档、安装命令与 GitHub 原始仓库。',
  path: '/skills'
})

export function SkillsHeader() {
  return (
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
  )
}

export default async function SkillsPage() {
  const feeds = await getSkillFeeds()
  return (
    <SiteShell>
      <SkillsHeader />
      <SkillLeaderboard feeds={toSkillLists(feeds)} />
    </SiteShell>
  )
}
