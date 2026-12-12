// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { HomeArticlePage } from '../lib/home-articles'
import type { HomeArticleNewsEvent, NewsEventReport } from '../lib/news-event-repository'
import { findSignalSource } from '../lib/technology-sources'
import { ArticleNewsEvent } from './article-news-event'
import { HomeArticleList } from './home-article-list'
import { HotList } from './hot-list'
import { SiteLanguageProvider } from './site-language'

let root: Root
let container: HTMLDivElement

function renderWithProviders(ui: ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } }
  })
  return act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <SiteLanguageProvider>{ui}</SiteLanguageProvider>
      </QueryClientProvider>
    )
  })
}

const eventId = '770e8400-e29b-41d4-a716-446655440000'
const article1 = '110e8400-e29b-41d4-a716-446655440001'
const article2 = '110e8400-e29b-41d4-a716-446655440002'
const article3 = '110e8400-e29b-41d4-a716-446655440003'
const article4 = '110e8400-e29b-41d4-a716-446655440004'

const sampleEvent: HomeArticleNewsEvent = {
  id: eventId,
  title: '某地发布城市更新计划',
  nodeCount: 4,
  sourceCount: 5,
  earliest: {
    id: 'node-1',
    fact: '相关部门启动城市更新前期调研',
    reportedAt: '2026-12-01T02:00:00.000Z',
    articleId: article1,
    source: 'xinhua',
    article: '调研启动报道',
    url: 'https://example.com/1'
  },
  latest: {
    id: 'node-4',
    fact: '首批重点改造项目正式开工',
    reportedAt: '2026-12-05T06:30:00.000Z',
    articleId: article4,
    source: 'thepaper',
    article: '项目正式开工报道',
    url: 'https://example.com/4'
  }
}

