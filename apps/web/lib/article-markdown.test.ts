import { beforeEach, describe, expect, it, vi } from 'vitest'
import { GET } from '../app/md/[section]/[source]/[slug]/route'
import { readContentStatus } from './business-queries'
import { readResultCache, writeResultCache } from './redis-cache'
import { getNewsArticle, type SignalArticle } from './signal-article'

vi.mock('./business-queries', () => ({ readContentStatus: vi.fn() }))
vi.mock('./signal-article', () => ({ getNewsArticle: vi.fn() }))
vi.mock('./redis-cache', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./redis-cache')>()),
  readResultCache: vi.fn(),
  writeResultCache: vi.fn()
}))

const id = '550e8400-e29b-41d4-a716-446655440000'
const article: SignalArticle = {
  id,
  source: 'github-blog',
  title: 'Hello',
  author: null,
  sourceKey: 'abc',
  summary: 'Summary only',
  contentHtml:
    '<p>Some <strong>text</strong> and <a href="/guide">guide</a>.</p><script>bad()</script>',
  url: 'https://example.com/post',
  firstSeenAt: new Date(),
  lastSeenAt: new Date(),
  publishedAt: null,
  isIndexable: true
}
const params = { section: 'technology', source: article.source, slug: `hello--${id}.md` }
const get = (negotiated = false, route = params) =>
  GET(
    new Request('https://news.example/md/test.md', {
      headers: { accept: 'text/markdown', 'x-article-negotiated': negotiated ? '1' : '0' }
    }),
    { params: Promise.resolve(route) }
  )
describe('public article Markdown', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubEnv('SITE_URL', 'https://news.example')
    vi.mocked(readContentStatus).mockResolvedValue(200)
    vi.mocked(getNewsArticle).mockResolvedValue(article)
    vi.mocked(readResultCache).mockResolvedValue(null)
  })
  it('uses sanitized content and links back to HTML', async () => {
    const res = await get()
    expect(res.status).toBe(200)
    expect(res.headers.get('x-robots-tag')).toContain('noindex')
    expect(res.headers.get('link')).toContain(
      `/technology/github-blog/hello--${id}>; rel="canonical"`
    )
    expect(res.headers.get('content-type')).toMatch(/^text\/markdown/)
    const text = await res.text()
    expect(text).toContain('**text**')
    expect(text).toContain('https://example.com/guide')
    expect(text).not.toContain('bad()')
    expect(writeResultCache).toHaveBeenCalledWith(
      expect.stringContaining(':article-markdown:'),
      expect.any(String),
      600
    )
    const other = await get(true)
    expect(other.headers.get('cache-control')).toContain('no-store')
    expect(other.headers.get('vary')).toContain('Accept')
    expect(other.headers.has('x-robots-tag')).toBe(false)
    expect(await other.text()).toBe(text)
  })
  it('reuses only the body and changes cache keys when the source is updated', async () => {
    vi.mocked(readResultCache).mockResolvedValue('cached prose')
    expect(await (await get()).text()).toContain('cached prose')
    vi.mocked(getNewsArticle).mockResolvedValue({ ...article, contentHtml: '<p>New</p>' })
    await get()
    const [before, after] = vi.mocked(readResultCache).mock.calls
    expect(before[0]).not.toBe(after[0])
    expect(writeResultCache).not.toHaveBeenCalled()
  })
  it('keeps restricted sources noindex and labels excerpts', async () => {
    vi.mocked(getNewsArticle).mockResolvedValue({
      ...article,
      contentHtml: null,
      isIndexable: false
    })
    const result = await get(true)
    expect(result.headers.get('x-robots-tag')).toContain('noindex')
    expect(await result.text()).toContain('摘要：Summary only')
    expect(readResultCache).not.toHaveBeenCalled()
  })
  it.each([410, 404] as const)('rejects %s before cached content', async (status) => {
    vi.mocked(readContentStatus).mockResolvedValue(status)
    expect((await get()).status).toBe(status)
    expect(readResultCache).not.toHaveBeenCalled()
  })
  it('fails closed for wrong sections, missing rows and outages', async () => {
    expect((await get(false, { ...params, section: 'ai' })).status).toBe(404)
    expect(readContentStatus).not.toHaveBeenCalled()
    vi.mocked(getNewsArticle).mockResolvedValueOnce(null)
    expect((await get()).status).toBe(404)
    vi.mocked(readContentStatus).mockRejectedValueOnce(new Error('offline'))
    expect((await get()).status).toBe(503)
  })
})
