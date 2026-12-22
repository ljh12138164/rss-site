import type { SQL } from 'drizzle-orm'
import { PgDialect } from 'drizzle-orm/pg-core'
import { beforeEach, expect, it, vi } from 'vitest'

const database = vi.hoisted(() => ({ query: vi.fn(), tagged: vi.fn() }))
vi.mock('./business-db', () => ({
  readBusinessRows: database.query,
  getBusinessDatabase: () => ({ client: database.tagged })
}))
vi.mock('./list-cache', () => ({
  getCachedList: (_scope: string, _validate: unknown, load: () => unknown) => load()
}))

import { getHomeArticles, getHomeDigest } from './home-articles'
import { getHotRanking } from './hot-ranking'

const uuid = (i: number) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`
const article = (source: string, i: number) => ({
  id: uuid(i),
  source,
  source_key: String(i),
  title: source,
  url: `https://example.test/${source}`,
  image_url: null,
  summary: null,
  published_at: null
})

beforeEach(() => {
  database.tagged.mockReset().mockResolvedValue([])
  database.query.mockReset().mockImplementation(async (query: SQL) => {
    const sources = new PgDialect().sqlToQuery(query).params
    return [article('toutiao', 1), article('zhihu', 2)].filter((row) =>
      sources.includes(row.source)
    )
  })
})

it('excludes Toutiao only from the homepage social preview, not discovery pages', async () => {
  const digest = await getHomeDigest()
  expect(
    digest.sections
      .find((section) => section.path === '/social')
      ?.items.map((item) => item.platform.id)
  ).toEqual(['zhihu'])

  const section = await getHomeArticles(null, undefined, { section: '/social' })
  expect(section.items.map((item) => item.platform.id)).toEqual(['toutiao', 'zhihu'])
  const source = await getHomeArticles(null, undefined, { section: '/social', source: 'toutiao' })
  expect(source.items.map((item) => item.platform.id)).toEqual(['toutiao'])
})

it('hides old homepage ranking entries led by Toutiao and filters other Toutiao citations', async () => {
  const ref = (source: string, i: number) => ({ ...article(source, i), section: 'social' })
  const entry = (i: number, references: ReturnType<typeof ref>[]) => ({
    eventId: uuid(i),
    title: 'hot event',
    summary: 'event summary',
    heat: 1,
    participants: references.length,
    imageUrl: null,
    references
  })
  database.tagged.mockResolvedValueOnce([
    {
      snapshot: {
        computedAt: new Date().toISOString(),
        articleCount: 5,
        entries: [
          entry(11, [ref('toutiao', 1), ref('zhihu', 2)]),
          entry(12, [ref('zhihu', 3), ref('toutiao', 4)]),
          entry(13, [ref('zhihu', 5)])
        ]
      }
    }
  ])
  const ranking = await getHotRanking()
  expect(ranking.state).toBe('ready')
  if (ranking.state !== 'ready') throw new Error('Expected ranking')
  expect(ranking.entries.map((row) => row.eventId)).toEqual([uuid(12), uuid(13)])
  expect(ranking.entries.flatMap((row) => row.references.map((r) => r.source))).toEqual([
    'zhihu',
    'zhihu'
  ])
})
