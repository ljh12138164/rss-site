import { parentPort } from 'node:worker_threads'
import { processNewsEventBatch } from '../lib/news-event-processing'

const port = parentPort
if (!port) throw new Error('News event worker requires a parent port')

port.on('message', async () => {
  try {
    port.postMessage(await processNewsEventBatch())
  } catch {
    port.postMessage(null)
  }
})
