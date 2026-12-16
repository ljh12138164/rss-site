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
  terminate = vi.fn(async () => 0)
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
  vi.restoreAllMocks()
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

it('reuses a draining worker and returns its late result once without sending overlapping work', async () => {
  vi.useFakeTimers()
  vi.stubEnv('NEWS_EVENT_WORKER_PATH', 'worker')
  const first = runNewsEventBatch()
  const rejection = expect(first).rejects.toThrow('worker failed')
  vi.advanceTimersByTime(160_000)
  await rejection
  const worker = workers[0]
  expect(worker.terminate).not.toHaveBeenCalled()
  expect(await runNewsEventBatch()).toEqual(emptyNewsBatch())
  expect(worker.postMessage).toHaveBeenCalledTimes(1)
  const late = { ...emptyNewsBatch(), advanced: 2 }
  worker.emit('message', late)
  vi.advanceTimersByTime(90_000)
  expect(worker.terminate).not.toHaveBeenCalled()
  expect(await runNewsEventBatch()).toEqual(late)
  expect(worker.postMessage).toHaveBeenCalledTimes(1)

  const next = runNewsEventBatch()
  expect(workers).toHaveLength(1)
  expect(worker.postMessage).toHaveBeenCalledTimes(2)
  worker.emit('message', emptyNewsBatch())
  expect(await next).toEqual(emptyNewsBatch())
})

it('recovers after worker exit or hard timeout and ignores a stale response', async () => {
  vi.useFakeTimers()
  vi.stubEnv('NEWS_EVENT_WORKER_PATH', 'worker')
  const first = runNewsEventBatch()
  workers[0].emit('exit', 1)
  await expect(first).rejects.toThrow('worker failed')
  const stuck = runNewsEventBatch()
  vi.advanceTimersByTime(160_000)
  await expect(stuck).rejects.toThrow('worker failed')
  expect(workers[1].terminate).not.toHaveBeenCalled()
  const termination = Promise.withResolvers<number>()
  workers[1].terminate.mockReturnValueOnce(termination.promise)
  vi.advanceTimersByTime(90_000)
  expect(workers[1].terminate).toHaveBeenCalledOnce()
  expect(await runNewsEventBatch()).toEqual(emptyNewsBatch())
  expect(workers).toHaveLength(2)
  workers[1].emit('message', { ...emptyNewsBatch(), advanced: 1 })
  expect(await runNewsEventBatch()).toEqual(emptyNewsBatch())
  termination.resolve(0)
  await termination.promise
  expect((await runNewsEventBatch()).advanced).toBe(1)
  const last = runNewsEventBatch()
  workers[1].emit('message', null)
  workers[2].emit('message', emptyNewsBatch())
  expect(await last).toEqual(emptyNewsBatch())
})

it('backs off only after consecutive watchdog timeouts and resets after recovery', async () => {
  vi.useFakeTimers()
  vi.stubEnv('NEWS_EVENT_WORKER_PATH', 'worker')
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const timeout = async () => {
    const pending = runNewsEventBatch()
    vi.advanceTimersByTime(160_000)
    await expect(pending).rejects.toThrow('worker failed')
    vi.advanceTimersByTime(90_000)
  }
  await timeout()
  for (const delay of [120_000, 240_000, 480_000, 480_000]) {
    await timeout()
    const count = workers.length
    vi.advanceTimersByTime(delay - 1)
    await expect(runNewsEventBatch()).rejects.toThrow('cooldown')
    expect(workers).toHaveLength(count)
    vi.advanceTimersByTime(1)
  }
  const recovered = runNewsEventBatch()
  workers.at(-1)?.emit('message', emptyNewsBatch())
  await expect(recovered).resolves.toEqual(emptyNewsBatch())
  await timeout()
  const normal = runNewsEventBatch()
  workers.at(-1)?.emit('message', emptyNewsBatch())
  await expect(normal).resolves.toEqual(emptyNewsBatch())
})

it('logs worker failure categories without passing through error details', async () => {
  vi.stubEnv('NEWS_EVENT_WORKER_PATH', 'worker')
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  const pending = runNewsEventBatch()
  workers[0].emit(
    'error',
    Object.assign(new Error('private text'), { code: 'ENOENT', detail: 'private text' })
  )
  await expect(pending).rejects.toThrow('worker failed')
  expect(JSON.stringify(log.mock.calls)).toContain('ENOENT')
  expect(JSON.stringify(log.mock.calls)).not.toContain('private text')
})