const sampleEntries: NewsEventReport[] = [
  {
    title: '某地发布城市更新计划',
    id: 'node-1',
    fact: '相关部门启动城市更新前期调研',
    reported_at: '2026-12-01T02:00:00.000Z',
    source: 'xinhua',
    evidence_id: 'ev-1',
    article_id: article1,
    article: '调研启动报道',
    url: 'https://example.com/1',
    quote: '相关部门启动城市更新前期调研'
  },
  {
    title: '某地发布城市更新计划',
    id: 'node-2',
    fact: '规划草案公开征求意见',
    reported_at: '2026-12-02T04:00:00.000Z',
    source: 'cctv',
    evidence_id: 'ev-2',
    article_id: article2,
    article: '规划草案征求意见',
    url: 'https://example.com/2',
    quote: '规划草案将面向社会公开征求意见 15 天。'
  },
  {
    title: '某地发布城市更新计划',
    id: 'node-3',
    fact: '多部门联合印发实施细则',
    reported_at: '2026-12-03T08:00:00.000Z',
    source: 'jiemian',
    evidence_id: 'ev-3',
    article_id: article3,
    article: '实施细则印发',
    url: 'https://example.com/3',
    quote: '实施细则明确了资金支持方案。'
  },
  {
    title: '某地发布城市更新计划',
    id: 'node-3',
    fact: '多部门联合印发实施细则',
    reported_at: '2026-12-03T08:00:00.000Z',
    source: 'chinanews',
    evidence_id: 'ev-3b',
    article_id: null,
    article: '中新网跟进实施细则',
    url: 'https://example.com/3b',
    quote: '多部门联合印发实施细则'
  },
  {
    title: '某地发布城市更新计划',
    id: 'node-4',
    fact: '首批重点改造项目正式开工',
    reported_at: '2026-12-05T06:30:00.000Z',
    source: 'thepaper',
    evidence_id: 'ev-4',
    article_id: article4,
    article: '项目正式开工报道',
    url: 'https://example.com/4',
    quote: '首批重点改造项目正式开工'
  }
]

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['zh-CN'])
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('News event timeline UX', () => {
  it('renders merged event card in HotList and opens the React Aria timeline modal on click', async () => {
    const fetcher = vi.fn(async () =>
      Response.json({ id: eventId, title: sampleEvent.title, entries: sampleEntries })
    )
    vi.stubGlobal('fetch', fetcher)

    await renderWithProviders(
      <HotList
        returnTo="/news"
        items={[
          {
            articleId: article4,
            sourceKey: 'k4',
            title: '项目正式开工报道',
            url: 'https://example.com/4',
            summary: null,
            author: null,
            publishedAt: new Date('2026-12-05T06:30:00.000Z'),
            position: 1,
            platform: findSignalSource('thepaper'),
            section: '/news',
            newsEvent: sampleEvent
          }
        ]}
      />
    )

    expect(container.textContent).toContain('事件进展')
    expect(container.textContent).toContain('首批重点改造项目正式开工')
    expect(container.textContent).toContain('相关部门启动城市更新前期调研')
    expect(container.textContent).toContain('报道于')
    expect(container.textContent).toContain('中间含 2 条进展')

    const trigger = Array.from(container.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('查看全部 4 条进展')
    )
    expect(trigger).toBeTruthy()

    await act(async () => {
      trigger?.click()
      await vi.waitFor(() => {
        expect(document.querySelector('[role="dialog"]')?.textContent).toContain(
          '规划草案公开征求意见'
        )
      })
    })

    const dialog = document.querySelector('[role="dialog"]')
    expect(dialog).not.toBeNull()
    expect(fetcher).toHaveBeenCalledWith(
      `/api/news/events/${eventId}`,
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    )
    expect(dialog?.textContent).toContain('按时间从早到晚 · 北京时间')
    expect(dialog?.textContent).toContain('规划草案公开征求意见')
    expect(dialog?.textContent).toContain('中新网跟进实施细则')
    expect(dialog?.querySelector(`a[href="/news/events/${eventId}"]`)).not.toBeNull()

    const closeButton = dialog?.querySelector<HTMLButtonElement>(
      'button[aria-label="关闭事件时间线"]'
    )
    expect(closeButton).not.toBeNull()
    await act(async () => {
      closeButton?.click()
    })
    expect(document.querySelector('[role="dialog"]')).toBeNull()
  })

  it('waits for pagination intent before loading the next channel page', async () => {
    const fetcher = vi.fn(async () => Response.json({ items: [], nextCursor: null }))
    vi.stubGlobal('fetch', fetcher)
    await renderWithProviders(
      <HomeArticleList section="/news" initialPage={{ items: [], nextCursor: 'next' }} />
    )
    expect(fetcher).not.toHaveBeenCalled()
    const more = container.querySelector('button')
    expect(more).not.toBeNull()
    await act(async () => more?.click())
    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it('collapses multiple articles belonging to the same event in HomeArticleList', async () => {
    const thepaper = findSignalSource('thepaper')
    const xinhua = findSignalSource('xinhua')
    if (!thepaper || !xinhua) throw new Error('Missing news sources in test fixture')

    const initialPage: HomeArticlePage = {
      nextCursor: null,
      items: [
        {
          articleId: article4,
          sourceKey: 'k4',
          title: '项目正式开工报道',
          url: 'https://example.com/4',
          summary: null,
          author: null,
          publishedAt: '2026-12-05T06:30:00.000Z',
          position: 1,
          platform: thepaper,
          section: '/news',
          newsEvent: sampleEvent
        },
        {
          articleId: article1,
          sourceKey: 'k1',
          title: '调研启动报道',
          url: 'https://example.com/1',
          summary: null,
          author: null,
          publishedAt: '2026-12-01T02:00:00.000Z',
          position: 2,
          platform: xinhua,
          section: '/news',
          newsEvent: sampleEvent
        },
        {
          articleId: '110e8400-e29b-41d4-a716-446655440099',
          sourceKey: 'k99',
          title: '普通独立新闻标题',
          url: 'https://example.com/99',
          summary: null,
          author: null,
          publishedAt: '2026-12-04T02:00:00.000Z',
          position: 3,
          platform: xinhua,
          section: '/news'
        }
      ]
    }

    await renderWithProviders(<HomeArticleList section="/news" initialPage={initialPage} />)

    const rows = container.querySelectorAll('ol > li')
    expect(rows).toHaveLength(2)
    expect(container.textContent).toContain('首批重点改造项目正式开工')
    expect(container.textContent).toContain('普通独立新闻标题')
  })

  it('renders inline ArticleNewsEvent preview with 本篇报道 and scrolls to it when opening modal', async () => {
    const scrollIntoView = vi.fn()
    Element.prototype.scrollIntoView = scrollIntoView

    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({
          items: [{ id: eventId, title: sampleEvent.title, entries: sampleEntries }]
        })
      )
    )

    await renderWithProviders(<ArticleNewsEvent articleId={article3} />)
    await act(async () => {
      await vi.waitFor(() => {
        expect(container.textContent).toContain('事件进展')
      })
    })

    expect(container.textContent).toContain('事件进展')
    expect(container.textContent).toContain('本篇报道')
    expect(container.textContent).toContain('展开查看中间 1 条进展')
    expect(container.textContent).toContain('多部门联合印发实施细则')

    const trigger = Array.from(container.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('查看全部 4 条进展')
    )
    expect(trigger).toBeTruthy()

    await act(async () => {
      trigger?.click()
    })

    const dialog = document.querySelector('[role="dialog"]')
    expect(dialog).not.toBeNull()
    expect(dialog?.querySelector('[aria-current="step"]')).not.toBeNull()
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'center', behavior: 'instant' })
  })
})
