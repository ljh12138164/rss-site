import { aiSources } from '@rss-site/signals'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { halfWidthLength, SITE_NAME } from '../../lib/seo'
import { generateMetadata } from './[source]/page'

const site = 'https://news.ljhboard.cn'

afterEach(() => vi.unstubAllEnvs())

describe('AI source search pages', () => {
  it.each([
    ['openai', 'OpenAI 最新动态与开发者博客'],
    ['chatgpt', 'ChatGPT 更新日志与新功能'],
    ['anthropic', 'Claude 最新动态与 Anthropic 公告'],
    ['deepseek', 'DeepSeek 最新消息与官方公告'],
    ['google-ai', 'Gemini 最新动态与 Google AI 博客'],
    ['qwen', '通义千问 Qwen 最新动态']
  ])('keeps %s recognizable by the name a reader would look for', async (source, title) => {
    const result = await generateMetadata({ params: Promise.resolve({ source }) })

    expect(result.title).toBe(title)
    expect(result.description).toContain('RSS 阅读器单独订阅')
    expect(halfWidthLength(`${result.title} · ${SITE_NAME}`)).toBeLessThanOrEqual(60)
  })

  it('pairs each existing AI listing with the right canonical and its own RSS feed', async () => {
    vi.stubEnv('SITE_URL', site)
    for (const source of aiSources) {
      const result = await generateMetadata({ params: Promise.resolve({ source: source.id }) })

      expect(source.isArticle).toBe(true)
      expect(result.alternates).toEqual({
        canonical: `${site}/ai/${source.id}`,
        types: {
          'application/rss+xml': [{ title: `${source.name} RSS`, url: `/feeds/${source.id}.xml` }]
        }
      })
    }
  })
})
