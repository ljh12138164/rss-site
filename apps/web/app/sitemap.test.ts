import { PgDialect } from 'drizzle-orm/pg-core'
import { afterEach, expect, it, vi } from 'vitest'
import { GET as getChildSitemap } from './sitemap/[id]/route'
import { GET as getRootSitemap } from './sitemap.xml/route'

const first = '03000000-0000-4000-a000-000000000001'
const second = '04000000-0000-4000-a000-000000000002'
const last = 'ff000000-0000-4000-a000-000000000003'
let articleIds = [first, second, last]
let eventPublished = false
let fail = false
const read = vi.fn()

vi.mock('next/cache', () => ({ unstable_cache: (read: unknown) => read }))
vi.mock('../lib/business-db', () => ({
  getBusinessDatabase: () => ({
    client: async () => (eventPublished ? [{ id: 'event', latest: '2026-12-04T00:00:00Z' }] : [])
  }),
  readBusinessRows: async (statement: Parameters<PgDialect['sqlToQuery']>[0]) => {
    const query = new PgDialect().sqlToQuery(statement)
    read(query.sql)
    if (fail) throw new Error('database offline')
    if (query.sql.includes('generate_series')) {
      expect(query.sql).toMatch(/where exists/i)
      expect(query.sql).toMatch(/id >= .*::uuid/)
      expect(query.sql).toMatch(/id <= .*::uuid/)
      return [...new Set(articleIds.map((id) => 1 + (parseInt(id.slice(0, 2), 16) >> 2)))].map(
        (shard) => ({ shard })
      )
    }
    if (query.sql.includes('from ai_events'))
      return [{ id: 'a', slug: 'ai-event', updated_at: '2026-11-04T00:00:00Z' }]
    if (query.sql.includes('from skill_details'))
      return [{ skill_id: 'mattpocock/skills/tdd', content_synced_at: '2026-10-14T00:00:00Z' }]
    if (query.sql.includes('from daily_reports'))
      return [{ report_date: '2026-11-04', published_at: '2026-11-04T00:05:00Z' }]
    expect(query.sql).toContain('is_indexable=true')
    expect(query.sql).not.toMatch(/offset|content_html/)
    const bounds = query.params.filter(
      (value): value is string => typeof value === 'string' && value.endsWith('-000000000000')
    )
    return articleIds
      .filter((id) => id >= bounds[0] && (!bounds[1] || id < bounds[1]))
      .map((id) => ({
        id,
        source: 'openai',
        title: '测试 AI 标题',
        published_at: '2026-09-01T00:00:00Z',
        content_updated_at: '2026-09-02T03:00:00Z'
      }))
  }
}))

const child = (id: string) =>
  getChildSitemap(new Request('https://news.ljhboard.cn/sitemap/' + id), {
    params: Promise.resolve({ id })
  })

afterEach(() => {
  articleIds = [first, second, last]
  eventPublished = false
  fail = false
  read.mockClear()
  vi.unstubAllEnvs()
})

it('lists fixed article shards and serves a separate catalog of public landing pages', async () => {
  vi.stubEnv('SITE_URL', 'https://news.ljhboard.cn')
  const response = await getRootSitemap()
  expect(response.headers.get('content-type')).toContain('application/xml')
  const xml = await response.text()
  expect(xml).toContain('<sitemapindex')
  for (const id of [0, 1, 2, 64]) expect(xml).toContain(`/sitemap/shard-${id}.xml`)
  expect(xml).not.toContain('/sitemap/shard-3.xml')
  const catalog = await (await child('0.xml')).text()
  for (const path of [
    '/news',
    '/finance',
    '/news/chinanews',
    '/daily/2026-11-04',
    '/leaderboard',
    '/ai/events/ai-event',
    '/skills/mattpocock/skills/tdd'
  ])
    expect(catalog).toContain('https://news.ljhboard.cn' + path + '</loc>')
  expect(catalog).not.toContain('/latest</loc>')
  expect(catalog).not.toContain('/news/events')
  expect(catalog).not.toContain('/leaderboard/')
  eventPublished = true
  expect(await (await child('0.xml')).text()).toContain('/news/events/event</loc>')
})

it('keeps adjacent shards disjoint when articles are inserted or deleted', async () => {
  vi.stubEnv('SITE_URL', 'https://news.ljhboard.cn')
  const shardOne = await (await child('1.xml')).text()
  articleIds = ['03ffffff-0000-4000-a000-000000000001', second, last]
  const shardTwo = await (await child('shard-2.xml')).text()
  const finalShard = await (await child('64.xml')).text()
  expect(shardOne).toContain(first)
  expect(shardOne).not.toContain(second)
  expect(shardTwo).toContain(second)
  expect(shardTwo).not.toContain(first)
  expect(shardTwo).not.toContain(articleIds[0])
  expect(finalShard).toContain(last)
  expect(finalShard).toContain('2026-09-02T03:00:00Z')
})

it('returns a retryable response when the sitemap database is unavailable', async () => {
  vi.stubEnv('SITE_URL', 'https://news.ljhboard.cn')
  fail = true
  for (const response of [await getRootSitemap(), await child('1.xml')]) {
    expect(response.status).toBe(503)
    expect(response.headers.get('cache-control')).toBe('no-store')
  }
})

it('rejects malformed and out-of-range shards and requires a configured site URL', async () => {
  vi.stubEnv('SITE_URL', '')
  expect((await getRootSitemap()).status).toBe(404)
  expect((await child('0.xml')).status).toBe(404)
  vi.stubEnv('SITE_URL', 'https://news.ljhboard.cn')
  for (const id of ['1junk.xml', '-1.xml', '01.xml', '1.5.xml', '65.xml'])
    expect((await child(id)).status).toBe(404)
  expect(read).not.toHaveBeenCalled()
})
