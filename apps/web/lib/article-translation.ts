import { access, readdir } from 'node:fs/promises'
import path from 'node:path'
import type { MTran } from 'mtranserver'
import type { AiEvent } from './ai-events'
import { splitHtmlBlocks } from './article-bilingual'
import { renderArticleContent } from './article-content'
import { looksLikeEnglish } from './article-language'
import { createResultCacheKey, readResultCache, writeResultCache } from './redis-cache'
import type { SignalArticle } from './signal-article'

export interface ArticleTranslation {
  title: string
  contentHtml: string | null
  summary: string | null
}

export interface EventTranslation {
  title: string
  summary: string
}

export type TranslationStreamEvent =
  | { type: 'title'; title: string; total: number }
  | { type: 'block'; index: number; html: string; completed: number; total: number }
  | { type: 'summary'; summary: string }
  | { type: 'done'; translation: ArticleTranslation }
  | { type: 'error'; error: string }

type Translate = (text: string, html?: boolean) => Promise<string>
type TranslationStreamListener = (event: TranslationStreamEvent, payload?: Uint8Array) => void

const streamEncoder = new TextEncoder()

function encodeStreamEvent(event: TranslationStreamEvent) {
  return streamEncoder.encode(`${JSON.stringify(event)}\n`)
}

interface InFlightArticleTranslation {
  promise: Promise<ArticleTranslation>
  events: TranslationStreamEvent[]
  listeners: Set<TranslationStreamListener>
}

let mtranPromise: Promise<MTran> | undefined
let engineClosing: Promise<void> | undefined
let engineIdleTimer: ReturnType<typeof setTimeout> | undefined
let activeEngineTranslations = 0
const packageEngineIdleSeconds = 604800
const configuredEngineIdleSeconds = readEngineIdleSeconds()
const translationsInFlight = new Map<string, Promise<unknown>>()
const articleStreamsInFlight = new Map<string, InFlightArticleTranslation>()
const maxDistinctTranslations = 2

function modelPath(name: 'config' | 'models') {
  return path.join(process.cwd(), '.mtran', name)
}

async function hasCachedModel(configDir: string, modelDir: string) {
  try {
    await access(path.join(configDir, 'records.json'))
    const files = await readdir(path.join(modelDir, 'en_zh'))
    return files.length > 0
  } catch {
    return false
  }
}

async function getMTran() {
  if (!mtranPromise) {
    mtranPromise = (async () => {
      const configDir = process.env.MT_CONFIG_DIR ?? modelPath('config')
      const modelDir = process.env.MT_MODEL_DIR ?? modelPath('models')
      const enableOfflineMode =
        process.env.MT_OFFLINE === 'true'
          ? true
          : process.env.MT_OFFLINE === 'false'
            ? false
            : await hasCachedModel(configDir, modelDir)
      // mtranserver captures cacheSize when its module-level LRUCache initializes at import time.
      process.env.MT_CACHE_SIZE ??= '2048'
      const { MTran } = await import('mtranserver')
      const engine = new MTran({
        configDir,
        modelDir,
        enableOfflineMode,
        cacheSize: 2048,
        checkUpdate: false,
        fullwidthZhPunctuation: false,
        logConsole: false,
        logToFile: false,
        maxSentenceLength: 2048,
        // MTran 4.0.33 starts its own timer before translation, without tracking active calls.
        // Leave it as a long fallback; the shorter application timer is based on actual idleness.
        workerIdleTimeout: packageEngineIdleSeconds
      })
      try {
        await engine.init()
        if (!enableOfflineMode) {
          await engine.downloadModel('en', 'zh')
        }
        return engine
      } catch (error) {
        await engine.close().catch(() => undefined)
        throw error
      }
    })().catch((error) => {
      mtranPromise = undefined
      throw error
    })
  }
  return mtranPromise
}

function readEngineIdleSeconds() {
  const value = process.env.RSS_TRANSLATION_ENGINE_IDLE_SECONDS?.trim()
  if (!value || !/^\d+$/.test(value)) return 0
  const seconds = Number(value)
  return seconds <= packageEngineIdleSeconds ? seconds : 0
}

function scheduleIdleEngineClose() {
  const initializedMTran = mtranPromise
  if (activeEngineTranslations !== 0 || !initializedMTran) return

  engineIdleTimer = setTimeout(() => {
    engineIdleTimer = undefined
    // In MTran 4.0.33, close() releases native engines, not initialized model metadata.
    // Keep the wrapper so online mode does not fetch model records again on the next request.
    engineClosing = initializedMTran
      .then((mtran) => mtran.close())
      .catch((error) => console.warn('Failed to close idle translation engine', error))
  }, configuredEngineIdleSeconds * 1000)
  engineIdleTimer.unref()
}

