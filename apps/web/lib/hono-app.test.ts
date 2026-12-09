import { beforeEach, describe, expect, it, vi } from 'vitest'
import { app } from './hono-app'

const {
  getEvent,
  getNewsArticle,
  readNewsEvent,
  readNewsSummary,
  translateArticleOnce,
  translateArticleStream,
  translateEventOnce
} = vi.hoisted(() => ({
  getEvent: vi.fn(),
  getNewsArticle: vi.fn(),
  readNewsEvent: vi.fn(),
  readNewsSummary: vi.fn(),
  translateArticleOnce: vi.fn(),
  translateArticleStream: vi.fn(),
  translateEventOnce: vi.fn()
}))

vi.mock('./ai-events', () => ({
  getEvent,
  validEventSlug: (slug: string) => slug.length <= 200 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)
}))
vi.mock('./news-event-repository', () => ({
  listNewsEvents: vi.fn(),
  readNewsEvent,
  readNewsEventTimelines: vi.fn()
}))
vi.mock('./news-summary-cache', () => ({ readNewsSummary }))
vi.mock('./signal-article', () => ({ getNewsArticle }))
vi.mock('./article-translation', () => ({
  translateArticleOnce,
  translateArticleStream,
  translateEventOnce,
  TranslationBusyError: class TranslationBusyError extends Error {}
}))

const id = '550e8400-e29b-41d4-a716-446655440000'

beforeEach(() => {
  vi.clearAllMocks()
  getNewsArticle.mockResolvedValue({ id })
  getEvent.mockResolvedValue({ id, slug: 'openai-launches-gpt-5' })
  translateArticleOnce.mockResolvedValue({
    title: '中文标题',
    contentHtml: '<p>中文正文</p>',
    summary: null
  })
  translateEventOnce.mockResolvedValue({
    title: 'OpenAI 发布 GPT-5',
    summary: 'OpenAI 发布了新的旗舰模型。'
  })
})

describe('Hono translation RPC', () => {
  it('validates input before loading an article', async () => {
    const response = await app.request('/api/articles/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: 'bad', source: 'openai' })
    })
    expect(response.status).toBe(400)
    expect(getNewsArticle).not.toHaveBeenCalled()
  })

  it('loads the server-owned article and returns its translation', async () => {
    const response = await app.request('/api/articles/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, source: 'openai' })
    })
    expect(response.status).toBe(200)
    expect(getNewsArticle).toHaveBeenCalledWith(id, 'openai')
    expect(await response.json()).toEqual({
      translation: { title: '中文标题', contentHtml: '<p>中文正文</p>', summary: null }
    })
  })

  it('streams NDJSON translation when accept includes application/x-ndjson', async () => {
    translateArticleStream.mockResolvedValue(
      new Response('{"type":"title","title":"中文标题","total":1}\n', {
        headers: { 'content-type': 'application/x-ndjson; charset=utf-8' }
      })
    )
    const response = await app.request('/api/articles/translate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/x-ndjson'
      },
      body: JSON.stringify({ id, source: 'openai' })
    })
    expect(response.status).toBe(200)
    expect(translateArticleStream).toHaveBeenCalledTimes(1)
    expect(translateArticleOnce).not.toHaveBeenCalled()
    expect(response.headers.get('content-type')).toContain('application/x-ndjson')
  })

  it('returns a typed not-found response', async () => {
    getNewsArticle.mockResolvedValue(null)
    const response = await app.request('/api/articles/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, source: 'openai' })
    })
    expect(response.status).toBe(404)
    expect(await response.json()).toEqual({ error: '文章不存在' })
  })

  it('validates an event slug before loading the event', async () => {
    const response = await app.request('/api/events/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slug: '../private' })
    })
    expect(response.status).toBe(400)
    expect(getEvent).not.toHaveBeenCalled()
  })
})

describe('News event timeline RPC', () => {
  const eventId = '660e8400-e29b-41d4-a716-446655440000'

  it('rejects invalid event UUIDs', async () => {
    const response = await app.request('/api/news/events/not-a-uuid')
    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ error: 'invalid_event' })
    expect(readNewsEvent).not.toHaveBeenCalled()
  })

  it('returns 404 when no event timeline exists', async () => {
    readNewsEvent.mockResolvedValueOnce([])
    const response = await app.request(`/api/news/events/${eventId}`)
    expect(response.status).toBe(404)
    expect(await response.json()).toEqual({ error: 'not_found' })
  })

  it('returns chronological timeline entries for a valid event', async () => {
    const entries = [
      {
        title: '初始事件标题',
        id: 'node-1',
        fact: '首批披露进展',
        reported_at: '2026-12-01T08:00:00.000Z',
        source: 'xinhua',
        evidence_id: 'ev-1',
        article_id: id,
        article: '新华社首篇报道',
        url: 'https://example.com/1',
        quote: '首批披露进展'
      }
    ]
    readNewsEvent.mockResolvedValueOnce(entries)
    const response = await app.request(`/api/news/events/${eventId}`)
    expect(response.status).toBe(200)
    expect(readNewsEvent).toHaveBeenCalledWith(eventId)
    expect(await response.json()).toEqual({
      id: eventId,
      title: '初始事件标题',
      entries
    })
  })
})

describe('News auto summary RPC', () => {
  it('reads zh-CN summary by default when locale query is omitted', async () => {
    const summary = { overview: '概述', keyPoints: ['一', '二', '三'], basis: 'content' }
    readNewsSummary.mockResolvedValueOnce(summary)
    const response = await app.request(`/api/news/summary/${id}`)
    expect(response.status).toBe(200)
    expect(readNewsSummary).toHaveBeenCalledWith(id, 'zh-CN')
    expect(await response.json()).toEqual({ summary })
  })

  it('passes locale=en to readNewsSummary when requested', async () => {
    const summary = { overview: 'Overview', keyPoints: ['1', '2', '3'], basis: 'content' }
    readNewsSummary.mockResolvedValueOnce(summary)
    const response = await app.request(`/api/news/summary/${id}?locale=en`)
    expect(response.status).toBe(200)
    expect(readNewsSummary).toHaveBeenCalledWith(id, 'en')
    expect(await response.json()).toEqual({ summary })
  })

  it('rejects unsupported locale query parameters', async () => {
    const response = await app.request(`/api/news/summary/${id}?locale=fr`)
    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ error: 'invalid_locale' })
    expect(readNewsSummary).not.toHaveBeenCalled()
  })
})
