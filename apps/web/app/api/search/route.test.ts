import { PgDialect } from 'drizzle-orm/pg-core'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { app } from '../../../lib/hono-app'

const { read, result } = vi.hoisted(() => ({
  read: vi.fn(),
  result: { data: [] as { id: string; summary: string | null }[], error: null as unknown }
}))
vi.mock('../../../lib/business-db', () => ({ readBusinessRows: read }))
beforeEach(() => {
  read.mockReset()
  result.data = []
  result.error = null
  read.mockImplementation(async () => {
    if (result.error) throw result.error
    return result.data
  })
})
describe('search endpoint', () => {
  it('rejects invalid requests before querying', async () => {
    for (const suffix of ['q=a', 'q=aa&page=-1', 'q=aa&page=1.5', 'q=aa&page=50']) {
      expect((await app.request(new Request(`http://localhost/api/search?${suffix}`))).status).toBe(
        400
      )
    }
    expect(read).not.toHaveBeenCalled()
  })
  it('uses a lookahead row and returns compact match snippets', async () => {
    result.data = Array.from({ length: 21 }, (_, id) => ({
      id: String(id),
      summary: `${'前'.repeat(400)}模型${'后'.repeat(400)}`
    }))
    const response = await app.request(new Request('http://localhost/api/search?q=模型&page=1'))
    const body = await response.json()
    const statement = new PgDialect().sqlToQuery(read.mock.calls[0][0])
    expect(statement.params.slice(-2)).toEqual([21, 20])
    expect(body.items).toHaveLength(20)
    expect(body.hasMore).toBe(true)
    expect(body.items[0].summary).toContain('模型')
    expect(body.items[0].summary.length).toBeLessThan(200)
  })
  it('requires each token in either title or summary in one database query', async () => {
    result.data = [{ id: 'match', summary: `${'前'.repeat(300)}计算硬件` }]
    const response = await app.request('/api/search?q=量子计算硬件')
    expect(response.status).toBe(200)
    expect(read).toHaveBeenCalledTimes(1)
    const statement = new PgDialect().sqlToQuery(read.mock.calls[0][0])
    expect(statement.sql).toMatch(
      /\(title ilike \$\d+ or summary ilike \$\d+\)( and \(title ilike \$\d+ or summary ilike \$\d+\)){2}/
    )
    expect(statement.params.slice(-8, -2)).toEqual([
      '%量子%',
      '%量子%',
      '%计算%',
      '%计算%',
      '%硬件%',
      '%硬件%'
    ])
    const body = await response.json()
    expect(body.terms).toEqual(['量子', '计算', '硬件'])
    expect(body.items[0].summary).toContain('计算硬件')
  })
  it('retains one literal predicate and escapes wildcard characters', async () => {
    const query = new URLSearchParams({ q: '模型 10%_x' })
    const response = await app.request(`/api/search?${query}`)
    expect(response.status).toBe(200)
    expect((await response.json()).terms).toBeUndefined()
    const statement = new PgDialect().sqlToQuery(read.mock.calls[0][0])
    expect(statement.params.slice(-4, -2)).toEqual(['%模型 10\\%\\_x%', '%模型 10\\%\\_x%'])
  })
  it('returns empty results normally and hides database errors', async () => {
    expect(
      await (await app.request(new Request('http://localhost/api/search?q=模型'))).json()
    ).toEqual({
      items: [],
      hasMore: false
    })
    result.error = { message: 'private database details' }
    const response = await app.request(new Request('http://localhost/api/search?q=模型'))
    expect(response.status).toBe(503)
    expect(await response.text()).not.toContain('private')
  })
  it('applies section, source and a stable rolling date range on the server', async () => {
    const response = await app.request(
      '/api/search?q=model&section=/ai&source=openai&range=week&at=2026-09-28T00:00:00Z'
    )
    expect(response.status).toBe(200)
    const statement = new PgDialect().sqlToQuery(read.mock.calls[0][0])
    expect(statement.sql).toMatch(/section=\$\d+/)
    expect(statement.sql).toMatch(/source=\$\d+/)
    expect(statement.params).toContain('ai')
    expect(statement.params).toContain('openai')
    expect(statement.params).toContain('2026-09-21T00:00:00.000Z')
    expect(statement.params).toContain('2026-09-28T00:00:00.000Z')
  })
  it('rejects malformed and mismatched filters before touching the database', async () => {
    for (const suffix of [
      'section=/invalid',
      'section=/ai&source=juejin',
      'source=github',
      'range=month',
      'at=invalid',
      'at=2099-01-01'
    ]) {
      expect((await app.request(`/api/search?q=model&${suffix}`)).status).toBe(400)
    }
    expect(read).not.toHaveBeenCalled()
  })
})
