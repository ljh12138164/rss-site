import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AiEvent } from './ai-events'
import { splitHtmlBlocks } from './article-bilingual'
import {
  resetTranslationEndpointCooldownsForTest,
  TranslationBusyError,
  type TranslationStreamEvent,
  translateArticle,
  translateArticleOnce,
  translateArticleStream,
  translateEventOnce
} from './article-translation'
import type { SignalArticle } from './signal-article'

const cache = vi.hoisted(() => new Map<string, string>())
vi.mock('./redis-cache', async (importOriginal) => {
  const original = await importOriginal<typeof import('./redis-cache')>()
  return {
    ...original,
    readResultCache: async (key: string, validate: (value: unknown) => boolean) => {
      const value = JSON.parse(cache.get(key) ?? 'null')
      return validate(value) ? value : null
    },
    writeResultCache: async (key: string, value: unknown) => {
      cache.set(key, JSON.stringify(value))
    }
  }
})

const translateText = vi.hoisted(() => vi.fn(async (text: string) => `中文：${text}`))

const envKeys = [
  'TRANSLATION_LLM_URL',
  'TRANSLATION_LLM_MODEL',
  'TRANSLATION_LLM_API_KEY',
  'TRANSLATION_FALLBACK_URL',
  'TRANSLATION_FALLBACK_TOKEN',
  'TRANSLATION_FALLBACK_MODEL',
  'GEMINI_EDGE_URL',
  'GATEWAY_TOKEN'
] as const
let savedEnv: Record<string, string | undefined> = {}

beforeEach(() => {
  cache.clear()
  resetTranslationEndpointCooldownsForTest()
  translateText.mockReset()
  translateText.mockImplementation(async (text: string) => `中文：${text}`)
  savedEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]))
  for (const key of envKeys) delete process.env[key]
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_input: string | URL | Request, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? '{}')) as {
        messages?: Array<{ role: string; content: string }>
      }
      const userText = body.messages?.at(-1)?.content ?? ''
      const content = await translateText(userText)
      return Response.json({ choices: [{ message: { content } }] })
    })
  )
})

afterEach(() => {
  vi.unstubAllGlobals()
  for (const key of envKeys) {
    const value = savedEnv[key]
    if (value === undefined) delete process.env[key]
    else process.env[key] = value
  }
})

const article: SignalArticle = {
  id: '550e8400-e29b-41d4-a716-446655440000',
  source: 'github-blog',
  sourceKey: 'one',
  title: 'A practical guide to building reliable software systems',
  url: 'https://example.com/posts/one',
  summary: 'This guide explains how to keep a service reliable in production.',
  contentHtml: '<p>Read the <strong>complete guide</strong>.</p><script>bad()</script>',
  author: null,
  publishedAt: null,
  firstSeenAt: new Date('2026-01-01T00:00:00Z'),
  lastSeenAt: new Date('2026-01-01T00:00:00Z')
}

const event: AiEvent = {
  id: '550e8400-e29b-41d4-a716-446655440001',
  slug: 'openai-launches-gpt-5',
  title: 'OpenAI launches a new flagship model',
  summary: 'The company announced a faster model with stronger reasoning capabilities.',
  occurred_at: '2026-01-01T00:00:00Z',
  first_published_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z'
}

