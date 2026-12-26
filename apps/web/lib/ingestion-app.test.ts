import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ingestionApp } from './ingestion-app'

const { verify, ingest, retainBusinessData, invalidateListCaches, publishContent, revalidateTag } =
  vi.hoisted(() => ({
    verify: vi.fn(),
    ingest: vi.fn(),
    retainBusinessData: vi.fn(),
    invalidateListCaches: vi.fn(),
    publishContent: vi.fn(),
    revalidateTag: vi.fn()
  }))

vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag }))
vi.mock('next/server', () => ({ after: (fn: () => void) => void fn() }))
vi.mock('./business-db', () => ({ getBusinessDatabase: () => ({ client: {}, db: {} }) }))
vi.mock('../../../server/api/src/ingestion/pipeline', () => ({ runIngestionPipeline: ingest }))
vi.mock('./business-maintenance', () => ({
  drainPublicationOutbox: vi.fn(),
  refreshBusinessCookie: vi.fn(),
  retainBusinessData,
  retainHotRankingGenerations: vi.fn()
}))
vi.mock('./list-cache', () => ({ invalidateListCaches }))
vi.mock('./content-publication', () => ({ publishContent }))
vi.mock('../../../server/api/src/setup/postgres-repository', () => ({
  PostgresCronRepository: class {
    verifyIngestion = verify
  }
}))

describe('production ingestion acceptance endpoint', () => {
  beforeEach(() => {
    vi.stubEnv('CRON_SECRET', 'test-cron')
    vi.resetAllMocks()
    invalidateListCaches.mockResolvedValue(true)
    publishContent.mockResolvedValue({})
  })
  afterEach(() => vi.unstubAllEnvs())
  it('returns 404 for removed news-events and search-embeddings maintenance tasks', async () => {
    for (const task of ['news-events', 'search-embeddings']) {
      const response = await ingestionApp().request(`/cron/maintenance/${task}`, {
        method: 'POST',
        headers: { authorization: 'Bearer test-cron' }
      })
      expect(response.status).toBe(404)
    }
  })
  it('requires a service token for retention and triggers coalesced sitemap/list refresh', async () => {
    const unauthorized = await ingestionApp().request('/cron/maintenance/retention', {
      method: 'POST'
    })
    expect(unauthorized.status).toBe(401)
    const retentionResult = {
      status: 'retained',
      deleted: {
        staleHotItems: 2,
        articles: 50,
        ingestionRuns: 10,
        aiModels: 0,
        skillDetails: 1,
        tombstones: 5,
        deadOutbox: 0
      },
      affectedSections: ['news', 'skills']
    }
    retainBusinessData.mockResolvedValueOnce(retentionResult)
    const response = await ingestionApp().request('/cron/maintenance/retention', {
      method: 'POST',
      headers: { authorization: 'Bearer test-cron' }
    })
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual(retentionResult)
    expect(invalidateListCaches).toHaveBeenCalledWith(['section:news', 'skills'])
    expect(revalidateTag).toHaveBeenCalledWith('sitemap', { expire: 0 })
    expect(publishContent).toHaveBeenCalledTimes(1)
    expect(publishContent).toHaveBeenCalledWith(
      ['/sitemap.xml', '/sitemap/shard-0.xml'],
      expect.any(String)
    )
  })
  function request(source: string, body: unknown, token = 'test-cron') {
    return ingestionApp().request(`/cron/verify/${source}`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json'
      },
      body: JSON.stringify(body)
    })
  }
  const body = { batchId: '550e8400-e29b-41d4-a716-446655440000', itemCount: 12 }
  it('publishes ingestion changes to the local Next server without traversing the public CDN', async () => {
    vi.stubEnv('PORT', '3000')
    ingest.mockResolvedValue({ ...body, source: 'openai' })
    const response = await ingestionApp().request('/cron/signals/openai', {
      method: 'POST',
      headers: { authorization: 'Bearer test-cron' }
    })
    expect(response.status).toBe(200)
    expect(ingest).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'openai' }),
      expect.objectContaining({ webAppUrl: 'http://127.0.0.1:3000' })
    )
  })
  it('requires the existing Cron secret before accessing the business database', async () => {
    expect((await request('openai', body, 'wrong')).status).toBe(401)
    expect(verify).not.toHaveBeenCalled()
  })
  it('validates registered sources, batch IDs and counts before the SQL check', async () => {
    for (const [source, input] of [
      ['unknown', body],
      ['openai', { ...body, batchId: 'invalid' }],
      ['openai', { ...body, itemCount: 0 }]
    ] as const)
      expect((await request(source, input)).status).toBe(400)
    expect(verify).not.toHaveBeenCalled()
  })
  it('returns acceptance only when the target PostgreSQL check passes', async () => {
    verify.mockResolvedValueOnce(undefined)
    expect(await (await request('openai', body)).json()).toEqual({
      verified: true,
      databaseMajor: 18
    })
    expect(verify).toHaveBeenCalledWith({ ...body, source: 'openai', section: 'ai' })
    verify.mockRejectedValueOnce(new Error('private database details'))
    const failed = await request('openai', body)
    expect(failed.status).toBe(503)
    expect(await failed.text()).not.toContain('private database details')
  })
})