async function translateWithMTran(text: string, html = false) {
  // Keep the production hot path when application-managed idle release is not enabled.
  if (!configuredEngineIdleSeconds) {
    const mtran = await getMTran()
    return mtran.translate('en', 'zh', text, html)
  }
  clearTimeout(engineIdleTimer)
  engineIdleTimer = undefined
  activeEngineTranslations++
  try {
    await engineClosing
    const engine = await getMTran()
    return await engine.translate('en', 'zh', text, html)
  } finally {
    activeEngineTranslations--
    scheduleIdleEngineClose()
  }
}

function shouldTranslateHtmlBlock(block: string) {
  if (/^<(?:pre|math)\b/i.test(block)) return false
  const plainText = block.replace(/<[^>]*>/g, '').trim()
  return /[A-Za-z]/.test(plainText)
}

function prepareArticleTranslation(article: SignalArticle, section: string) {
  const contentHtml = article.contentHtml
    ? renderArticleContent(article.contentHtml, article.url, section)
    : ''
  const sourceText = `${article.title}\n${contentHtml || article.summary || ''}`
  if (!looksLikeEnglish(sourceText)) throw new Error('ARTICLE_NOT_ENGLISH')
  return contentHtml
}

export async function translateArticle(
  article: SignalArticle,
  section: string,
  translate: Translate = translateWithMTran,
  onEvent?: (event: TranslationStreamEvent) => void
): Promise<ArticleTranslation> {
  return translatePreparedArticle(
    article,
    section,
    prepareArticleTranslation(article, section),
    translate,
    onEvent
  )
}

async function translatePreparedArticle(
  article: SignalArticle,
  section: string,
  contentHtml: string,
  translate: Translate,
  onEvent?: (event: TranslationStreamEvent) => void
): Promise<ArticleTranslation> {
  const blocks = contentHtml ? splitHtmlBlocks(contentHtml) : []
  const title = (await translate(article.title)).trim() || article.title
  onEvent?.({ type: 'title', title, total: blocks.length })

  let finalContentHtml: string | null = null
  if (blocks.length > 0) {
    const translatedBlocks: string[] = []
    for (let i = 0; i < blocks.length; i++) {
      const block = blocks[i]
      let sanitizedBlock = block
      if (shouldTranslateHtmlBlock(block)) {
        const translatedBlock = await translate(block, true)
        sanitizedBlock = renderArticleContent(translatedBlock, article.url, section) || block
      }
      translatedBlocks.push(sanitizedBlock)
      onEvent?.({
        type: 'block',
        index: i,
        html: sanitizedBlock,
        completed: i + 1,
        total: blocks.length
      })
    }
    finalContentHtml = translatedBlocks.join('') || null
  }

  let translatedSummary: string | null = null
  if (!contentHtml && article.summary) {
    const summaryText = (await translate(article.summary)).trim()
    if (summaryText) {
      translatedSummary = summaryText
      onEvent?.({ type: 'summary', summary: summaryText })
    }
  }

  return {
    title,
    contentHtml: finalContentHtml,
    summary: translatedSummary
  }
}

export class TranslationBusyError extends Error {}

function runTranslationOnce<T>(key: string, translate: () => Promise<T>) {
  const existing = translationsInFlight.get(key)
  if (existing) return existing as Promise<T>
  if (translationsInFlight.size >= maxDistinctTranslations) throw new TranslationBusyError()

  const task = translate().finally(() => {
    translationsInFlight.delete(key)
  })
  translationsInFlight.set(key, task)
  return task
}

function isEventTranslation(value: unknown): value is EventTranslation {
  return (
    typeof value === 'object' &&
    value !== null &&
    'title' in value &&
    typeof value.title === 'string' &&
    'summary' in value &&
    typeof value.summary === 'string'
  )
}

export function isArticleTranslation(value: unknown): value is ArticleTranslation {
  return (
    typeof value === 'object' &&
    value !== null &&
    'title' in value &&
    typeof value.title === 'string' &&
    'contentHtml' in value &&
    (value.contentHtml === null || typeof value.contentHtml === 'string') &&
    'summary' in value &&
    (value.summary === null || typeof value.summary === 'string')
  )
}

// Bump this version when the model or rendering/translation behavior changes.
const translationCacheVersion = 'mtran-4.0.33-en-zh-v1'

function articleCacheKey(article: SignalArticle, section: string) {
  return createResultCacheKey('translation:article', translationCacheVersion, [
    article.id,
    article.title,
    article.contentHtml,
    article.summary,
    article.url,
    section
  ])
}

