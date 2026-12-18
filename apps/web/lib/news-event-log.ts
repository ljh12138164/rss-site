// Never log raw model responses, article text, SQL, connection strings or stacks.
const knownReasons = new Set([
  'news model unavailable',
  'invalid news embedding',
  'invalid news embedding norm',
  'missing news summary',
  'invalid news summary',
  'malformed news summary JSON',
  'news summary truncated at token limit',
  'missing news model answer',
  'Business database is not configured'
])

export class NewsModelHttpError extends Error {
  constructor(readonly status: number) {
    super('news model unavailable')
  }
}

export function logNewsFailure(stage: string, error: unknown) {
  let reason = 'unknown'
  if (error instanceof Error) {
    const code = (error as NodeJS.ErrnoException).code
    if (
      typeof code === 'string' &&
      /^(?:[0-9]{2}[0-9A-Z]{3}|ENOENT|EACCES|EIO|ENOSPC|ECONNRESET|ECONNREFUSED|ETIMEDOUT|ENOTFOUND|ERR_MODULE_NOT_FOUND)$/.test(
        code
      )
    )
      reason = code
    else if (knownReasons.has(error.message)) reason = error.message
    else if (
      [
        'TimeoutError',
        'AbortError',
        'SyntaxError',
        'TypeError',
        'PostgresError',
        'RangeError'
      ].includes(error.name)
    )
      reason = error.name
  }
  console.error('news-events', {
    stage,
    reason,
    ...(error instanceof NewsModelHttpError ? { status: error.status } : {})
  })
}
