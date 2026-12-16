import { beforeEach, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ load: vi.fn(), summarize: vi.fn(), local: vi.fn() }))
vi.mock('./mac-article-summary', () => ({ readMacArticleSummary: mocks.local }))
vi.mock('./signal-article', () => ({ getNewsArticle: mocks.load }))
vi.mock('./article-summary', async (original) => ({
  ...(await original<typeof import('./article-summary')>()),
  requestArticleSummary: mocks.summarize
}))

import { SummaryRequestError } from './article-summary'
import { readSummaryStream } from './article-summary-stream'
import { app } from './hono-app'

const id = '550e8400-e29b-41d4-a716-446655440000'
const result = { overview: '概述', keyPoints: ['一', '二', '三'], basis: 'content' }
beforeEach(() => {
  mocks.load.mockReset()
  mocks.local.mockReset().mockResolvedValue(null)
  mocks.summarize.mockReset().mockResolvedValue(result)
})
function post(body: unknown, accept = 'application/json') {
  return app.request('/api/articles/summarize', {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept },
    body: JSON.stringify(body)
  })
}
it('rejects invalid identity and caller text, forwarding only an ID without calling either provider', async () => {
  for (const body of [
    { id: 'bad' },
    { id, source: 'openai' },
    { id, content: 'Caller text' },
    { id, locale: 'de' },
    { id, locale: null },
    null
  ])
    expect((await post(body)).status).toBe(400)
  expect(mocks.summarize).not.toHaveBeenCalled()
  expect(mocks.local).not.toHaveBeenCalled()
  const response = await post({ id })
  expect(response.status).toBe(200)
  expect(response.headers.get('cache-control')).toBe('no-store')
  expect(await response.json()).toEqual({ summary: result })
  expect(mocks.summarize).toHaveBeenCalledWith(id, expect.any(AbortSignal), 'article', undefined)
  expect(mocks.load).not.toHaveBeenCalled()
})

it('forwards the selected locale for JSON summaries', async () => {
  expect((await post({ id, locale: 'en' })).status).toBe(200)
  expect(mocks.summarize).toHaveBeenCalledWith(id, expect.any(AbortSignal), 'article', 'en')
})
it.each([404, 503] as const)('maps %i to a public error', async (status) => {
  mocks.summarize.mockRejectedValue(new SummaryRequestError(status))
  const response = await post({ id })
  expect(response.status).toBe(status)
  expect(JSON.stringify(await response.json())).not.toContain('SUMMARY_UNAVAILABLE')
})

it('returns the Mac result in the exact browser stream protocol even when the Agent is down', async () => {
  mocks.local.mockResolvedValue(result)
  mocks.summarize.mockRejectedValue(new SummaryRequestError(503))
  const response = await post({ id, locale: 'zh-CN' }, 'application/x-ndjson')
  expect(response.status).toBe(200)
  expect(response.headers.get('cache-control')).toBe('no-store')
  expect(await readSummaryStream(response, vi.fn())).toEqual(result)
  expect(mocks.local).toHaveBeenCalledWith(id, expect.any(AbortSignal), 'zh-CN')
  expect(mocks.summarize).not.toHaveBeenCalled()
})

it('returns the preferred locale for non-streaming clients without the Agent', async () => {
  mocks.local.mockResolvedValue(result)
  expect(await (await post({ id, locale: 'en' })).json()).toEqual({ summary: result })
  expect(mocks.local).toHaveBeenCalledWith(id, expect.any(AbortSignal), 'en')
  expect(mocks.summarize).not.toHaveBeenCalled()
})
