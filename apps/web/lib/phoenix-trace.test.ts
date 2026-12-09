import http from 'node:http'
import { afterEach, describe, expect, it } from 'vitest'
import { flushPhoenixTraces, resetPhoenixTracerForTest, traceLlmCall } from './phoenix-trace'

describe('phoenix-trace', () => {
  const originalEndpoint = process.env.PHOENIX_COLLECTOR_ENDPOINT
  const originalKey = process.env.PHOENIX_API_KEY

  afterEach(async () => {
    await resetPhoenixTracerForTest()
    if (originalEndpoint === undefined) delete process.env.PHOENIX_COLLECTOR_ENDPOINT
    else process.env.PHOENIX_COLLECTOR_ENDPOINT = originalEndpoint
    if (originalKey === undefined) delete process.env.PHOENIX_API_KEY
    else process.env.PHOENIX_API_KEY = originalKey
  })

  it('acts as a zero-cost no-op when Phoenix env vars are unset', async () => {
    delete process.env.PHOENIX_COLLECTOR_ENDPOINT
    delete process.env.PHOENIX_API_KEY

    const result = await traceLlmCall(
      {
        name: 'noop.test',
        model: 'MiniCPM5-15B-A2.5B',
        feature: 'unit-test',
        input: 'hello'
      },
      async (ctx) => {
        ctx.markFirstToken()
        ctx.setOutput('world')
        ctx.setTokens({ prompt: 2, completion: 3, total: 5 })
        return 'ok'
      }
    )

    expect(result).toBe('ok')
  })

  it('exports OTLP protobuf trace with Bearer auth on flush', async () => {
    const received: Array<{
      url?: string
      auth?: string
      contentType?: string
      body: Buffer
    }> = []

    const server = http.createServer((req, res) => {
      const chunks: Buffer[] = []
      req.on('data', (chunk: Buffer) => chunks.push(chunk))
      req.on('end', () => {
        received.push({
          url: req.url,
          auth: req.headers.authorization,
          contentType: req.headers['content-type'],
          body: Buffer.concat(chunks)
        })
        res.writeHead(200)
        res.end()
      })
    })

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()))
    const address = server.address()
    if (!address || typeof address === 'string') throw new Error('Expected TCP address')

    try {
      process.env.PHOENIX_COLLECTOR_ENDPOINT = `http://127.0.0.1:${address.port}`
      process.env.PHOENIX_API_KEY = 'test-phoenix-key'

      const out = await traceLlmCall(
        {
          name: 'news.summarize',
          model: 'MiniCPM5-15B-A2.5B',
          provider: 'openai',
          feature: 'news-summary',
          target: 'mac-local',
          input: 'sample-input'
        },
        async (ctx) => {
          ctx.markFirstToken()
          ctx.setOutput('sample-output')
          ctx.setTokens({ prompt: 10, completion: 5, total: 15 })
          return 42
        }
      )

      expect(out).toBe(42)
      await flushPhoenixTraces()

      expect(received).toHaveLength(1)
      expect(received[0]?.url).toBe('/v1/traces')
      expect(received[0]?.auth).toBe('Bearer test-phoenix-key')
      expect(received[0]?.contentType).toContain('application/x-protobuf')
      const bodyText = received[0]?.body.toString('utf8') ?? ''
      expect(bodyText).toContain('rss-site')
      expect(bodyText).toContain('MiniCPM5-15B-A2.5B')
    } finally {
      await resetPhoenixTracerForTest()
      await new Promise<void>((resolve) => server.close(() => resolve()))
    }
  })

  it('rethrows business errors and never fails when collector is unreachable', async () => {
    process.env.PHOENIX_COLLECTOR_ENDPOINT = 'http://127.0.0.1:1'
    process.env.PHOENIX_API_KEY = 'test-phoenix-key'

    await expect(
      traceLlmCall(
        {
          name: 'news.fail',
          model: 'MiniCPM5-15B-A2.5B',
          feature: 'news-summary',
          input: 'boom'
        },
        async () => {
          throw new Error('business_boom')
        }
      )
    ).rejects.toThrow('business_boom')

    await expect(flushPhoenixTraces()).resolves.toBeUndefined()
  })
})
