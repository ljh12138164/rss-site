import type { Metadata } from 'next'
import NextTopLoader from 'nextjs-toploader'
import type { ReactNode } from 'react'
import { GoogleScripts } from '../components/google-scripts'
import { QueryProvider } from '../components/query-provider'
import { ReactAriaProvider } from '../components/react-aria-provider'
import { ServiceWorker } from '../components/service-worker'
import { ThemeProvider } from '../components/theme-provider'
import {
  SITE_AUTHOR_NAME,
  SITE_AUTHOR_URL,
  SITE_DESCRIPTION,
  SITE_HOME_TITLE,
  SITE_NAME
} from '../lib/seo'
import { optionalCanonical } from '../lib/site-url'
import './globals.css'

const homepage = optionalCanonical('/')

export const metadata: Metadata = {
  ...(homepage ? { metadataBase: new URL(homepage) } : {}),
  applicationName: SITE_NAME,
  title: {
    default: SITE_HOME_TITLE,
    template: '%s · 今日热点'
  },
  description: SITE_DESCRIPTION,
  authors: [{ name: SITE_AUTHOR_NAME, url: SITE_AUTHOR_URL }],
  creator: SITE_AUTHOR_NAME,
  publisher: SITE_NAME,
  category: 'news',
  alternates: {
    types: {
      'application/rss+xml': [
        { title: '今日热点 · 每日日报 RSS', url: '/feeds/daily.xml' },
        { title: '今日热点 · AI 动态 RSS', url: '/feeds/ai.xml' },
        { title: '今日热点 · 科技热点 RSS', url: '/feeds/technology.xml' }
      ]
    }
  },
  icons: {
    icon: [
      { url: '/icon.svg?v=2', type: 'image/svg+xml' },
      { url: '/favicon.ico?v=2', sizes: '32x32' }
    ],
    shortcut: '/favicon.ico?v=2'
  },
  verification: {
    other: {
      'msvalidate.01': '1D97E9469470F8C3242E298438BF37AD',
      'baidu-site-verification': 'codeva-DbvPspLmOE'
    }
  }
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <body>
        <NextTopLoader
          color="var(--primary)"
          height={2}
          showSpinner={false}
          showForHashAnchor={false}
          shadow={false}
          zIndex={50}
        />
        <GoogleScripts />
        <ServiceWorker />
        <ThemeProvider attribute="class" defaultTheme="dark" disableTransitionOnChange enableSystem>
          <QueryProvider>
            <ReactAriaProvider>{children}</ReactAriaProvider>
          </QueryProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}
