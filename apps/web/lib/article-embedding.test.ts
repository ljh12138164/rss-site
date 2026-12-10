import { createHash } from 'node:crypto'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
  client: null as unknown
}))

vi.mock('./business-db', () => ({
  getBusinessDatabase: () => ({ client: state.client })
}))

import { processArticleEmbeddingBatch } from './article-embedding'

function unitVectorBytes(firstValue = 3, secondValue = 4) {
  const arr = new Float32Array(1024)
  arr[0] = firstValue / 5
  arr[1] = secondValue / 5
  return Buffer.from(arr.buffer)
}

function createFakeSql(batches: unknown[][]) {
  let selectCalls = 0
  const touchedPayloads: string[][] = []
  const upsertPayloads: Array<
    Array<{ article_id: string; content_hash: string; embedding: string }>
  > = []

  const run = async (strings: TemplateStringsArray, values: unknown[]) => {
    const query = strings.join(' ').replace(/\s+/g, ' ').trim()
    if (query.includes('from public.signal_articles a left join private.article_embeddings e')) {
      return batches[selectCalls++] ?? []
    }
    if (query.includes('update private.article_embeddings set embedded_at = now()')) {
      touchedPayloads.push(values[0] as string[])
      return []
    }
    if (
      query.includes(
        'insert into private.article_embeddings(article_id, content_hash, embedding)'
      ) &&
      query.includes('halfvec(1024)') &&
      query.includes('join public.signal_articles a')
    ) {
      upsertPayloads.push(
        JSON.parse(String(values[0])) as Array<{
          article_id: string
          content_hash: string
          embedding: string
        }>
      )
      return []
    }
    return []
  }

  state.client = (
    stringsOrArray: TemplateStringsArray | readonly string[],
    ...values: unknown[]
  ) => {
    if (!('raw' in stringsOrArray)) return stringsOrArray
    return run(stringsOrArray, values)
  }

  return { touchedPayloads, upsertPayloads }
}

function makeRawVector(first = 3, second = 4) {
  const vec = Array<number>(1024).fill(0)
  vec[0] = first
  vec[1] = second
  return vec
}

describe('processArticleEmbeddingBatch', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  it('touches unchanged rows, reuses cached disk vectors, and embeds misses with ::halfvec(1024)', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'rss-article-embed-'))
    vi.stubEnv('NEWS_EVENT_CACHE_DIR', dir)
    try {
      const unchangedRow = {
        id: '11111111-1111-4111-8111-111111111111',
        title: 'Unchanged title',
        excerpt: 'Unchanged excerpt',
        content_hash: createHash('sha256')
          .update(JSON.stringify(['openpick-embed:v1', 'Unchanged title', 'Unchanged excerpt']))
          .digest('hex')
      }
      const cachedRow = {
        id: '22222222-2222-4222-8222-222222222222',
        title: 'Cached news title',
        excerpt: 'Cached news excerpt',
        content_hash: null
      }
      const cachedHash = createHash('sha256')
        .update(JSON.stringify(['openpick-embed:v1', cachedRow.title, cachedRow.excerpt]))
        .digest('hex')
      await writeFile(join(dir, cachedHash), unitVectorBytes(3, 4))

      const missRowA = {
        id: '33333333-3333-4333-8333-333333333333',
        title: 'Tech article',
        excerpt: null,
        content_hash: null
      }
      const missRowB = {
        id: '44444444-4444-4444-8444-444444444444',
        title: 'AI article',
        excerpt: 'AI excerpt',
        content_hash: 'stale-hash'
      }

      const fetchSpy = vi.fn(async (_url: URL, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body)) as { input: string[] }
        expect(body.input).toEqual(['Tech article\n', 'AI article\nAI excerpt'])
        return Response.json({
          data: [
            { index: 1, embedding: makeRawVector(0, 5) },
            { index: 0, embedding: makeRawVector(3, 4) }
          ]
        })
      })
      vi.stubGlobal('fetch', fetchSpy)

      const { touchedPayloads, upsertPayloads } = createFakeSql([
        [unchangedRow, cachedRow, missRowA, missRowB]
      ])

      const result = await processArticleEmbeddingBatch()
      expect(result).toEqual({ embedded: 2, reused: 1, touched: 1, failed: 0 })
      expect(fetchSpy).toHaveBeenCalledTimes(1)
      expect(touchedPayloads).toEqual([[unchangedRow.id]])
      expect(upsertPayloads).toHaveLength(1)
      expect(upsertPayloads[0]).toHaveLength(3)
      expect(upsertPayloads[0][0]).toMatchObject({
        article_id: cachedRow.id,
        content_hash: cachedHash
      })
      expect(upsertPayloads[0][1].article_id).toBe(missRowA.id)
      const missVecA = JSON.parse(upsertPayloads[0][1].embedding) as number[]
      expect(missVecA).toHaveLength(1024)
      expect(missVecA[0]).toBeCloseTo(0.6)
      expect(missVecA[1]).toBeCloseTo(0.8)
      expect(upsertPayloads[0][2].article_id).toBe(missRowB.id)
      const missVecB = JSON.parse(upsertPayloads[0][2].embedding) as number[]
      expect(missVecB).toHaveLength(1024)
      expect(missVecB[0]).toBe(0)
      expect(missVecB[1]).toBeCloseTo(1)
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })

  it('records failed items and stops looping when embedTexts throws while keeping reused/touched writes', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'rss-article-embed-fail-'))
    vi.stubEnv('NEWS_EVENT_CACHE_DIR', dir)
    try {
      const cachedRow = {
        id: '55555555-5555-4555-8555-555555555555',
        title: 'Cached item',
        excerpt: 'Cached body',
        content_hash: null
      }
      const cachedHash = createHash('sha256')
        .update(JSON.stringify(['openpick-embed:v1', cachedRow.title, cachedRow.excerpt]))
        .digest('hex')
      await writeFile(join(dir, cachedHash), unitVectorBytes(1, 0))

      const missRows = Array.from({ length: 31 }, (_, i) => ({
        id: `66666666-6666-4666-8666-${String(i + 1).padStart(12, '0')}`,
        title: `Miss ${i}`,
        excerpt: 'Excerpt',
        content_hash: null
      }))

      const fetchSpy = vi.fn(async () => new Response('down', { status: 503 }))
      vi.stubGlobal('fetch', fetchSpy)

      const { upsertPayloads } = createFakeSql([[cachedRow, ...missRows], [cachedRow]])

      const result = await processArticleEmbeddingBatch()
      expect(result).toEqual({ embedded: 0, reused: 1, touched: 0, failed: 31 })
      expect(fetchSpy).toHaveBeenCalledTimes(1)
      expect(upsertPayloads).toHaveLength(1)
      expect(upsertPayloads[0]).toHaveLength(1)
      expect(upsertPayloads[0][0].article_id).toBe(cachedRow.id)
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })
})
