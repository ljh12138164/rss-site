import { EventEmitter } from 'node:events'
import { afterEach, expect, it, vi } from 'vitest'
import { emptyNewsBatch } from './news-event-processing'
import { runNewsEventBatch } from './news-event-runner'

const workers: FakeWorker[] = []
class FakeWorker extends EventEmitter {
  constructor() {
    super()
    workers.push(this)
  }
  postMessage = vi.fn()
  terminate = vi.fn()
}
vi.mock('node:worker_threads', () => ({
  get Worker() {
    return FakeWorker
  }
}))

afterEach(() => {
  workers.at(-1)?.emit('exit', 0)
  workers.length = 0
  vi.unstubAllEnvs()
  vi.useRealTimers()
})

it('keeps a single warm worker and publishes each result only once', async () => {
  vi.stubEnv('NEWS_EVENT_WORKER_PATH', 'worker')
  const first = runNewsEventBatch()
  expect(await runNewsEventBatch()).toEqual(emptyNewsBatch())
  const worker = workers[0]
  expect(worker.postMessage).toHaveBeenCalledTimes(1)
  worker.emit('message', { ...emptyNewsBatch(), advanced: 1 })
  expect((await first).advanced).toBe(1)
  const second = runNewsEventBatch()
  expect(workers).toHaveLength(1)
  worker.emit('message', emptyNewsBatch())
  expect(await second).toEqual(emptyNewsBatch())
})

it('recovers after worker exit or timeout and ignores a late response', async () => {
  vi.useFakeTimers()
  vi.stubEnv('NEWS_EVENT_WORKER_PATH', 'worker')
  const first = runNewsEventBatch()
  workers[0].emit('exit', 1)
  await expect(first).rejects.toThrow('worker failed')
  const stuck = runNewsEventBatch()
  vi.advanceTimersByTime(160_000)
  await expect(stuck).rejects.toThrow('worker failed')
  expect(workers[1].terminate).toHaveBeenCalledOnce()
  const last = runNewsEventBatch()
  workers[1].emit('message', null)
  workers[2].emit('message', emptyNewsBatch())
  expect(await last).toEqual(emptyNewsBatch())
})
