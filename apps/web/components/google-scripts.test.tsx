import { runInNewContext } from 'node:vm'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { GoogleScripts } from './google-scripts'

vi.mock('next/navigation', () => ({ usePathname: () => '/' }))
vi.mock('next/script', () => ({
  default: ({ children }: { children?: string }) => (children ? <script>{children}</script> : null)
}))

describe('Umami before-send filter', () => {
  const script = renderToStaticMarkup(<GoogleScripts />).match(/<script>([\s\S]+)<\/script>/)?.[1]

  function beforeSend(
    userAgent: string,
    opts?: { webdriver?: boolean; screen?: { width: number; height: number } }
  ) {
    const window: {
      umamiBeforeSend?: (type: string, payload: { url: string }) => unknown
      screen?: { width: number; height: number }
    } = { screen: opts?.screen ?? { width: 1920, height: 1080 } }
    runInNewContext(script ?? '', {
      navigator: { userAgent, webdriver: opts?.webdriver ?? false },
      window
    })
    return window.umamiBeforeSend
  }

  it.each([
    'OAI-SearchBot/1.4',
    'meta-externalagent/1.1',
    'meta-webindexer/1.1',
    'bingbot/2.0',
    'YisouSpider/5.0',
    'LinkupBot/1.0',
    'HeadlessChrome/158.0.0.0'
  ])('cancels tracking for %s even when the user agent resembles Chrome', (bot) => {
    const handler = beforeSend(`Mozilla/5.0 Chrome/145.0.0.0 (compatible; ${bot})`)
    expect(handler?.('event', { url: '/' })).toBe(false)
  })

  it('cancels tracking for webdriver and synthetic near-square headless screens', () => {
    const wdHandler = beforeSend('Mozilla/5.0 Chrome/158.0.0.0 Safari/537.36', { webdriver: true })
    expect(wdHandler?.('event', { url: '/' })).toBe(false)

    for (const screen of [
      { width: 1322, height: 1250 },
      { width: 1261, height: 1371 },
      { width: 1208, height: 1053 }
    ]) {
      const botScreenHandler = beforeSend('Mozilla/5.0 Chrome/158.0.0.0 Safari/537.36', { screen })
      expect(botScreenHandler?.('event', { url: '/' })).toBe(false)
    }
  })

  it('accepts normal desktop and mobile browser pageviews and still cancels outbound pageviews', () => {
    for (const screen of [
      { width: 1920, height: 1080 },
      { width: 1440, height: 900 },
      { width: 1280, height: 1024 },
      { width: 393, height: 852 }
    ]) {
      const handler = beforeSend('Mozilla/5.0 Chrome/145.0.0.0 Safari/537.36', { screen })
      const pageview = { url: '/daily' }
      expect(handler?.('event', pageview)).toBe(pageview)
      expect(handler?.('event', { url: '/out?url=example' })).toBe(false)
    }
  })
})
