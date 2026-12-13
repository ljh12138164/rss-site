import { parentPort } from 'node:worker_threads'
import { logNewsFailure } from '../lib/news-event-log'
import { processNewsEventBatch } from '../lib/news-event-processing'

const port = parentPort
if (!port) throw new Error('News event worker requires a parent port')

port.on('message', async () => {
  const start = performance.now()
  try {
    const batch = await processNewsEventBatch()
    console.info('news-events', {
      stage: 'batch',
      durationMs: Math.round(performance.now() - start),
      ...batch
    })
    port.postMessage(batch)
  } catch (error) {
    logNewsFailure('batch', error)
    port.postMessage(null)
  }
})
