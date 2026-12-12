import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

// Only publish chunk names. The full server manifests contain unrelated module mappings.
export function pageScripts(entries) {
  return [
    ...new Set(
      Object.entries(entries)
        .filter(
          ([name]) => /\/app\/.+\/(layout|page|loading)$/.test(name) || name.endsWith('/app/page')
        )
        .flatMap(([, files]) => files)
        .filter((file) => /^static\/chunks\/[\w.-]+\.js$/.test(file))
        .map((file) => path.basename(file))
    )
  ]
}

const pages = new Set([
  '/page',
  '/daily/page',
  '/following/page',
  '/reading-list/page',
  '/ai/events/(timeline)/page',
  '/github/page',
  '/leaderboard/page',
  '/skills/page'
])
for (const channel of ['ai', 'technology', 'news', 'social', 'finance', 'games']) {
  pages.add(`/${channel}/page`)
  pages.add(`/${channel}/[source]/[slug]/page`)
}

export async function writeNavigationHints(dir) {
  const { config } = JSON.parse(
    await readFile(path.join(dir, 'required-server-files.json'), 'utf8')
  )
  const file = config.env.NEXT_PUBLIC_NAV_HINTS
  if (!/^navigation-[0-9a-f-]{36}\.json$/.test(file))
    throw new Error('Invalid navigation hints file')
  const hints = {}
  for (const route of pages) {
    const manifest = path.join(dir, 'server/app', `${route}_client-reference-manifest.js`)
    await import(pathToFileURL(manifest).href)
    const key = route.replace('/(timeline)', '').replace(/\/page$/, '') || '/'
    hints[key] = pageScripts(globalThis.__RSC_MANIFEST[route].entryJSFiles)
  }
  await writeFile(path.join(dir, 'static', file), JSON.stringify(hints))
}