describe('article translation', () => {
  it('reuses article translation across sequential requests', async () => {
    const first = await translateArticleOnce(article, 'technology')
    translateText.mockClear()
    expect(await translateArticleOnce(article, 'technology')).toEqual(first)
    expect(translateText).not.toHaveBeenCalled()
  })

  it.each([
    { title: 'An updated guide to building reliable software systems' },
    { contentHtml: '<p>This is revised article content for readers.</p>' }
  ])('does not reuse stale translations after article input changes: %j', async (changes) => {
    await translateArticleOnce(article, 'technology')
    translateText.mockClear()
    await translateArticleOnce({ ...article, ...changes }, 'technology')
    expect(translateText).toHaveBeenCalledTimes(2)
  })

  it('returns cache hits while new translations are at capacity', async () => {
    const cached = await translateEventOnce(event)
    translateText.mockClear()
    let releaseFirst!: (value: string) => void
    let releaseSecond!: (value: string) => void
    translateText
      .mockImplementationOnce(
        () =>
          new Promise<string>((resolve) => {
            releaseFirst = resolve
          })
      )
      .mockImplementationOnce(
        () =>
          new Promise<string>((resolve) => {
            releaseSecond = resolve
          })
      )
    const first = translateArticleOnce(article, 'technology')
    const second = translateArticleOnce({ ...article, id: 'second' }, 'technology')
    try {
      await vi.waitFor(() => expect(translateText).toHaveBeenCalledTimes(2))
      await expect(
        translateArticleOnce({ ...article, id: 'third' }, 'technology')
      ).rejects.toBeInstanceOf(TranslationBusyError)
      expect(await translateEventOnce(event)).toEqual(cached)
    } finally {
      releaseFirst('第一篇译文')
      releaseSecond('第二篇译文')
      await Promise.all([first, second])
    }
  })

  it('does not cache failed translations and permits retry', async () => {
    translateText.mockRejectedValueOnce(new Error('translation failed'))
    await expect(translateArticleOnce(article, 'technology')).rejects.toThrow('translation failed')
    expect(cache.size).toBe(0)
    expect((await translateArticleOnce(article, 'technology')).title).toBe(`中文：${article.title}`)
  })

  it('sanitizes source and translated HTML around the translator', async () => {
    const translate = vi.fn(async (text: string, html = false) =>
      html
        ? text.replace('Read the', '阅读').replace('complete guide', '完整指南')
        : `中文：${text}`
    )
    const result = await translateArticle(article, 'technology', translate)

    expect(translate).toHaveBeenNthCalledWith(1, article.title)
    expect(translate).toHaveBeenNthCalledWith(
      2,
      '<p>Read the <strong>complete guide</strong>.</p>',
      true
    )
    expect(result.title).toContain('中文：')
    expect(result.contentHtml).toBe('<p>阅读 <strong>完整指南</strong>.</p>')
    expect(result.summary).toBeNull()
  })

  it('rejects non-English articles before translation', async () => {
    const translate = vi.fn()
    await expect(
      translateArticle(
        { ...article, title: '中文标题', contentHtml: '<p>中文正文内容</p>' },
        'ai',
        translate
      )
    ).rejects.toThrow('ARTICLE_NOT_ENGLISH')
    expect(translate).not.toHaveBeenCalled()
  })

  it('splits nested HTML blocks and unwraps a single outer div wrapper', () => {
    expect(
      splitHtmlBlocks(
        '<div><div><p>First <strong>nested</strong> block.</p></div><ul><li>One<ul><li>Sub</li></ul></li></ul><hr /><pre><code>const x = 1;</code></pre></div>'
      )
    ).toEqual([
      '<div><p>First <strong>nested</strong> block.</p></div>',
      '<ul><li>One<ul><li>Sub</li></ul></li></ul>',
      '<hr />',
      '<pre><code>const x = 1;</code></pre>'
    ])
  })

  it('streams title and blocks incrementally, skips non-translatable blocks, and caches the final result', async () => {
    const multiBlockArticle: SignalArticle = {
      ...article,
      contentHtml:
        '<p>First English paragraph.</p><pre><code>console.log("skip me")</code></pre><p>12345</p><p>Second English paragraph.</p>'
    }
    const response = await translateArticleStream(multiBlockArticle, 'technology')
    expect(response.headers.get('content-type')).toContain('application/x-ndjson')
    const lines = (await response.text())
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line) as TranslationStreamEvent)

    expect(lines.map((item) => item.type)).toEqual([
      'title',
      'block',
      'block',
      'block',
      'block',
      'done'
    ])
    // Title + 2 English <p> blocks translated; <pre> and numeric-only <p> skipped.
    expect(translateText).toHaveBeenCalledTimes(3)
    expect(lines.at(-1)).toMatchObject({
      type: 'done',
      translation: {
        title: `中文：${multiBlockArticle.title}`,
        contentHtml:
          '中文：<p>First English paragraph.</p><pre><code>console.log("skip me")</code></pre><p>12345</p>中文：<p>Second English paragraph.</p>',
        summary: null
      }
    })

    // Subsequent stream request hits Redis cache immediately with a single done event.
    translateText.mockClear()
    const cachedResponse = await translateArticleStream(multiBlockArticle, 'technology')
    const cachedLines = (await cachedResponse.text())
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line) as TranslationStreamEvent)
    expect(cachedLines).toHaveLength(1)
    expect(cachedLines[0].type).toBe('done')
    expect(translateText).not.toHaveBeenCalled()
  })

  it('shares in-flight streaming progress across concurrent requests and enforces pre-stream errors', async () => {
    await expect(
      translateArticleStream(
        { ...article, title: '中文标题', contentHtml: '<p>中文正文内容</p>' },
        'ai'
      )
    ).rejects.toThrow('ARTICLE_NOT_ENGLISH')

    let releaseTitle!: (value: string) => void
    let releaseBody!: (value: string) => void
    translateText
      .mockImplementationOnce(
        () =>
          new Promise<string>((resolve) => {
            releaseTitle = resolve
          })
      )
      .mockImplementationOnce(
        () =>
          new Promise<string>((resolve) => {
            releaseBody = resolve
          })
      )

    const streamA = await translateArticleStream(article, 'technology')
    const streamB = await translateArticleStream(article, 'technology')
    const other = await translateArticleStream({ ...article, id: 'second' }, 'technology').catch(
      (e) => e
    )
    expect(other).not.toBeInstanceOf(TranslationBusyError)

    await expect(
      translateArticleStream({ ...article, id: 'third' }, 'technology')
    ).rejects.toBeInstanceOf(TranslationBusyError)

    releaseTitle('共享标题')
    await vi.waitFor(() => expect(translateText).toHaveBeenCalled())
    releaseBody('<p>共享正文</p>')

    const textA = await streamA.text()
    const textB = await streamB.text()
    expect(textA).toBe(textB)
    expect(textA).toContain('"type":"done"')
  })

  it('prefers Mac local LLM and falls back to Gemini Edge proxy when Mac is unavailable', async () => {
    process.env.TRANSLATION_LLM_URL = 'https://mac.invalid/v1'
    process.env.GEMINI_EDGE_URL = 'https://gateway.invalid'
    process.env.GATEWAY_TOKEN = 'test-token'

    const calls: Array<{ url: string; model: string; auth: string | null }> = []
    let macDown = false
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
        const url = String(input)
        const body = JSON.parse(String(init?.body ?? '{}')) as {
          model: string
          messages: Array<{ content: string }>
        }
        const headers = new Headers(init?.headers)
        calls.push({ url, model: body.model, auth: headers.get('authorization') })
        if (url.startsWith('https://mac.invalid/') && macDown) {
          return new Response('unavailable', { status: 503 })
        }
        const text = body.messages.at(-1)?.content ?? ''
        return Response.json({
          choices: [{ message: { content: `\`\`\`html\n译文：${text}\n\`\`\`` } }]
        })
      })
    )

    // 1. Mac healthy -> calls Mac only, strips markdown fences on HTML block
    const first = await translateArticleOnce(article, 'technology')
    expect(first.title).toContain('译文：')
    expect(calls.every((call) => call.url === 'https://mac.invalid/v1/chat/completions')).toBe(true)
    expect(calls[0]?.model).toBe('MiniCPM5-15B-A2.5B')

    // 2. Mac down -> falls back to Gemini gateway and cools down Mac for subsequent block
    calls.length = 0
    cache.clear()
    macDown = true
    const second = await translateArticleOnce(article, 'technology')
    expect(second.title).toContain('译文：')
    expect(calls.map((c) => [c.url, c.model, c.auth])).toEqual([
      ['https://mac.invalid/v1/chat/completions', 'MiniCPM5-15B-A2.5B', null],
      ['https://gateway.invalid/v1/chat/completions', 'gemma-4-26b-a4b-it', 'Bearer test-token'],
      ['https://gateway.invalid/v1/chat/completions', 'gemma-4-26b-a4b-it', 'Bearer test-token']
    ])
  })
})
