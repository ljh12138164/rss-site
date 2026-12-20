import { randomUUID } from 'node:crypto'
import path from 'node:path'
import type { NextConfig } from 'next'
import createNextIntlPlugin from 'next-intl/plugin'

const withNextIntl = createNextIntlPlugin('./i18n/request.ts')

const contentSecurityPolicy = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' https: data: blob:",
  "media-src 'self' https: blob:",
  "frame-src 'self' https://player.bilibili.com/player.html https://www.bilibili.com/blackboard/webplayer/mbplayer.html",
  "font-src 'self' data:",
  "connect-src 'self' https:",
  "worker-src 'self' blob:",
  'upgrade-insecure-requests'
].join('; ')

const PUBLIC_DYNAMIC_CACHE_CONTROL = 'public, max-age=0, s-maxage=300, stale-while-revalidate=600'

const PUBLIC_DYNAMIC_CACHE_ROUTES = [
  '/',
  '/daily',
  '/ai',
  '/technology',
  '/news',
  '/social',
  '/finance',
  '/games',
  '/github',
  '/skills',
  '/ai/events'
] as const

// Next evaluates this config again in build workers. They must use the parent's ID.
process.env.NAV_HINTS_FILE ??= `navigation-${randomUUID()}.json`
const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_NAV_HINTS: process.env.NODE_ENV === 'production' ? process.env.NAV_HINTS_FILE : ''
  },
  reactStrictMode: true,
  poweredByHeader: false,
  output: 'standalone',
  // Keep on-demand ISR in Next's bounded memory LRU so high-cardinality article
  // routes do not accumulate gigabytes of .html/.rsc/.segments files on disk.
  cacheMaxMemorySize: 32 * 1024 * 1024,
  experimental: {
    isrFlushToDisk: false,
    // Reuse recently visited pages in this tab without sharing RSC responses at the CDN.
    staleTimes: { dynamic: 60 },
    cpus: 2,
    staticGenerationMaxConcurrency: 1,
    staticGenerationRetryCount: 3
  },
  serverExternalPackages: [
    'mtranserver',
    '@opentelemetry/api',
    '@opentelemetry/sdk-trace-base',
    '@opentelemetry/resources',
    '@opentelemetry/exporter-trace-otlp-proto'
  ],
  transpilePackages: ['@rss-site/signals'],
  outputFileTracingRoot: path.join(process.cwd(), '../..'),
  async redirects() {
    return [
      {
        source: '/rss.xml',
        destination: '/feeds/ai.xml',
        statusCode: 301
      },
      { source: '/latest', destination: '/', statusCode: 301 }
    ]
  },
  async rewrites() {
    return [
      {
        source: '/stats/:match*',
        destination: 'https://analytics.ljhboard.cn/:match*'
      }
    ]
  },
  async headers() {
    return [
      ...PUBLIC_DYNAMIC_CACHE_ROUTES.map((source) => ({
        source,
        headers: [{ key: 'Cache-Control', value: PUBLIC_DYNAMIC_CACHE_CONTROL }]
      })),
      ...PUBLIC_DYNAMIC_CACHE_ROUTES.map((source) => ({
        source,
        missing: [
          ...[
            'rsc',
            'next-router-state-tree',
            'next-router-prefetch',
            'next-router-segment-prefetch',
            'next-url',
            'authorization'
          ].map((key) => ({ type: 'header' as const, key })),
          { type: 'query' as const, key: '_rsc' }
        ],
        headers: [
          {
            // s-maxage forces synchronous revalidation at Cloudflare even with stale-while-revalidate.
            key: 'Cloudflare-CDN-Cache-Control',
            value: 'public, max-age=300, stale-while-revalidate=600'
          }
        ]
      })),
      {
        source: '/sw.js',
        headers: [{ key: 'Cache-Control', value: 'no-store' }]
      },
      {
        source: '/archive/:path*',
        headers: [{ key: 'X-Robots-Tag', value: 'noindex, follow' }]
      },
      {
        source: '/ai/events/archive',
        headers: [{ key: 'X-Robots-Tag', value: 'noindex, follow' }]
      },
      ...['/news/events/:path*', '/leaderboard/:slug'].map((source) => ({
        source,
        headers: [{ key: 'Cloudflare-CDN-Cache-Control', value: 'no-store' }]
      })),
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
          { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
          { key: 'Content-Security-Policy', value: contentSecurityPolicy },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' }
        ]
      },
      {
        source:
          '/((?!api|_next|favicon\\.ico|icon\\.svg|ads\\.txt|robots\\.txt|sitemap\\.xml|indexnow\\.txt|manifest\\.webmanifest).*)',
        headers: [
          {
            key: 'Link',
            value: '__EARLY_HINTS_LINK_PLACEHOLDER__'
          }
        ]
      }
    ]
  }
}

export default withNextIntl(nextConfig)
