import { access, readdir } from 'node:fs/promises'
import path from 'node:path'

// Pure mtranserver wrapper kept inside apps/web-nitro with ZERO DB/Redis dependencies.
// Go (rss-api-go) owns reading signal_articles and caching results in Redis.
const packageEngineIdleSeconds = Math.max(
  60,
  Number.parseInt(process.env.MT_WORKER_IDLE_SECONDS ?? '600', 10) || 600
)
const packageEngineCacheSize = Math.max(
  64,
  Number.parseInt(process.env.MT_CACHE_SIZE ?? '512', 10) || 512
)
let mtranPromise: Promise<any> | undefined
let activeCount = 0
const maxConcurrent = 2

async function hasCachedModel(configDir: string, modelDir: string) {
  try {
    await access(path.join(configDir, 'records.json'))
    const files = await readdir(path.join(modelDir, 'en_zh'))
    return files.length > 0
  } catch {
    return false
  }
}

async function getEngine() {
  if (!mtranPromise) {
    mtranPromise = (async () => {
      const configDir = process.env.MT_CONFIG_DIR ?? path.join(process.cwd(), '.mtran', 'config')
      const modelDir = process.env.MT_MODEL_DIR ?? path.join(process.cwd(), '.mtran', 'models')
      const offline =
        process.env.MT_OFFLINE === 'true'
          ? true
          : process.env.MT_OFFLINE === 'false'
            ? false
            : await hasCachedModel(configDir, modelDir)
      process.env.MT_CACHE_SIZE ??= String(packageEngineCacheSize)
      const { MTran } = (await import('mtranserver')) as unknown as {
        MTran: new (opts: Record<string, unknown>) => any
      }
      const engine = new MTran({
        configDir,
        modelDir,
        enableOfflineMode: offline,
        cacheSize: packageEngineCacheSize,
        checkUpdate: false,
        fullwidthZhPunctuation: false,
        logConsole: false,
        logToFile: false,
        maxSentenceLength: 2048,
        workerIdleTimeout: packageEngineIdleSeconds
      })
      await engine.init()
      if (!offline) await engine.downloadModel('en', 'zh')
      return engine
    })().catch((err) => {
      mtranPromise = undefined
      throw err
    })
  }
  return mtranPromise
}

export class BusyError extends Error {}

export function shouldTranslateHtmlBlock(block: string): boolean {
  if (/^<(?:pre|math)\b/i.test(block)) return false
  const plainText = block.replace(/<[^>]*>/g, '').trim()
  return /[A-Za-z]/.test(plainText)
}

export async function translateText(text: string, html = false): Promise<string> {
  if (!text.trim()) return ''
  const engine = await getEngine()
  return engine.translate('en', 'zh', text, html)
}

export async function withTranslationSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (activeCount >= maxConcurrent) throw new BusyError('busy')
  activeCount++
  try {
    return await fn()
  } finally {
    activeCount--
  }
}
