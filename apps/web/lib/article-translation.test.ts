import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AiEvent } from './ai-events'
import { splitHtmlBlocks } from './article-bilingual'
import * as articleContent from './article-content'
import {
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

const mtranConfigs = vi.hoisted(() => [] as unknown[])
const initMTranMock = vi.hoisted(() => vi.fn(async () => undefined))
const downloadModelMock = vi.hoisted(() => vi.fn(async () => undefined))
const closeEngineMock = vi.hoisted(() => vi.fn(async () => undefined))
const translateText = vi.hoisted(() => vi.fn(async (text: string) => `中文：${text}`))
vi.mock('mtranserver', () => ({
  MTran: class {
    constructor(config?: unknown) {
      mtranConfigs.push(config)
    }
    init = initMTranMock
    downloadModel = downloadModelMock
    close = closeEngineMock
    translate = (_from: string, _to: string, text: string) => translateText(text)
  }
}))

beforeEach(() => {
  cache.clear()
  initMTranMock.mockClear()
  downloadModelMock.mockClear()
  closeEngineMock.mockReset()
  mtranConfigs.length = 0
  translateText.mockClear()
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
  it('reuses streaming preflight HTML and still sanitizes translated blocks', async () => {
    const render = vi.spyOn(articleContent, 'renderArticleContent')
    translateText
      .mockImplementationOnce(async () => '中文标题')
      .mockImplementationOnce(async () => {
        return '<p>中文正文</p><script>unsafe output</script>'
      })
    try {
      const response = await translateArticleStream(article, 'technology')
      const events = (await response.text())
        .trim()
        .split('\n')
        .map((line) => JSON.parse(line) as TranslationStreamEvent)
      expect(render.mock.calls.filter(([html]) => html === article.contentHtml)).toHaveLength(1)
      expect(render).toHaveBeenCalledWith(
        '<p>中文正文</p><script>unsafe output</script>',
        article.url,
        'technology'
      )
      expect(events.find((event) => event.type === 'block')).toMatchObject({
        html: '<p>中文正文</p>'
      })
    } finally {
      render.mockRestore()
    }
  })

  it('reuses empty preflight HTML when translation falls back to the summary', async () => {
    const render = vi.spyOn(articleContent, 'renderArticleContent')
    const summaryOnly = { ...article, contentHtml: '<script>ignored</script>' }
    try {
      const response = await translateArticleStream(summaryOnly, 'technology')
      const events = (await response.text())
        .trim()
        .split('\n')
        .map((line) => JSON.parse(line) as TranslationStreamEvent)
      expect(render.mock.calls.filter(([html]) => html === summaryOnly.contentHtml)).toHaveLength(1)
      expect(events.find((event) => event.type === 'done')).toMatchObject({
        translation: { contentHtml: null, summary: `中文：${article.summary}` }
      })
    } finally {
      render.mockRestore()
    }
  })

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

  it('prepares one source and encodes each live event once, replaying progress for late subscribers', async () => {
    const render = vi.spyOn(articleContent, 'renderArticleContent')
    const encode = vi.spyOn(TextEncoder.prototype, 'encode')
    const title = Promise.withResolvers<string>()
    const body = Promise.withResolvers<string>()
    const aborted = new AbortController()
    translateText
      .mockImplementationOnce(() => title.promise)
      .mockImplementationOnce(() => body.promise)
    try {
      const [first, second, disconnected] = await Promise.all([
        translateArticleStream(article, 'technology'),
        translateArticleStream(article, 'technology'),
        translateArticleStream(article, 'technology', aborted.signal)
      ])
      const receiveFirst = first.text()
      const secondBody = second.body
      if (!secondBody) throw new Error('Expected streaming response')
      const firstChunkReader = secondBody.getReader()
      title.resolve('共享标题')
      const firstChunk = await firstChunkReader.read()
      expect(new TextDecoder().decode(firstChunk.value)).toContain('"type":"title"')
      aborted.abort()
      const late = await translateArticleStream(article, 'technology')
      body.resolve('<p>共享正文</p>')

      const [complete, replayed, abortedBeforeCompletion] = await Promise.all([
        receiveFirst,
        late.text(),
        disconnected.text()
      ])
      const eventTypes = encode.mock.calls.flatMap(([payload]) => {
        const type = /^{"type":"(title|block|done)"/.exec(payload ?? '')?.[1]
        return type ? [type] : []
      })
      expect(eventTypes).toEqual(['title', 'title', 'block', 'done'])
      expect(render.mock.calls.filter(([html]) => html === article.contentHtml)).toHaveLength(1)
      expect(translateText).toHaveBeenCalledTimes(2)
      expect(replayed).toBe(complete)
      expect(abortedBeforeCompletion).toBe(`${complete.split('\n')[0]}\n`)
      const decoder = new TextDecoder()
      let secondText = decoder.decode(firstChunk.value)
      for (
        let chunk = await firstChunkReader.read();
        !chunk.done;
        chunk = await firstChunkReader.read()
      ) {
        secondText += decoder.decode(chunk.value)
      }
      expect(secondText).toBe(complete)
    } finally {
      title.resolve('共享标题')
      body.resolve('<p>共享正文</p>')
      render.mockRestore()
      encode.mockRestore()
    }
  })

  it('does not publish a JSON job that failed preflight for a later stream to join', async () => {
    const nonEnglish = { ...article, title: '中文标题', contentHtml: '<p>中文正文内容</p>' }
    const render = vi.spyOn(articleContent, 'renderArticleContent')
    try {
      await expect(translateArticleOnce(nonEnglish, 'ai')).rejects.toThrow('ARTICLE_NOT_ENGLISH')
      await expect(translateArticleStream(nonEnglish, 'ai')).rejects.toThrow('ARTICLE_NOT_ENGLISH')
      expect(render.mock.calls.filter(([html]) => html === nonEnglish.contentHtml)).toHaveLength(2)
      expect(translateText).not.toHaveBeenCalled()
    } finally {
      render.mockRestore()
    }
  })

  it('emits a stream error event without triggering unhandledRejection when translation fails', async () => {
    const unhandled: unknown[] = []
    const onUnhandled = (reason: unknown) => {
      unhandled.push(reason)
    }
    process.on('unhandledRejection', onUnhandled)
    try {
      translateText.mockRejectedValueOnce(new Error('mtran failure'))
      const response = await translateArticleStream(article, 'technology')
      const lines = (await response.text())
        .trim()
        .split('\n')
        .map((line) => JSON.parse(line) as TranslationStreamEvent)
      await new Promise((resolve) => setTimeout(resolve, 0))
      expect(lines).toEqual([{ type: 'error', error: '暂时无法翻译，请稍后重试' }])
      expect(unhandled).toEqual([])
    } finally {
      process.off('unhandledRejection', onUnhandled)
    }
  })

  it('uses high-performance MTran settings and skips downloadModel when cached models exist', async () => {
    const tempDir = await mkdtemp(path.join(os.tmpdir(), 'rss-mtran-'))
    const configDir = path.join(tempDir, 'config')
    const modelDir = path.join(tempDir, 'models')
    const prevConfigDir = process.env.MT_CONFIG_DIR
    const prevModelDir = process.env.MT_MODEL_DIR
    const prevOffline = process.env.MT_OFFLINE
    const prevCacheSize = process.env.MT_CACHE_SIZE

    try {
      await mkdir(configDir, { recursive: true })
      await mkdir(path.join(modelDir, 'en_zh'), { recursive: true })
      await writeFile(path.join(configDir, 'records.json'), '{"data":[]}')
      await writeFile(path.join(modelDir, 'en_zh', 'model.bin'), 'stub')

      process.env.MT_CONFIG_DIR = configDir
      process.env.MT_MODEL_DIR = modelDir
      delete process.env.MT_OFFLINE
      delete process.env.MT_CACHE_SIZE

      vi.resetModules()
      const fresh = await import('./article-translation')
      await fresh.translateEventOnce(event)

      expect(process.env.MT_CACHE_SIZE).toBe('2048')
      expect(mtranConfigs.at(-1)).toEqual({
        configDir,
        modelDir,
        enableOfflineMode: true,
        cacheSize: 2048,
        checkUpdate: false,
        fullwidthZhPunctuation: false,
        logConsole: false,
        logToFile: false,
        maxSentenceLength: 2048,
        workerIdleTimeout: 604800
      })
      expect(downloadModelMock).not.toHaveBeenCalled()
    } finally {
      if (prevConfigDir === undefined) delete process.env.MT_CONFIG_DIR
      else process.env.MT_CONFIG_DIR = prevConfigDir
      if (prevModelDir === undefined) delete process.env.MT_MODEL_DIR
      else process.env.MT_MODEL_DIR = prevModelDir
      if (prevOffline === undefined) delete process.env.MT_OFFLINE
      else process.env.MT_OFFLINE = prevOffline
      if (prevCacheSize === undefined) delete process.env.MT_CACHE_SIZE
      else process.env.MT_CACHE_SIZE = prevCacheSize
      await rm(tempDir, { recursive: true, force: true })
    }
  })
})

describe('translation engine idle lifecycle', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubEnv('MT_OFFLINE', 'true')
    vi.resetModules()
  })

  afterEach(() => {
    vi.clearAllTimers()
    vi.useRealTimers()
    vi.unstubAllEnvs()
  })

  it('releases the engine after 10 idle minutes and reuses the initialized wrapper', async () => {
    vi.stubEnv('RSS_TRANSLATION_ENGINE_IDLE_SECONDS', '600')
    const fresh = await import('./article-translation')
    const first = await fresh.translateEventOnce(event)
    await vi.advanceTimersByTimeAsync(599_999)
    expect(closeEngineMock).not.toHaveBeenCalled()

    // A cache hit does not keep the model resident.
    expect(await fresh.translateEventOnce(event)).toEqual(first)
    await vi.advanceTimersByTimeAsync(1)
    expect(closeEngineMock).toHaveBeenCalledTimes(1)
    expect(mtranConfigs).toHaveLength(1)

    translateText.mockClear()
    await fresh.translateArticleOnce(article, 'technology')
    expect(translateText).toHaveBeenCalled()
    expect(mtranConfigs).toHaveLength(1)
  })

  it('does not close until the last concurrent translation finishes plus the full idle interval', async () => {
    vi.stubEnv('RSS_TRANSLATION_ENGINE_IDLE_SECONDS', '1')
    const fresh = await import('./article-translation')
    let finishTranslation!: (value: string) => void
    let markTranslationStarted!: () => void
    const translationStarted = new Promise<void>((resolve) => {
      markTranslationStarted = resolve
    })
    translateText.mockImplementationOnce(
      () =>
        new Promise<string>((resolve) => {
          finishTranslation = resolve
          markTranslationStarted()
        })
    )

    const pending = fresh.translateEventOnce(event)
    await translationStarted
    await fresh.translateArticleOnce(article, 'technology')
    await vi.advanceTimersByTimeAsync(2000)
    expect(closeEngineMock).not.toHaveBeenCalled()
    expect(mtranConfigs).toHaveLength(1)

    finishTranslation('中文：新事件')
    await pending
    await vi.advanceTimersByTimeAsync(999)
    expect(closeEngineMock).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(closeEngineMock).toHaveBeenCalledTimes(1)
  })

  it('waits for the prior engine to close before translating again', async () => {
    vi.stubEnv('RSS_TRANSLATION_ENGINE_IDLE_SECONDS', '1')
    const fresh = await import('./article-translation')
    let finishClose!: () => void
    closeEngineMock.mockImplementationOnce(
      () =>
        new Promise<undefined>((resolve) => {
          finishClose = () => resolve(undefined)
        })
    )

    await fresh.translateEventOnce(event)
    await vi.advanceTimersByTimeAsync(1000)
    expect(closeEngineMock).toHaveBeenCalledTimes(1)
    translateText.mockClear()

    const pending = fresh.translateArticleOnce(article, 'technology')
    await vi.advanceTimersByTimeAsync(0)
    expect(mtranConfigs).toHaveLength(1)
    expect(translateText).not.toHaveBeenCalled()

    finishClose()
    await pending
    expect(mtranConfigs).toHaveLength(1)
    expect(translateText).toHaveBeenCalled()
  })

  it('does not reinitialize or pre-download the model after repeated idle cycles in online mode', async () => {
    vi.stubEnv('MT_OFFLINE', 'false')
    vi.stubEnv('RSS_TRANSLATION_ENGINE_IDLE_SECONDS', '1')
    const fresh = await import('./article-translation')

    for (const title of [
      'The team announced its first software release',
      'The team released a major software update',
      'The company launched a new software project'
    ]) {
      const result = await fresh.translateEventOnce({ ...event, title })
      expect(result.title).toBe(`中文：${title}`)
      await vi.advanceTimersByTimeAsync(1000)
    }

    expect(mtranConfigs).toHaveLength(1)
    expect(initMTranMock).toHaveBeenCalledTimes(1)
    expect(downloadModelMock).toHaveBeenCalledExactlyOnceWith('en', 'zh')
    expect(closeEngineMock).toHaveBeenCalledTimes(3)
  })

  it.each([undefined, '0', '-1', '604801', 'invalid'])(
    'keeps the engine warm with idle override %s',
    async (idleOverride) => {
      vi.stubEnv('RSS_TRANSLATION_ENGINE_IDLE_SECONDS', idleOverride)
      const fresh = await import('./article-translation')
      await fresh.translateEventOnce(event)
      await vi.advanceTimersByTimeAsync(600_000)
      expect(closeEngineMock).not.toHaveBeenCalled()
    }
  )
})
