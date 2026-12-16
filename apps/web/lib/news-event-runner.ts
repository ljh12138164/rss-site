import { Worker } from 'node:worker_threads'
import { logNewsFailure } from './news-event-log'
import { emptyNewsBatch, processNewsEventBatch } from './news-event-processing'

type Batch = ReturnType<typeof emptyNewsBatch>
type Run = {
  resolve: (result: Batch | null) => void
  timer?: ReturnType<typeof setTimeout>
  phase: 'running' | 'draining' | 'terminating'
}
let worker: Worker | undefined
let active: Run | undefined
let lateBatch: Batch | undefined
let consecutiveTimeouts = 0
let retryAt = 0

const RESPONSE_TIMEOUT_MS = 160_000
const DRAIN_TIMEOUT_MS = 90_000

function finish(batch: Batch | null) {
  const run = active
  if (!run) return
  active = undefined
  clearTimeout(run.timer)
  if (batch) {
    consecutiveTimeouts = 0
    retryAt = 0
  }
  if (run.phase === 'running') run.resolve(batch)
  // Return delayed DB work to the next tick so its list invalidation still happens once.
  else if (batch) lateBatch = batch
}

function startWorker(path: string) {
  const options = { workerData: { rssSiteRole: 'news-events' }, smol: true }
  const instance = new Worker(path, options)
  function stopped() {
    if (worker !== instance) return
    worker = undefined
    finish(null)
  }
  instance.on('exit', (code) => {
    if (worker === instance && (active || code !== 0))
      console.error('news-events', { stage: 'exit', code })
    stopped()
  })
  instance.on('error', (error) => {
    if (worker !== instance) return
    logNewsFailure('worker', error)
    stopped()
  })
  instance.on('message', (batch: Batch | null) => {
    if (worker !== instance) return
    if (active?.phase === 'terminating') {
      if (batch) lateBatch = batch
      return
    }
    finish(batch)
  })
  return instance
}

function hardTimeout(current: Worker, run: Run) {
  if (worker !== current || active !== run) return
  run.phase = 'terminating'
  consecutiveTimeouts++
  const delayMs =
    consecutiveTimeouts === 1 ? 0 : 120_000 * 2 ** Math.min(consecutiveTimeouts - 2, 2)
  retryAt = Date.now() + delayMs
  console.error('news-events', { stage: 'timeout', consecutiveTimeouts, delayMs })
  // Keep the dispatch gate closed until termination completes; do not start a parallel cold rebuild.
  void current
    .terminate()
    .then(() => {
      if (worker === current) {
        worker = undefined
        finish(null)
      }
    })
    .catch((error) => logNewsFailure('terminate', error))
}

export async function runNewsEventBatch() {
  const path = process.env.NEWS_EVENT_WORKER_PATH
  if (!path) return processNewsEventBatch()
  // A timed-out caller does not imply the worker stopped. Do not enqueue a second run.
  if (active) return emptyNewsBatch()
  if (lateBatch) {
    const batch = lateBatch
    lateBatch = undefined
    return batch
  }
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
    const run: Run = { resolve, phase: 'running' }
    active = run
    run.timer = setTimeout(() => {
      // Keep pg_cron's 180s HTTP budget, but allow a slow worker to recover its warm index.
      run.phase = 'draining'
      run.timer = setTimeout(() => hardTimeout(current, run), DRAIN_TIMEOUT_MS)
      console.warn('news-events', { stage: 'draining', graceMs: DRAIN_TIMEOUT_MS })
      resolve(null)
    }, RESPONSE_TIMEOUT_MS)
  })
  try {
    current.postMessage('run')
  } catch (error) {
    worker = undefined
    finish(null)
    logNewsFailure('dispatch', error)
    void current.terminate().catch((failure) => logNewsFailure('terminate', failure))
    throw error
  }
  const batch = await result
  if (!batch) throw new Error('News event worker failed')
  return batch
}
