import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { nitro } from 'nitro/vite'
import { defineConfig } from 'vite'

const root = import.meta.dirname
const shims = path.join(root, 'src/shims')

export default defineConfig({
  plugins: [nitro(), tailwindcss(), react()],
  define: {
    'process.env.NEXT_PUBLIC_SUPABASE_URL': JSON.stringify(
      process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''
    ),
    'process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY': JSON.stringify(
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? ''
    )
  },
  resolve: {
    alias: {
      'next/link': path.join(shims, 'next-link.tsx'),
      'next/navigation': path.join(shims, 'next-navigation.tsx'),
      'next/dynamic': path.join(shims, 'next-dynamic.tsx'),
      'next/script': path.join(shims, 'next-script.tsx'),
      'next-intl': path.join(shims, 'next-intl.tsx'),
      'next-themes': path.join(shims, 'next-themes.tsx'),
      'hono/client': path.join(shims, 'hono-client.ts'),
      '@': path.join(root, 'src')
    }
  },
  ssr: {
    external: ['mtranserver'],
    resolve: {
      conditions: ['module-sync', 'import', 'node', 'default'],
      externalConditions: ['module-sync', 'import', 'node', 'default']
    }
  },
  environments: {
    client: {
      build: {
        rolldownOptions: {
          input: './src/entry-client.tsx',
          output: {
            codeSplitting: {
              groups: [
                {
                  name: 'vendor-react',
                  test: /node_modules[\\/](?:react|react-dom|react-router|react-router-dom|scheduler)[\\/]/,
                  priority: 30
                },
                {
                  name: 'vendor-editor',
                  test: /node_modules[\\/](?:@tiptap|prosemirror)[\\/]/,
                  priority: 25
                },
                {
                  name: 'vendor-media',
                  test: /node_modules[\\/](?:artplayer|hls\.js|yet-another-react-lightbox)[\\/]/,
                  priority: 25
                },
                {
                  name: 'vendor-mermaid',
                  test: /node_modules[\\/]mermaid[\\/]/,
                  priority: 25
                }
              ]
            }
          }
        }
      }
    }
  }
})
