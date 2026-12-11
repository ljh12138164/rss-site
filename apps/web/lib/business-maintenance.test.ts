import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  decryptCookieState,
  drainPublicationOutbox,
  encryptCookieState,
  retainBusinessData
} from './business-maintenance'

const { query, txQuery, publish, pruneDb, pruneDisk } = vi.hoisted(() => ({
  query: vi.fn(),
  txQuery: vi.fn(),
  publish: vi.fn(),
  pruneDb: vi.fn(),
  pruneDisk: vi.fn()
}))

vi.mock('./business-db', () => ({
  getBusinessDatabase: () => ({
    client: Object.assign(query, {
      begin: async (action: (sql: typeof txQuery) => unknown) => action(txQuery)
    })
  })
}))

vi.mock('./content-update', () => ({ updateContent: publish }))
vi.mock('./news-event-processing', () => ({
  pruneNewsEventDatabase: pruneDb,
  pruneNewsEventMemoryAndDisk: pruneDisk
}))

describe('migrated Cookie state encryption', () => {
  afterEach(() => vi.unstubAllEnvs())
  it('authenticates encrypted state and preserves pending deployment recovery', () => {
    vi.stubEnv('MAINTENANCE_ENCRYPTION_KEY', Buffer.alloc(32, 7).toString('base64'))
    const state = {
      cookie: 'z_c0=private-cookie',
      candidate: 'rotated-cookie',
      publishPending: true,
      deploymentId: 'pending'
    }
    const encrypted = encryptCookieState(state)
    expect(encrypted).not.toContain('private-cookie')
    expect(decryptCookieState(encrypted)).toEqual(state)
    const tampered = Buffer.from(encrypted, 'base64')
    tampered[30] ^= 1
    expect(() => decryptCookieState(tampered.toString('base64'))).toThrow()
    vi.stubEnv('MAINTENANCE_ENCRYPTION_KEY', Buffer.alloc(32, 8).toString('base64'))
    expect(() => decryptCookieState(encrypted)).toThrow()
  })
})

describe('durable deletion publication outbox', () => {
  beforeEach(() => vi.resetAllMocks())
  const row = {
    id: '11111111-1111-4111-8111-111111111111',
    payload: {
      section: 'ai',
      source: 'openai',
      id: '550e8400-e29b-41d4-a716-446655440000',
      title: 'Deleted article'
    }
  }
  function txStatements() {
    return txQuery.mock.calls.map((call) => String.raw(call[0]))
  }
  function directStatements() {
    return query.mock.calls.map((call) => String.raw(call[0]))
  }
  it('claims inside a short transaction, calls updateContent outside it, and deletes on success', async () => {
    let txSettled = false
    txQuery.mockImplementationOnce(async () => {
      txSettled = true
      return [row]
    })
    query.mockResolvedValue([])
    publish.mockImplementationOnce(async () => {
      expect(txSettled).toBe(true)
      return { cacheInvalidated: true, publicationAccepted: true }
    })
    expect(await drainPublicationOutbox()).toEqual({ processed: 1, accepted: 1 })
    expect(txStatements().some((sql) => sql.includes('limit 20'))).toBe(true)
    expect(txStatements().some((sql) => sql.includes("interval '5 minutes'"))).toBe(true)
    expect(publish).toHaveBeenCalledWith(
      expect.objectContaining({ publicationId: row.id, durablePublication: true })
    )
    expect(
      directStatements().some((sql) => sql.includes('delete from private.publication_outbox'))
    ).toBe(true)
  })
  it.each([
    { cacheInvalidated: false, publicationAccepted: true },
    { cacheInvalidated: true, publicationAccepted: false }
  ])('retains failed delivery for retry: %j', async (result) => {
    txQuery.mockResolvedValueOnce([row])
    query.mockResolvedValue([])
    publish.mockResolvedValue(result)
    expect(await drainPublicationOutbox()).toEqual({ processed: 1, accepted: 0 })
    expect(directStatements().some((sql) => sql.includes('delete from'))).toBe(false)
    expect(txStatements().some((sql) => sql.includes("interval '5 minutes'"))).toBe(true)
  })
  it('retries a thrown publication failure while completing another queued delivery', async () => {
    txQuery.mockResolvedValueOnce([row, { ...row, id: '22222222-2222-4222-8222-222222222222' }])
    query.mockResolvedValue([])
    publish
      .mockRejectedValueOnce(new Error('publisher unavailable'))
      .mockResolvedValue({ cacheInvalidated: true, publicationAccepted: true })
    expect(await drainPublicationOutbox()).toEqual({ processed: 2, accepted: 1 })
    expect(
      directStatements().filter((sql) => sql.includes('delete from private.publication_outbox'))
    ).toHaveLength(1)
  })
})

describe('unified business retention', () => {
  beforeEach(() => vi.resetAllMocks())

  it('returns busy when the retention advisory lock is already held', async () => {
    txQuery.mockResolvedValueOnce([{ acquired: false }])
    expect(await retainBusinessData()).toEqual({ status: 'busy' })
    expect(pruneDb).not.toHaveBeenCalled()
    expect(pruneDisk).not.toHaveBeenCalled()
  })

  it('sets retention_cleanup guard, deletes expired records, and returns per-table counts', async () => {
    txQuery
      .mockResolvedValueOnce([{ acquired: true }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ section: 'news' }, { section: 'skills' }])
      .mockResolvedValueOnce([
        { section: 'news' },
        { section: 'social' },
        { section: 'technology' }
      ])
      .mockResolvedValueOnce([{ id: 'run-1' }])
      .mockResolvedValueOnce([{ slug: 'old-model' }])
      .mockResolvedValueOnce([{ skill_id: 'old-skill' }])
      .mockResolvedValueOnce([{ key: 'xinhua/1' }])
      .mockResolvedValueOnce([{ id: 'dead-outbox-1' }])
    pruneDb.mockResolvedValueOnce({
      withdrawnInputs: 4,
      deletedVectors: 5,
      deletedInputs: 6,
      evictedIds: ['evict-1']
    })
    txQuery.mockResolvedValueOnce([{ article_id: 'embed-1' }, { article_id: 'embed-2' }])
    pruneDisk.mockResolvedValueOnce({ deletedFiles: 3 })

    const result = await retainBusinessData()
    expect(result).toEqual({
      status: 'retained',
      deleted: {
        staleHotItems: 2,
        articles: 3,
        ingestionRuns: 1,
        aiModels: 1,
        skillDetails: 1,
        tombstones: 1,
        deadOutbox: 1,
        articleEmbeddings: 2,
        withdrawnNewsInputs: 4,
        newsEventVectors: 5,
        newsEventInputs: 6,
        vectorFiles: 3
      },
      affectedSections: ['news', 'skills']
    })
    const statements = txQuery.mock.calls.map((call) => String.raw(call[0]))
    expect(
      statements.some((sql) => sql.includes("set_config('app.retention_cleanup', 'on', true)"))
    ).toBe(true)
    expect(statements.some((sql) => sql.includes('auto_article_id'))).toBe(true)
    expect(statements.some((sql) => sql.includes('delete from private.article_embeddings'))).toBe(
      true
    )
    expect(pruneDb).toHaveBeenCalledWith(txQuery)
    expect(pruneDisk).toHaveBeenCalledWith(['evict-1'])
  })
})
