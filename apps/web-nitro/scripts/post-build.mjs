import fs from 'node:fs/promises'
import path from 'node:path'
import { generateSW } from 'workbox-build'

const MONETAG_SW_SNIPPET = `self.options = {
    "domain": "3nbf4.com",
    "zoneId": 12146646
}
self.lary = ""
importScripts('https://3nbf4.com/act/files/service-worker.min.js?r=sw')`

const webDir = path.resolve(import.meta.dirname, '..')
const pubDir = path.join(webDir, '.output', 'public')
const swPath = path.join(pubDir, 'sw.js')

const exists = await fs.access(pubDir).then(
  () => true,
  () => false
)
if (!exists) {
  console.warn('[post-build] .output/public missing, skipping sw.js generation')
  process.exit(0)
}

const { count, size } = await generateSW({
  globDirectory: pubDir,
  globPatterns: ['offline.html'],
  swDest: swPath,
  inlineWorkboxRuntime: true,
  sourcemap: false,
  cleanupOutdatedCaches: true,
  clientsClaim: true,
  skipWaiting: false
})
const current = await fs.readFile(swPath, 'utf8')
if (!current.includes('3nbf4.com')) {
  await fs.writeFile(swPath, `${MONETAG_SW_SNIPPET}\n${current}`, 'utf8')
}
console.log(`[post-build] Generated sw.js: ${count} precached, ${size} bytes`)
