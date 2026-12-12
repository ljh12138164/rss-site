import {
  aiSources,
  financeSources,
  gameSources,
  newsSources,
  socialSources,
  technologyArticleSources
} from '@rss-site/signals'
import { sql } from 'drizzle-orm'
import { unstable_cache } from 'next/cache'
import { isReportDate } from '../../../shared/daily-report'
import { skillPath } from '../../../shared/skills'
import { canIndexArticleSource, createArticlePath } from './article-route'
import { getBusinessDatabase, readBusinessRows } from './business-db'
import { siteUrl } from './site-url'

// UUID ranges stay fixed when articles are inserted, edited or removed.
const ARTICLE_SHARDS = 64
export const SITEMAP_CACHE_CONTROL =
  'public, max-age=0, s-maxage=7200, stale-while-revalidate=86400'
const readerSources = [...aiSources, ...gameSources, ...socialSources, ...technologyArticleSources]
  .filter((source) => source.isArticle)
  .map((source) => source.id)
  .filter(canIndexArticleSource)

export type SitemapEntry = {
  url: string
  lastModified?: string
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

const articleSources = sql.join(
  readerSources.map((id) => sql`${id}`),
  sql`, `
)

async function activeArticleShards(): Promise<number[]> {
  const rows = await readBusinessRows<{ shard: number }>(sql`
    select n + 1 as shard
    from generate_series(0, ${ARTICLE_SHARDS - 1}::int) as ranges(n)
    where exists (
      select 1 from signal_articles where is_indexable=true and source in (${articleSources})
        and id >= (lpad(to_hex(n * 4), 2, '0') || repeat('0', 30))::uuid
        and id <= (lpad(to_hex(n * 4 + 3), 2, '0') || repeat('f', 30))::uuid
    )
    order by shard`)
  return rows.map(({ shard }) => shard)
}

export function getBaseEntries(): SitemapEntry[] {
  const entries: SitemapEntry[] = [
    { url: siteUrl('/') },
    { url: siteUrl('/daily') },
    { url: siteUrl('/about') },
    { url: siteUrl('/privacy') },
    { url: siteUrl('/ai/events') },
    { url: siteUrl('/leaderboard') },
    { url: siteUrl('/github') },
    { url: siteUrl('/skills') },
    { url: siteUrl('/mcp') }
  ]

  const sections = [
    ['ai', aiSources],
    ['technology', technologyArticleSources],
    ['social', socialSources],
    ['games', gameSources],
    ['news', newsSources],
    ['finance', financeSources]
  ] as const

  for (const [section, sources] of sections) {
    entries.push({ url: siteUrl(`/${section}`) })
    for (const source of sources) {
      entries.push({ url: siteUrl(`/${section}/${source.id}`) })
    }
  }

  return entries
}

export async function getAiEventEntries(): Promise<SitemapEntry[]> {
  const entries: SitemapEntry[] = []
  let afterEventId: string | null = null

  for (;;) {
    const data: { id: string; slug: string; updated_at: string }[] = await readBusinessRows(sql`
      select id,slug,updated_at from ai_events where status='published'
      ${afterEventId ? sql`and id>${afterEventId}::uuid` : sql``} order by id limit 1000`)
    if (!data || data.length === 0) break

    for (const event of data) {
      entries.push({
        url: siteUrl(`/ai/events/${event.slug}`),
        lastModified: event.updated_at
      })
    }

    if (data.length < 1000) break
    afterEventId = data[data.length - 1].id
  }

  return entries
}

function shardLowerBound(shard: number): string {
  return `${((shard - 1) * 4).toString(16).padStart(2, '0')}000000-0000-0000-0000-000000000000`
}

async function getArticleEntries(shard: number): Promise<SitemapEntry[]> {
  const lower = shardLowerBound(shard)
  const upper = shard === ARTICLE_SHARDS ? sql`` : sql`and id<${shardLowerBound(shard + 1)}::uuid`
  const rows = await readBusinessRows<{
    id: string
    source: string
    title: string
    published_at: string | null
    last_seen_at: string
    content_updated_at: string | null
  }>(sql`select id,source,title,published_at,last_seen_at,content_updated_at
    from signal_articles where is_indexable=true and source in (${articleSources})
    and id>=${lower}::uuid ${upper} order by id`)
  return rows.map((article) => ({
    url: siteUrl(createArticlePath(article.source, article.title, article.id)),
    lastModified: article.content_updated_at ?? article.published_at ?? article.last_seen_at
  }))
}

async function getNewsEventEntries(): Promise<SitemapEntry[]> {
  const sql = getBusinessDatabase().client
  const events = await sql<{ id: string; latest: string }[]>`
    select n.event_id as id, max(n.reported_at) as latest
    from private.news_event_nodes n join private.news_event_evidence e on e.node_id=n.id
    join private.news_event_inputs i on i.id=e.input_id and i.version=e.version and i.status<>'withdrawn'
    group by n.event_id having count(distinct n.id)>=2 order by n.event_id`
  if (!events.length) return []
  return [
    { url: siteUrl('/news/events') },
    ...events.map(({ id, latest }) => ({
      url: siteUrl(`/news/events/${id}`),
      lastModified: latest
    }))
  ]
}

export async function getSkillEntries(): Promise<SitemapEntry[]> {
  const entries: SitemapEntry[] = []
  let afterId: string | null = null
  for (;;) {
    const data: { skill_id: string; content_synced_at: string | null }[] =
      await readBusinessRows(sql`
      select skill_id,content_synced_at from skill_details where skill_markdown is not null
      ${afterId ? sql`and skill_id>${afterId}` : sql``} order by skill_id limit 1000`)
    if (!data?.length) break
    for (const skill of data) {
      const path = skillPath(skill.skill_id)
      if (path)
        entries.push({ url: siteUrl(path), lastModified: skill.content_synced_at ?? undefined })
    }
    if (data.length < 1000) break
    afterId = data[data.length - 1].skill_id
  }
  return entries
}

export async function getDailyReportEntries(): Promise<SitemapEntry[]> {
  const entries: SitemapEntry[] = []
  let after: string | undefined
  for (;;) {
    const data = await readBusinessRows<{ report_date: string; published_at: string }>(sql`
      select report_date,published_at from daily_reports
      ${after ? sql`where report_date>${after}::date` : sql``} order by report_date limit 1000`)
    if (!data?.length) break
    for (const report of data) {
      if (!isReportDate(report.report_date)) throw new Error('Invalid sitemap report date')
      entries.push({
        url: siteUrl(`/daily/${report.report_date}`),
        lastModified: report.published_at
      })
    }
    if (data.length < 1000) break
    after = data[data.length - 1].report_date
  }
  return entries
}

async function getCatalogEntries(): Promise<SitemapEntry[]> {
  const lists = await Promise.all([
    getAiEventEntries(),
    getNewsEventEntries(),
    getSkillEntries(),
    getDailyReportEntries()
  ])
  return [...getBaseEntries(), ...lists.flat()]
}

export const getSitemapXml = unstable_cache(
  async (_origin: string, shard: number | null) => {
    if (shard === null) return renderSitemapIndexXml([0, ...(await activeArticleShards())])
    if (shard < 0 || shard > ARTICLE_SHARDS) return null
    const entries = shard === 0 ? await getCatalogEntries() : await getArticleEntries(shard)
    const unique = Array.from(new Map(entries.map((entry) => [entry.url, entry])).values())
    return renderUrlSetXml(unique)
  },
  ['sitemap-xml-v6'],
  { revalidate: 7200, tags: ['sitemap'] }
)

export function renderUrlSetXml(entries: SitemapEntry[]): string {
  let xml = '<?xml version="1.0" encoding="UTF-8"?>\n'
  xml += '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'

  for (const entry of entries) {
    xml += '  <url>\n'
    xml += `    <loc>${escapeXml(entry.url)}</loc>\n`
    if (entry.lastModified) {
      xml += `    <lastmod>${escapeXml(entry.lastModified)}</lastmod>\n`
    }
    xml += '  </url>\n'
  }

  xml += '</urlset>'
  return xml
}

export function renderSitemapIndexXml(shards: number[]): string {
  let xml = '<?xml version="1.0" encoding="UTF-8"?>\n'
  xml += '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'

  for (const i of shards) {
    xml += '  <sitemap>\n'
    xml += `    <loc>${escapeXml(siteUrl(`/sitemap/shard-${i}.xml`))}</loc>\n`
    xml += '  </sitemap>\n'
  }

  xml += '</sitemapindex>'
  return xml
}
