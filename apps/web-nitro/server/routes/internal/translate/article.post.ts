import { defineHandler, readBody } from 'nitro/h3'
import {
  BusyError,
  looksEnglish,
  splitBlocks,
  translateText,
  withTranslationSlot
} from '../../../lib/mtran'

export default defineHandler(async (event) => {
  const body = (await readBody(event)) as {
    article?: { id: string; title: string; summary: string | null; contentHtml: string | null }
    streaming?: boolean
  }
  const article = body?.article
  if (!article?.title) {
    return new Response(JSON.stringify({ error: '文章参数无效' }), {
      status: 400,
      headers: { 'content-type': 'application/json; charset=utf-8' }
    })
  }
  const plainSample = `${article.title} ${article.summary ?? ''} ${(article.contentHtml ?? '').replace(/<[^>]+>/g, ' ').slice(0, 1200)}`
  if (!looksEnglish(plainSample)) {
    return new Response(JSON.stringify({ error: '当前文章不是英文内容' }), {
      status: 422,
      headers: { 'content-type': 'application/json; charset=utf-8' }
    })
  }

  const streaming =
    body.streaming || event.req.headers.get('accept')?.includes('application/x-ndjson')
  if (streaming) {
    const encoder = new TextEncoder()
    const blocks = splitBlocks(article.contentHtml ?? '')
    const stream = new ReadableStream({
      async start(controller) {
        const send = (payload: unknown) =>
          controller.enqueue(encoder.encode(`${JSON.stringify(payload)}\n`))
        try {
          await withTranslationSlot(async () => {
            const title = await translateText(article.title, false)
            send({ type: 'title', title, total: blocks.length })
            const translatedBlocks: string[] = []
            for (let i = 0; i < blocks.length; i++) {
              const html = await translateText(blocks[i], true)
              translatedBlocks.push(html)
              send({ type: 'block', index: i, html, completed: i + 1, total: blocks.length })
            }
            const summary = article.summary ? await translateText(article.summary, false) : null
            if (summary) send({ type: 'summary', summary })
            send({
              type: 'done',
              translation: {
                title,
                contentHtml: translatedBlocks.length ? translatedBlocks.join('\n') : null,
                summary
              }
            })
          })
        } catch (err) {
          send({
            type: 'error',
            error:
              err instanceof BusyError ? '翻译任务较多，请稍后重试' : '暂时无法翻译，请稍后重试'
          })
        } finally {
          controller.close()
        }
      }
    })
    return new Response(stream, {
      headers: {
        'content-type': 'application/x-ndjson; charset=utf-8',
        'cache-control': 'no-store',
        'x-accel-buffering': 'no'
      }
    })
  }

  try {
    const translation = await withTranslationSlot(async () => {
      const title = await translateText(article.title, false)
      const contentHtml = article.contentHtml
        ? await translateText(article.contentHtml, true)
        : null
      const summary = article.summary ? await translateText(article.summary, false) : null
      return { title, contentHtml, summary }
    })
    return new Response(JSON.stringify({ translation }), {
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
    })
  } catch (err) {
    if (err instanceof BusyError) {
      return new Response(JSON.stringify({ error: '翻译任务较多，请稍后重试' }), {
        status: 429,
        headers: { 'content-type': 'application/json; charset=utf-8' }
      })
    }
    return new Response(JSON.stringify({ error: '暂时无法翻译，请稍后重试' }), {
      status: 503,
      headers: { 'content-type': 'application/json; charset=utf-8' }
    })
  }
})
