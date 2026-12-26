import { defineHandler, readBody } from 'nitro/h3'
import { searchTerms } from '../../../../src/lib/article-search'

export default defineHandler(async (event) => {
  const body = (await readBody(event)) as { q?: unknown } | null
  const q = typeof body?.q === 'string' ? body.q.trim() : ''
  if (!q || q.length > 80) {
    return new Response(JSON.stringify({ error: 'invalid_query' }), {
      status: 400,
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'no-store'
      }
    })
  }
  return new Response(JSON.stringify({ terms: searchTerms(q) }), {
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store'
    }
  })
})
