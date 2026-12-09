import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
  client: null as unknown
}))

vi.mock('./business-db', () => ({
  getBusinessDatabase: () => ({ client: state.client })
}))

import { decideNews, summarizeNews } from './news-event-model'
import { processNewsEventBatch } from './news-event-processing'

function createFakeSql(options: { onReplay?: () => void }) {
  let summaryClaims = 0
  const run = async (strings: TemplateStringsArray) => {
    const query = strings.join(' ').replace(/\s+/g, ' ').trim()
    if (
      query.includes('update private.news_event_worker_lease') &&
      query.includes('returning owner')
    ) {
      return [{ owner: 'worker-1' }]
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
                  overview: '机构发布重要公告并明确后续安排。',
                  keyPoints: ['要点一说明背景。', '要点二说明动作。', '要点三说明进展。']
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
                  overview: '测试概述。',
                  keyPoints: ['要点一。', '要点二。', '要点三。']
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
                    overview: '概述',
                    keyPoints: ['要点1', '要点2', '要点3']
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
      '标题',
      '正文内容'.repeat(60),
      'content',
      AbortSignal.timeout(5_000)
    )
    expect(summary).toEqual({
      overview: '概述',
      keyPoints: ['要点1', '要点2', '要点3'],
      basis: 'content'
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
      model: 'qwen3.5-9b',
      max_tokens: 420,
      response_format: {
        type: 'json_schema',
        json_schema: { name: 'news_summary', strict: true }
      }
    })
    expect(payloads[1]).toMatchObject({
      model: 'qwen3.5-9b',
      max_tokens: 160,
      response_format: { type: 'json_object' }
    })
  })
})
