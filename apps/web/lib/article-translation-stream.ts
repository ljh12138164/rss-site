import type { ArticleTranslation, TranslationStreamEvent } from './article-translation'

const defaultErrorMessage = '暂时无法翻译，请稍后重试'

function isValidTranslation(value: unknown): value is ArticleTranslation {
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

function isTranslationStreamEvent(value: unknown): value is TranslationStreamEvent {
  if (!value || typeof value !== 'object' || !('type' in value)) return false
  switch (value.type) {
    case 'title':
      return (
        'title' in value &&
        typeof value.title === 'string' &&
        'total' in value &&
        typeof value.total === 'number'
      )
    case 'block':
      return (
        'index' in value &&
        typeof value.index === 'number' &&
        Number.isInteger(value.index) &&
        value.index >= 0 &&
        'html' in value &&
        typeof value.html === 'string' &&
        'completed' in value &&
        typeof value.completed === 'number' &&
        'total' in value &&
        typeof value.total === 'number'
      )
    case 'summary':
      return 'summary' in value && typeof value.summary === 'string'
    case 'done':
      return 'translation' in value && isValidTranslation(value.translation)
    case 'error':
      return 'error' in value && typeof value.error === 'string'
    default:
      return false
  }
}

export async function readArticleTranslationStream(
  response: Response,
  onProgress: (partial: ArticleTranslation, progress: { completed: number; total: number }) => void
): Promise<ArticleTranslation> {
  if (!response.ok) {
    const payload: unknown = await response.json().catch(() => null)
    throw new Error(
      payload &&
        typeof payload === 'object' &&
        'error' in payload &&
        typeof payload.error === 'string'
        ? payload.error
        : defaultErrorMessage
    )
  }

  const contentType = response.headers.get('content-type') ?? ''
  if (!contentType.includes('application/x-ndjson')) {
    const payload: unknown = await response.json().catch(() => null)
    if (
      payload &&
      typeof payload === 'object' &&
      'translation' in payload &&
      isValidTranslation(payload.translation)
    ) {
      return payload.translation
    }
    throw new Error(
      payload &&
        typeof payload === 'object' &&
        'error' in payload &&
        typeof payload.error === 'string'
        ? payload.error
        : defaultErrorMessage
    )
  }

  if (!response.body) throw new Error(defaultErrorMessage)

  const reader = response.body.getReader()
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let buffer = ''
  let bytes = 0
  let draftTitle = ''
  let draftSummary: string | null = null
  const blocks: string[] = []
  let result: ArticleTranslation | undefined

  const consume = (line: string) => {
    const parsed: unknown = JSON.parse(line)
    if (!isTranslationStreamEvent(parsed) || result) throw new Error(defaultErrorMessage)
    if (parsed.type === 'title') {
      draftTitle = parsed.title
      onProgress(
        { title: draftTitle, contentHtml: null, summary: draftSummary },
        { completed: 0, total: parsed.total }
      )
    } else if (parsed.type === 'block') {
      blocks[parsed.index] = parsed.html
      onProgress(
        { title: draftTitle, contentHtml: blocks.filter(Boolean).join(''), summary: null },
        { completed: parsed.completed, total: parsed.total }
      )
    } else if (parsed.type === 'summary') {
      draftSummary = parsed.summary
      onProgress(
        { title: draftTitle, contentHtml: null, summary: draftSummary },
        { completed: 1, total: 1 }
      )
    } else if (parsed.type === 'done') {
      result = parsed.translation
    } else if (parsed.type === 'error') {
      throw new Error(parsed.error || defaultErrorMessage)
    }
  }

  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (value) bytes += value.byteLength
      if (bytes > 4 * 1024 * 1024) throw new Error(defaultErrorMessage)
      buffer += decoder.decode(value, { stream: !done })
      let newline = buffer.indexOf('\n')
      while (newline !== -1) {
        const line = buffer.slice(0, newline)
        buffer = buffer.slice(newline + 1)
        if (line.trim()) consume(line)
        newline = buffer.indexOf('\n')
      }
      if (done) break
    }
    if (buffer.trim()) consume(buffer)
    if (!result) throw new Error(defaultErrorMessage)
    return result
  } catch (error) {
    await reader.cancel().catch(() => undefined)
    throw error instanceof Error && error.message ? error : new Error(defaultErrorMessage)
  } finally {
    reader.releaseLock()
  }
}
