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

function createFakeSql(batches: unknown[][], leaseAcquired = true) {
  let selectCalls = 0
  const selectQueries: string[] = []
  const txTimeouts: string[] = []
  let leaseReleased = false
  const touchedPayloads: string[][] = []
  const upsertPayloads: Array<
    Array<{ article_id: string; content_hash: string; embedding: string }>
  > = []

  const run = async (strings: TemplateStringsArray, values: unknown[]) => {
    const query = strings.join(' ').replace(/\s+/g, ' ').trim()
    if (query.includes('update private.article_embedding_worker_lease')) {
      if (query.includes('returning owner')) {
        return leaseAcquired ? [{ owner: 'lease-owner' }] : []
      }
      leaseReleased = true
      return []
    }
    if (query.includes("set_config('statement_timeout'")) {
      txTimeouts.push(String(values[0]))
      return []
    }
    if (query.includes('from public.signal_articles a left join private.article_embeddings e')) {
      selectQueries.push(query)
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

  const exec = (stringsOrArray: TemplateStringsArray | readonly string[], ...values: unknown[]) => {
    if (!('raw' in stringsOrArray)) return stringsOrArray
    return run(stringsOrArray, values)
  }

  state.client = Object.assign(exec, {
    begin: async (fn: (tx: typeof exec) => Promise<unknown>) => fn(exec)
  })

  return {
    selectQueries,
    txTimeouts,
    touchedPayloads,
    upsertPayloads,
    wasLeaseReleased: () => leaseReleased
  }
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

  it('skips processing when another worker holds the lease', async () => {
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    const tracker = createFakeSql([], false)

    expect(await processArticleEmbeddingBatch()).toEqual({
      embedded: 0,
      reused: 0,
      touched: 0,
      failed: 0
    })
    expect(tracker.selectQueries).toHaveLength(0)
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(tracker.wasLeaseReleased()).toBe(false)
  })

  it('filters last 60 days, touches unchanged rows, reuses cached vectors, and chunks upserts to 8 rows', async () => {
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

      const missRows = Array.from({ length: 9 }, (_, i) => ({
        id: `33333333-3333-4333-8333-${String(i + 1).padStart(12, '0')}`,
        title: `Article ${i}`,
        excerpt: i === 0 ? null : `Excerpt ${i}`,
        content_hash: null
      }))

      const fetchSpy = vi.fn(async (_url: URL, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body)) as { input: string[] }
        expect(body.input).toHaveLength(9)
        expect(body.input[0]).toBe('Article 0\n')
        return Response.json({
          data: body.input
            .map((_, index) => ({
              index,
              embedding: index === 0 ? makeRawVector(3, 4) : makeRawVector(0, 5)
            }))
            .reverse()
        })
      })
      vi.stubGlobal('fetch', fetchSpy)

      const tracker = createFakeSql([[unchangedRow, cachedRow, ...missRows]])

      const result = await processArticleEmbeddingBatch()
      expect(result).toEqual({ embedded: 9, reused: 1, touched: 1, failed: 0 })
      expect(tracker.selectQueries[0]).toContain("interval '1 day'")
      expect(tracker.selectQueries[0]).toContain('with pending as (')
      expect(tracker.txTimeouts.every((timeout) => timeout === '30000')).toBe(true)
      expect(tracker.txTimeouts.length).toBe(4)
      expect(fetchSpy).toHaveBeenCalledTimes(1)
      expect(tracker.touchedPayloads).toEqual([[unchangedRow.id]])
      // 1 cached + 9 embedded = 10 upserts -> chunked into 8 + 2
      expect(tracker.upsertPayloads).toHaveLength(2)
      expect(tracker.upsertPayloads[0]).toHaveLength(8)
      expect(tracker.upsertPayloads[1]).toHaveLength(2)
      expect(tracker.upsertPayloads[0][0]).toMatchObject({
        article_id: cachedRow.id,
        content_hash: cachedHash
      })
      const missVecA = JSON.parse(tracker.upsertPayloads[0][1].embedding) as number[]
      expect(missVecA).toHaveLength(1024)
      expect(missVecA[0]).toBeCloseTo(0.6)
      expect(missVecA[1]).toBeCloseTo(0.8)
      expect(tracker.wasLeaseReleased()).toBe(true)
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })

  it('records failed items, stops looping, and still writes reused/touched rows + releases lease', async () => {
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

      const tracker = createFakeSql([[cachedRow, ...missRows], [cachedRow]])

      const result = await processArticleEmbeddingBatch()
      expect(result).toEqual({ embedded: 0, reused: 1, touched: 0, failed: 31 })
      expect(fetchSpy).toHaveBeenCalledTimes(1)
      expect(tracker.upsertPayloads).toHaveLength(1)
      expect(tracker.upsertPayloads[0]).toHaveLength(1)
      expect(tracker.upsertPayloads[0][0].article_id).toBe(cachedRow.id)
      expect(tracker.wasLeaseReleased()).toBe(true)
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })
})
