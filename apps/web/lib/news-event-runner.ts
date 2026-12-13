import { Worker } from 'node:worker_threads'
import { logNewsFailure } from './news-event-log'
import { emptyNewsBatch, processNewsEventBatch } from './news-event-processing'

type Batch = ReturnType<typeof emptyNewsBatch>
let worker: Worker | undefined
let pending: ((result: Batch | null) => void) | undefined
let consecutiveTimeouts = 0
let retryAt = 0

function startWorker(path: string) {
  const options = { workerData: { rssSiteRole: 'news-events' }, smol: true }
  const instance = new Worker(path, options)
  function stopped() {
    if (worker !== instance) return
    worker = undefined
    pending?.(null)
  }
  instance.on('exit', (code) => {
    if (worker === instance && (pending || code !== 0))
      console.error('news-events', { stage: 'exit', code })
    stopped()
  })
  instance.on('error', (error) => {
    logNewsFailure('worker', error)
    stopped()
  })
  instance.on('message', (batch: Batch | null) => {
    if (worker === instance) pending?.(batch)
  })
  return instance
}

export async function runNewsEventBatch() {
  const path = process.env.NEWS_EVENT_WORKER_PATH
  if (!path) return processNewsEventBatch()
  // Skip overlapping ticks just like a busy database lease. Only the caller that ran the job publishes.
  if (pending) return emptyNewsBatch()
  if (Date.now() < retryAt) {
    console.warn('news-events', { stage: 'cooldown', retryAt })
    throw new Error('News event worker cooldown')
  }
  try {
    worker ??= startWorker(path)
  } catch (error) {
    logNewsFailure('start', error)
    throw error
  }
  const current = worker
  const result = new Promise<Batch | null>((resolve) => {
    pending = resolve
  })
  // Allow the last started item its full timeout, even near the end of the 90s batch.
  const timer = setTimeout(() => {
    // Avoid rebuilding a cold index on every tick after consecutive hard timeouts.
    consecutiveTimeouts++
    const delayMs =
      consecutiveTimeouts === 1 ? 0 : 120_000 * 2 ** Math.min(consecutiveTimeouts - 2, 2)
    retryAt = Date.now() + delayMs
    console.error('news-events', { stage: 'timeout', consecutiveTimeouts, delayMs })
    worker = undefined
    pending?.(null)
    void current.terminate()
  }, 160_000)
  try {
    try {
      current.postMessage('run')
    } catch (error) {
      worker = undefined
      logNewsFailure('dispatch', error)
      void current.terminate()
      throw error
    }
    const batch = await result
    if (!batch) throw new Error('News event worker failed')
    consecutiveTimeouts = 0
    retryAt = 0
    return batch
  } finally {
    clearTimeout(timer)
    pending = undefined
  }
}
