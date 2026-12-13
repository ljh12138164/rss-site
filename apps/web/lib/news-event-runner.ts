import { Worker } from 'node:worker_threads'
import { emptyNewsBatch, processNewsEventBatch } from './news-event-processing'

type Batch = ReturnType<typeof emptyNewsBatch>
let worker: Worker | undefined
let pending: ((result: Batch | null) => void) | undefined

function startWorker(path: string) {
  const instance = new Worker(path)
  function stopped() {
    if (worker !== instance) return
    worker = undefined
    pending?.(null)
  }
  instance.on('exit', stopped)
  instance.on('error', stopped)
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
  worker ??= startWorker(path)
  const current = worker
  const result = new Promise<Batch | null>((resolve) => {
    pending = resolve
  })
  // Allow the last started item its full timeout, even near the end of the 90s batch.
  const timer = setTimeout(() => {
    worker = undefined
    pending?.(null)
    void current.terminate()
  }, 160_000)
  try {
    current.postMessage('run')
    const batch = await result
    if (!batch) throw new Error('News event worker failed')
    return batch
  } finally {
    clearTimeout(timer)
    pending = undefined
  }
}
