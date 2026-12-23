import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineHandler, HTTPError } from 'nitro'

// Serve the post-build generated sw.js (gitignored, absent when Nitro bakes static manifest at vite build time).
export default defineHandler(async () => {
  const mainPath = (globalThis as { __nitro_main__?: string }).__nitro_main__
  const swPath = mainPath
    ? resolve(dirname(fileURLToPath(mainPath)), '../public/sw.js')
    : resolve(process.cwd(), '.output/public/sw.js')
  try {
    const body = await readFile(swPath, 'utf8')
    return new Response(body, {
      headers: {
        'content-type': 'text/javascript; charset=utf-8',
        'cache-control': 'no-store'
      }
    })
  } catch (error) {
    if ((error as NodeJS.ErrnoException)?.code === 'ENOENT') {
      throw new HTTPError({ statusCode: 404, statusMessage: 'Service worker not found' })
    }
    throw error
  }
})
