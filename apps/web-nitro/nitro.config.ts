import { defineConfig } from 'nitro'

const SECURITY_HEADERS = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'x-frame-options': 'DENY',
  'cross-origin-opener-policy': 'same-origin',
  'strict-transport-security': 'max-age=31536000; includeSubDomains',
  'permissions-policy': 'camera=(), microphone=(), geolocation=()'
}

export default defineConfig({
  serverDir: './server',
  preset: 'bun',
  compressPublicAssets: {
    gzip: true,
    brotli: true
  },
  rollupConfig: {
    external: ['mtranserver']
  },
  routeRules: {
    '/**': { cache: false, headers: SECURITY_HEADERS },
    '/sw.js': {
      cache: false,
      headers: {
        ...SECURITY_HEADERS,
        'cache-control': 'no-store'
      }
    },
    '/assets/**': {
      headers: {
        ...SECURITY_HEADERS,
        'cache-control': 'public, max-age=31536000, immutable'
      }
    },
    '/internal/translate/**': {
      cache: false,
      headers: {
        ...SECURITY_HEADERS,
        'cache-control': 'no-store'
      }
    }
  }
})
