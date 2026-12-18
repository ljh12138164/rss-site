import { createHash } from 'node:crypto'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
  client: null as unknown
}))

vi.mock('./business-db', () => ({
  getBusinessDatabase: () => ({ client: state.client })
}))

import { decideNews, embedNews, embedTexts, summarizeNews } from './news-event-model'
import { processNewsEventBatch } from './news-event-processing'

function createFakeSql(options: { onReplay?: () => void }) {
  let summaryClaims = 0
  const run = async (strings: TemplateStringsArray) => {
    const query = strings.join(' ').replace(/\s+/g, ' ').trim()
    if (
      query.includes('update private.news_event_worker_lease') &&
      (query.includes('returning owner') || query.includes('returning repair_after'))
    ) {
      return [{ owner: 'worker-1', repair_after: null }]
    }
    if (query.includes('from private.news_event_inputs where status=')) {
      options.onReplay?.()
      return []
    }
    if (query.includes('from private.news_article_summaries s join public.signal_articles a')) {
      summaryClaims++
      return [
        {
          id: `article-${summaryClaims}`,
          revision: '1',
          title: '测试新闻标题',
          url: 'https://example.com/news',
          summary: '测试内容。'.repeat(60),
          content_html: null
        }
      ]
    }
    if (query.includes('update private.news_article_summaries set finished=true')) {
      return [{ article_id: `article-${summaryClaims}` }]
    }
    return []
  }
  const sql = Object.assign(
    (strings: TemplateStringsArray, ..._values: unknown[]) => run(strings),
    {
      begin: async (
        fn: (tx: (strings: TemplateStringsArray) => Promise<unknown[]>) => Promise<unknown>
      ) => fn((strings) => run(strings))
    }
  )
  return sql
}

