'use client'

import { usePathname } from 'next/navigation'
import Script from 'next/script'

const analyticsCrawler =
  /\b(?:OAI-SearchBot|GPTBot|ChatGPT-User|meta-externalagent|meta-webindexer|meta-externalfetcher|ClaudeBot|Claude-SearchBot|Claude-User|PerplexityBot|Perplexity-User|Googlebot|Bingbot|Applebot|YisouSpider|YandexBot|LinkupBot|ExaSearchBot|Epochal-Search|MJ12bot|KeenableBot|Reflectionbot|HeadlessChrome)\b/i

export function GoogleScripts({ pathname: propPathname }: { pathname?: string } = {}) {
  const navPathname = usePathname()
  const currentPath = propPathname ?? navPathname ?? ''
  const isOutbound = currentPath === '/out' || currentPath.startsWith('/out/')

  if (isOutbound) {
    return null
  }

  return (
    <>
      <Script id="umami-before-send" strategy="beforeInteractive">
        {`window.umamiBeforeSend = function(type, payload) {
          if (navigator.webdriver || ${analyticsCrawler}.test(navigator.userAgent || '')) return false;
          var sw = window.screen && window.screen.width;
          var sh = window.screen && window.screen.height;
          if (sw >= 1200 && sw <= 1405 && sh >= 1040 && sh <= 1400) return false;
          var url = payload && payload.url;
          if (url && (url === '/out' || url.startsWith('/out?') || url.startsWith('/out/'))) return false;
          return payload;
        };`}
      </Script>
      <Script
        id="umami-analytics"
        defer
        src="/stats/script.js"
        data-website-id="9347c606-1b27-41fb-94a2-c124d3054d85"
        data-before-send="umamiBeforeSend"
        strategy="afterInteractive"
      />
      {/* <Script
        id="google-adsense"
        src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-7441827328189379"
        strategy="lazyOnload"
        crossOrigin="anonymous"
      /> */}
    </>
  )
}
