interface RateLimitBinding {
  limit(options: { key: string }): Promise<{ success: boolean }>
}

interface Env {
  FEED_RL?: RateLimitBinding
  ALLOWED_IPS?: string
}

interface ExecutionCtx {
  waitUntil(promise: Promise<unknown>): void
}

const feeds = new Map([
  ['/google-ai', 'https://blog.google/innovation-and-ai/technology/ai/rss/'],
  ['/simon-willison', 'https://simonwillison.net/atom/entries/'],
  ['/semafor', 'https://www.semafor.com/rss.xml']
])

const BASE_HEADERS = {
  'X-Robots-Tag': 'noindex, nofollow'
}

function isIPAllowed(clientIP: string, allowedCSV?: string): boolean {
  const raw = (allowedCSV || '').trim()
  if (!raw) return true
  const set = new Set(
    raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  )
  return set.size === 0 || set.has(clientIP)
}

export default {
  async fetch(request: Request, env?: Env, ctx?: ExecutionCtx): Promise<Response> {
    if (request.method !== 'GET') {
      return new Response('Method not allowed', { status: 405, headers: BASE_HEADERS })
    }

    const clientIP = request.headers.get('CF-Connecting-IP') || 'unknown'
    if (!isIPAllowed(clientIP, env?.ALLOWED_IPS)) {
      return new Response('Forbidden', { status: 403, headers: BASE_HEADERS })
    }

    if (env?.FEED_RL) {
      const { success } = await env.FEED_RL.limit({ key: `feed:${clientIP}` })
      if (!success) {
        return new Response('Too many requests', {
          status: 429,
          headers: { ...BASE_HEADERS, 'Retry-After': '60', 'Cache-Control': 'no-store' }
        })
      }
    }

    const url = new URL(request.url)
    const target = !url.search && feeds.get(url.pathname)
    if (!target) return new Response('Not found', { status: 404, headers: BASE_HEADERS })

    const edgeCache =
      typeof caches !== 'undefined' && 'default' in caches
        ? (caches as unknown as { default: Cache }).default
        : undefined
    const cacheKey = edgeCache ? new Request(`https://feeds.ljhboard.cn${url.pathname}`) : undefined
    if (edgeCache && cacheKey) {
      const cached = await edgeCache.match(cacheKey)
      if (cached) {
        const hit = new Response(cached.body, cached)
        hit.headers.set('X-Feed-Relay-Cache', 'HIT')
        return hit
      }
    }

    try {
      const response = await fetch(target, {
        redirect: 'manual',
        signal: AbortSignal.timeout(20_000),
        headers: {
          Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml',
          'User-Agent': 'rss-site/1.0 (+https://github.com/ljh12138164/rss-site)'
        }
      })
      if (!response.ok) {
        await response.body?.cancel()
        console.error(JSON.stringify({ source: url.pathname, status: response.status }))
        return new Response('Upstream feed unavailable', { status: 502, headers: BASE_HEADERS })
      }
      const out = new Response(response.body, {
        headers: {
          'Content-Type': response.headers.get('Content-Type') ?? 'application/xml; charset=utf-8',
          'Cache-Control': 'public, max-age=120, s-maxage=300',
          'X-Robots-Tag': 'noindex, nofollow',
          'X-Feed-Relay-Cache': 'MISS'
        }
      })
      if (edgeCache && cacheKey) {
        const putPromise = edgeCache.put(cacheKey, out.clone())
        if (ctx) ctx.waitUntil(putPromise)
        else await putPromise
      }
      return out
    } catch (error) {
      console.error(
        JSON.stringify({
          source: url.pathname,
          error: error instanceof Error ? error.message : 'upstream_fetch_failed'
        })
      )
      return new Response('Upstream feed unavailable', { status: 502, headers: BASE_HEADERS })
    }
  }
}