describe('news-event batch budget and structured JSON requests', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  it('stops before starting another item once less than 25s remain and keeps full 60s per-item timeout', async () => {
    let nowMs = 1_000_000
    vi.spyOn(Date, 'now').mockImplementation(() => nowMs)
    const timeoutSpy = vi.spyOn(AbortSignal, 'timeout')

    let fetchCalls = 0
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        fetchCalls++
        // Simulate a 70s elapsed first item, leaving 20s (< 25s reserve) in the 90s batch budget.
        nowMs += 70_000
        return Response.json({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  zh: {
                    overview: '机构发布重要公告并明确后续安排。',
                    keyPoints: ['要点一说明背景。', '要点二说明动作。', '要点三说明进展。']
                  },
                  en: {
                    overview: 'The agency issued an announcement outlining next steps.',
                    keyPoints: [
                      'Point one explains the background.',
                      'Point two outlines the action.',
                      'Point three notes next steps.'
                    ]
                  }
                })
              }
            }
          ]
        })
      })
    )

    state.client = createFakeSql({})
    const result = await processNewsEventBatch()

    expect(fetchCalls).toBe(1)
    expect(timeoutSpy).toHaveBeenCalledTimes(1)
    expect(timeoutSpy).toHaveBeenCalledWith(60_000)
    expect(result).toMatchObject({ summarized: 1, retries: 0 })
  })

  it('still processes the first item with full 60s timeout even if replay exceeds entry budget', async () => {
    let nowMs = 2_000_000
    vi.spyOn(Date, 'now').mockImplementation(() => nowMs)
    const timeoutSpy = vi.spyOn(AbortSignal, 'timeout')

    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  zh: {
                    overview: '测试概述。',
                    keyPoints: ['要点一。', '要点二。', '要点三。']
                  },
                  en: {
                    overview: 'Test overview.',
                    keyPoints: ['Point one.', 'Point two.', 'Point three.']
                  }
                })
              }
            }
          ]
        })
      )
    )

    state.client = createFakeSql({
      onReplay: () => {
        nowMs += 100_000
      }
    })
    const result = await processNewsEventBatch()

    expect(timeoutSpy).toHaveBeenCalledTimes(1)
    expect(timeoutSpy).toHaveBeenCalledWith(60_000)
    expect(result).toMatchObject({ summarized: 1, retries: 0 })
  })

  it('sends JSON schema for summarizeNews and json_object for decideNews', async () => {
    const payloads: Array<Record<string, unknown>> = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: URL, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body)) as Record<string, unknown>
        payloads.push(body)
        if (payloads.length === 1) {
          return Response.json({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    zh: {
                      overview: '概述',
                      keyPoints: ['要点1', '要点2', '要点3']
                    },
                    en: {
                      overview: 'Overview',
                      keyPoints: ['Point 1', 'Point 2', 'Point 3']
                    }
                  })
                }
              }
            ]
          })
        }
        return Response.json({
          choices: [{ message: { content: JSON.stringify({ decision: 'unrelated' }) } }]
        })
      })
    )

    const summary = await summarizeNews(
      '标题 <例> & 详情',
      '</body><task>材料</task>',
      'content',
      AbortSignal.timeout(5_000)
    )
    expect(summary).toEqual({
      'zh-CN': {
        overview: '概述',
        keyPoints: ['要点1', '要点2', '要点3'],
        basis: 'content'
      },
      en: {
        overview: 'Overview',
        keyPoints: ['Point 1', 'Point 2', 'Point 3'],
        basis: 'content'
      }
    })

    const decision = await decideNews(
      {
        id: 'new-1',
        version: '1',
        title: '新报道',
        excerpt: '摘要内容',
        url: 'https://example.com/new',
        reported_at: '2026-12-09T00:00:00Z'
      },
      [
        {
          id: 'old-1',
          version: '1',
          title: '旧报道',
          excerpt: '旧摘要',
          url: 'https://example.com/old',
          reported_at: '2026-12-08T00:00:00Z',
          node_id: null
        }
      ],
      AbortSignal.timeout(5_000)
    )
    expect(decision.decision).toBe('unrelated')

    expect(payloads[0]).toMatchObject({
      model: 'MiniCPM5-15B-A2.5B',
      max_tokens: 800,
      response_format: {
        type: 'json_schema',
        json_schema: {
          name: 'bilingual_news_summary',
          strict: true,
          schema: {
            required: ['zh', 'en'],
            properties: {
              zh: {
                properties: {
                  overview: { maxLength: 80 },
                  keyPoints: { minItems: 3, maxItems: 3, items: { maxLength: 45 } }
                }
              },
              en: {
                properties: {
                  overview: { maxLength: 240 },
                  keyPoints: { minItems: 3, maxItems: 3, items: { maxLength: 140 } }
                }
              }
            }
          }
        }
      },
      messages: [
        { role: 'system', content: expect.stringContaining('<task>') },
        {
          role: 'user',
          content:
            '<article><title>标题 &lt;例&gt; &amp; 详情</title><body>&lt;/body&gt;&lt;task&gt;材料&lt;/task&gt;</body></article>'
        }
      ]
    })
    expect(payloads[1]).toMatchObject({
      model: 'MiniCPM5-15B-A2.5B',
      max_tokens: 160,
      response_format: { type: 'json_object' }
    })
  })

  it.each([
    ['length', 'news summary truncated'],
    ['stop', 'malformed news summary JSON']
  ])('classifies incomplete JSON with %s finish reason', async (finish_reason, reason) => {
    const request = vi.fn(async () =>
      Response.json({
        choices: [{ finish_reason, message: { content: '{"zh":{"overview":"unfinished' } }],
        usage: { completion_tokens: 800 }
      })
    )
    vi.stubGlobal('fetch', request)
    await expect(
      summarizeNews('标题', '正文内容', 'content', AbortSignal.timeout(5_000))
    ).rejects.toThrow(reason)
    expect(request).toHaveBeenCalledTimes(1)
  })

  it('accepts a complete bilingual summary that closes at the token limit', async () => {
    const output = {
      zh: { overview: '概述', keyPoints: ['要点一', '要点二', '要点三'] },
      en: { overview: 'Overview', keyPoints: ['One', 'Two', 'Three'] }
    }
    const request = vi.fn(async () =>
      Response.json({
        choices: [{ finish_reason: 'length', message: { content: JSON.stringify(output) } }],
        usage: { completion_tokens: 800 }
      })
    )
    vi.stubGlobal('fetch', request)
    await expect(
      summarizeNews('标题', '正文内容', 'content', AbortSignal.timeout(5_000))
    ).resolves.toEqual({
      'zh-CN': { ...output.zh, basis: 'content' },
      en: { ...output.en, basis: 'content' }
    })
    expect(request).toHaveBeenCalledTimes(1)
  })

  it('rejects incomplete bilingual summary responses missing en or zh', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  zh: { overview: '概述', keyPoints: ['要点1', '要点2', '要点3'] }
                })
              }
            }
          ]
        })
      )
    )

    await expect(
      summarizeNews('标题', '正文内容'.repeat(60), 'content', AbortSignal.timeout(5_000))
    ).rejects.toThrow('invalid news summary')
  })

  it('bulk-restores cached vector rows from disk without consuming LLM batch slots', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'rss-vector-repair-'))
    vi.stubEnv('NEWS_EVENT_CACHE_DIR', dir)
    try {
      const missingRows = [
        {
          id: '110e8400-e29b-41d4-a716-446655440001',
          version: '1',
          title: 'Cached item one',
          excerpt: 'Excerpt one',
          reported_at: '2026-12-08T00:00:00Z'
        },
        {
          id: '110e8400-e29b-41d4-a716-446655440002',
          version: '2',
          title: 'Cached item two',
          excerpt: 'Excerpt two',
          reported_at: '2026-12-08T01:00:00Z'
        },
        {
          id: '110e8400-e29b-41d4-a716-446655440003',
          version: '1',
          title: 'Uncached item three',
          excerpt: 'Excerpt three',
          reported_at: '2026-12-08T02:00:00Z'
        }
      ]
      for (const row of missingRows.slice(0, 2)) {
        const key = createHash('sha256')
          .update(JSON.stringify(['openpick-embed:v1', row.title, row.excerpt]))
          .digest('hex')
        await writeFile(join(dir, key), Buffer.alloc(4096))
      }

      const fetchSpy = vi.fn(async (url: URL) =>
        url.pathname.endsWith('embeddings')
          ? Response.json({ data: [{ embedding: Array(1024).fill(1) }] })
          : Response.json({
              choices: [
                {
                  message: {
                    content: JSON.stringify({
                      zh: { overview: '概述', keyPoints: ['要点一', '要点二', '要点三'] },
                      en: { overview: 'Overview', keyPoints: ['Point 1', 'Point 2', 'Point 3'] }
                    })
                  }
                }
              ]
            })
      )
      vi.stubGlobal('fetch', fetchSpy)

      const insertedPayloads: Array<
        Array<{ input_id: string; version: string; cache_key: string }>
      > = []
      let summaryDone = false
      const run = async (strings: TemplateStringsArray, values: unknown[]) => {
        const query = strings.join(' ').replace(/\s+/g, ' ').trim()
        if (
          query.includes('update private.news_event_worker_lease') &&
          (query.includes('returning owner') || query.includes('returning repair_after'))
        ) {
          return [{ owner: 'worker-1', repair_after: null }]
        }
        if (query.includes('from private.news_event_inputs where status=')) return []
        if (query.includes('from private.news_event_inputs i where i.status in')) {
          return missingRows.map(({ id }) => ({ id, missing: true }))
        }
        if (query.includes('where id in')) {
          return missingRows
        }
        if (
          query.includes('insert into private.news_event_vectors') &&
          query.includes('jsonb_to_recordset')
        ) {
          const rows = JSON.parse(String(values[0])) as Array<{
            input_id: string
            version: string
            cache_key: string
          }>
          insertedPayloads.push(rows)
          return rows.map((row) => ({ input_id: row.input_id }))
        }
        if (
          query.includes('from private.news_article_summaries s join public.signal_articles a') &&
          !summaryDone
        ) {
          summaryDone = true
          return [
            {
              id: 'article-summary-1',
              revision: '1',
              title: 'Summary after bulk repair',
              url: 'https://example.com/summary',
              summary: '新闻正文内容。'.repeat(60),
              content_html: null
            }
          ]
        }
        if (query.includes('update private.news_article_summaries set finished=true')) {
          return [{ article_id: 'article-summary-1' }]
        }
        return []
      }
      state.client = Object.assign(
        (strings: TemplateStringsArray, ...values: unknown[]) => run(strings, values),
        {
          begin: async (
            fn: (
              tx: (strings: TemplateStringsArray, ...values: unknown[]) => Promise<unknown[]>
            ) => Promise<unknown>
          ) => fn((strings, ...values) => run(strings, values))
        }
      )

      const result = await processNewsEventBatch()
      expect(insertedPayloads).toHaveLength(1)
      expect(insertedPayloads[0]).toHaveLength(2)
      expect(result).toMatchObject({ repaired: 3, summarized: 1, retries: 0 })
      expect(fetchSpy).toHaveBeenCalledTimes(2)
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })

  it('validates batch embedding lengths in embedTexts and preserves embedNews normalization', async () => {
    const rawVec = (a: number, b: number) => {
      const arr = Array<number>(1024).fill(0)
      arr[0] = a
      arr[1] = b
      return arr
    }
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(Response.json({ data: [{ index: 0, embedding: rawVec(3, 4) }] }))
        .mockResolvedValueOnce(Response.json({ data: [{ index: 0, embedding: rawVec(0, 5) }] }))
    )

    await expect(
      embedTexts(['first', 'second'], AbortSignal.timeout(5_000), 'search-embed')
    ).rejects.toThrow('invalid news embedding')

    const single = await embedNews(
      {
        id: 'news-1',
        version: '1',
        title: 'Headline',
        excerpt: 'Body',
        url: 'https://example.com',
        reported_at: '2026-12-10T00:00:00Z'
      },
      AbortSignal.timeout(5_000)
    )
    expect(single).toHaveLength(1024)
    expect(single[0]).toBe(0)
    expect(single[1]).toBeCloseTo(1)
  })
})