function getOrStartArticleStream(
  key: string,
  article: SignalArticle,
  section: string,
  validateBeforeCapacity = false
) {
  const existing = articleStreamsInFlight.get(key)
  if (existing) return existing

  // The stream route validates before returning NDJSON, even when capacity is full.
  // The JSON route keeps checking capacity first, as it did before.
  const preflightHtml = validateBeforeCapacity
    ? prepareArticleTranslation(article, section)
    : undefined
  const state: InFlightArticleTranslation = {
    promise: Promise.resolve({ title: '', contentHtml: null, summary: null }),
    events: [],
    listeners: new Set()
  }

  const emit = (event: TranslationStreamEvent) => {
    state.events.push(event)
    // Keep one-subscriber encoding on its existing path. Shared HTTP chunks are read-only;
    // don't store encoded bytes alongside progress events.
    const payload = state.listeners.size > 1 ? encodeStreamEvent(event) : undefined
    for (const listener of state.listeners) {
      listener(event, payload)
    }
  }

  const translate = async (contentHtml: string) => {
    try {
      const result = await translatePreparedArticle(
        article,
        section,
        contentHtml,
        translateWithMTran,
        emit
      )
      await writeResultCache(key, result)
      emit({ type: 'done', translation: result })
      return result
    } catch (error) {
      const message =
        error instanceof Error && error.message === 'ARTICLE_NOT_ENGLISH'
          ? '当前文章不是英文内容'
          : '暂时无法翻译，请稍后重试'
      emit({ type: 'error', error: message })
      throw error
    }
  }

  // Validate synchronously before publishing the job. A failed JSON preflight must not leave
  // an invalid job behind for later stream callers to join.
  const promise = runTranslationOnce(key, () =>
    translate(preflightHtml ?? prepareArticleTranslation(article, section))
  ).finally(() => {
    articleStreamsInFlight.delete(key)
    state.events.length = 0
  })

  // Stream callers read `emit({ type: 'error' })` without awaiting `promise`; handle rejection here
  // while keeping `state.promise` rejecting for direct callers such as `translateArticleOnce`.
  void promise.catch(() => undefined)
  state.promise = promise
  articleStreamsInFlight.set(key, state)
  return state
}

const STREAM_HEADERS = {
  'content-type': 'application/x-ndjson; charset=utf-8',
  'cache-control': 'no-store',
  'x-accel-buffering': 'no'
}

export async function translateArticleOnce(article: SignalArticle, section: string) {
  const key = articleCacheKey(article, section)
  const cached = await readResultCache(key, isArticleTranslation)
  if (cached) return cached
  return getOrStartArticleStream(key, article, section).promise
}

export async function translateArticleStream(
  article: SignalArticle,
  section: string,
  signal?: AbortSignal
): Promise<Response> {
  const key = articleCacheKey(article, section)
  const cached = await readResultCache(key, isArticleTranslation)
  const encoder = new TextEncoder()

  if (cached) {
    const payload = encoder.encode(`${JSON.stringify({ type: 'done', translation: cached })}\n`)
    return new Response(payload, { headers: STREAM_HEADERS })
  }

  const job = getOrStartArticleStream(key, article, section, true)
  let listener: TranslationStreamListener | undefined
  let onAbort: (() => void) | undefined

  const cleanup = () => {
    if (listener) {
      job.listeners.delete(listener)
      listener = undefined
    }
    if (onAbort && signal) {
      signal.removeEventListener('abort', onAbort)
      onAbort = undefined
    }
  }

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      if (signal?.aborted) {
        controller.close()
        return
      }
      let closed = false
      const push: TranslationStreamListener = (event, payload) => {
        if (closed) return
        controller.enqueue(payload ?? encoder.encode(`${JSON.stringify(event)}\n`))
        if (event.type === 'done' || event.type === 'error') {
          closed = true
          cleanup()
          controller.close()
        }
      }

      for (const buffered of job.events) {
        push(buffered)
        if (closed) return
      }

      listener = push
      job.listeners.add(listener)

      if (signal) {
        onAbort = () => {
          if (closed) return
          closed = true
          cleanup()
          try {
            controller.close()
          } catch {
            // Stream may already be closed
          }
        }
        signal.addEventListener('abort', onAbort, { once: true })
      }
    },
    cancel() {
      cleanup()
    }
  })

  return new Response(stream, { headers: STREAM_HEADERS })
}

export async function translateEvent(
  event: AiEvent,
  translate: Translate = translateWithMTran
): Promise<EventTranslation> {
  if (!looksLikeEnglish(`${event.title}\n${event.summary}`)) throw new Error('EVENT_NOT_ENGLISH')

  const title = (await translate(event.title)).trim()
  const summary = (await translate(event.summary)).trim()
  return {
    title: title || event.title,
    summary: summary || event.summary
  }
}

export async function translateEventOnce(event: AiEvent) {
  const key = createResultCacheKey('translation:event', translationCacheVersion, [
    event.id,
    event.title,
    event.summary
  ])
  const cached = await readResultCache(key, isEventTranslation)
  if (cached) return cached
  return runTranslationOnce(key, async () => {
    const result = await translateEvent(event)
    await writeResultCache(key, result)
    return result
  })
}
