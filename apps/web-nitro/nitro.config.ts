import { defineConfig } from 'nitro'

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
    '/**': { cache: false },
    '/sw.js': {
      cache: false,
      headers: {
        'cache-control': 'no-store'
      }
    },
    '/assets/**': {
      headers: {
        'cache-control': 'public, max-age=31536000, immutable'
      }
    },
    '/internal/translate/**': {
      cache: false,
      headers: {
        'cache-control': 'no-store'
      }
    }
  }
})
