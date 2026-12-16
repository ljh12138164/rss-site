import { beforeEach, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  sql: vi.fn(),
  model: vi.fn(),
  read: vi.fn(),
  write: vi.fn()
}))
vi.mock('./business-db', () => ({ getBusinessDatabase: () => ({ client: mocks.sql }) }))
vi.mock('./news-event-model', () => ({ summarizeInteractiveArticle: mocks.model }))
vi.mock('./redis-cache', () => ({ readResultCache: mocks.read, writeResultCache: mocks.write }))

import { readMacArticleSummary } from './mac-article-summary'
import { NewsModelHttpError } from './news-event-log'

const id = 'c5edb7d7-f367-4d23-9e59-f8f565a292a0'
const article = {
  title: '游戏销量报道',
  url: 'https://example.com/article',
  content_html: `<p>${'正文内容来自来源报道。'.repeat(35)}</p>`,
  summary: null,
  oversized: false,
  result: null
}
const result = {
  'zh-CN': { overview: '中文概述', keyPoints: ['一', '二', '三'], basis: 'content' },
  en: { overview: 'English overview', keyPoints: ['One', 'Two', 'Three'], basis: 'content' }
}
const signal = () => new AbortController().signal

beforeEach(() => {
  mocks.sql.mockReset().mockResolvedValue([article])
  mocks.model.mockReset().mockResolvedValue(result['zh-CN'])
  mocks.read.mockReset().mockResolvedValue(null)
  mocks.write.mockReset().mockResolvedValue(undefined)
})

it('uses a stored automatic result without calling a model', async () => {
  mocks.sql.mockResolvedValue([{ ...article, result }])
  expect(await readMacArticleSummary(id, signal(), 'en')).toEqual(result.en)
  expect(mocks.model).not.toHaveBeenCalled()
})

it('summarizes stored text from a pre-rollout article with no automatic result', async () => {
  expect(await readMacArticleSummary(id, signal())).toEqual(result['zh-CN'])
  expect(mocks.sql.mock.calls[0].at(-1)).toBe(id)
  expect(mocks.model).toHaveBeenCalledWith(
    article.title,
    expect.stringContaining('正文内容'),
    'content',
    'zh-CN',
    expect.any(AbortSignal)
  )
  expect(mocks.write).toHaveBeenCalledWith(mocks.read.mock.calls[0][0], result['zh-CN'], 604800)
})

it('isolates locale caches and invalidates its key on edits', async () => {
  await readMacArticleSummary(id, signal())
  const key = mocks.read.mock.calls[0][0]
  mocks.read.mockResolvedValueOnce(result['zh-CN'])
  expect(await readMacArticleSummary(id, signal())).toEqual(result['zh-CN'])
  expect(mocks.read.mock.calls[1][0]).toBe(key)
  mocks.model.mockResolvedValueOnce(result.en)
  expect(await readMacArticleSummary(id, signal(), 'en')).toEqual(result.en)
  expect(mocks.read.mock.calls[2][0]).not.toBe(key)
  mocks.sql.mockResolvedValue([{ ...article, title: '修改后的文章标题' }])
  await readMacArticleSummary(id, signal())
  expect(mocks.read.mock.calls[3][0]).not.toBe(key)
  expect(mocks.model).toHaveBeenCalledTimes(3)
})

it('defers missing, too short, oversized and busy requests to the existing path', async () => {
  mocks.sql
    .mockResolvedValueOnce([])
    .mockResolvedValueOnce([{ ...article, content_html: '<p>太短</p>' }])
    .mockResolvedValueOnce([{ ...article, oversized: true }])
  for (let i = 0; i < 3; i++) expect(await readMacArticleSummary(id, signal())).toBeNull()
  const running = Promise.withResolvers<(typeof result)['zh-CN']>()
  mocks.model.mockReturnValueOnce(running.promise)
  const first = readMacArticleSummary(id, signal())
  expect(await readMacArticleSummary(id, signal())).toBeNull()
  running.resolve(result['zh-CN'])
  expect(await first).toEqual(result['zh-CN'])
  expect(mocks.model).toHaveBeenCalledOnce()
})

it('logs only safe status details and does not cache a failed generation', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  try {
    mocks.model.mockRejectedValueOnce(new NewsModelHttpError(503))
    expect(await readMacArticleSummary(id, signal())).toBeNull()
    expect(mocks.write).not.toHaveBeenCalled()
    expect(log).toHaveBeenCalledWith('news-events', {
      stage: 'interactive-summary',
      reason: 'news model unavailable',
      status: 503
    })
    expect(await readMacArticleSummary(id, signal())).toEqual(result['zh-CN'])
  } finally {
    log.mockRestore()
  }
})
