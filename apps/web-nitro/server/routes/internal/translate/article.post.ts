import { defineHandler, readBody } from 'nitro/h3'
import { splitHtmlBlocks } from '../../../../src/lib/article-bilingual'
import { looksLikeEnglish } from '../../../../src/lib/article-language'
import {
  BusyError,
  shouldTranslateHtmlBlock,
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
  const contentHtml = article.contentHtml?.trim() ?? ''
  if (!looksLikeEnglish(`${article.title}\n${contentHtml || article.summary || ''}`)) {
    return new Response(JSON.stringify({ error: '当前文章不是英文内容' }), {
      status: 422,
      headers: { 'content-type': 'application/json; charset=utf-8' }
    })
  }

  const blocks = contentHtml ? splitHtmlBlocks(contentHtml) : []
  const streaming =
    body.streaming || event.req.headers.get('accept')?.includes('application/x-ndjson')
  if (streaming) {
    const encoder = new TextEncoder()
    const stream = new ReadableStream({
      async start(controller) {
        const send = (payload: unknown) =>
          controller.enqueue(encoder.encode(`${JSON.stringify(payload)}\n`))
        try {
          await withTranslationSlot(async () => {
            const title = (await translateText(article.title, false)).trim() || article.title
            send({ type: 'title', title, total: blocks.length })
            const translatedBlocks: string[] = []
            for (let i = 0; i < blocks.length; i++) {
              const block = blocks[i]
              const html = shouldTranslateHtmlBlock(block)
                ? (await translateText(block, true)) || block
                : block
              translatedBlocks.push(html)
              send({ type: 'block', index: i, html, completed: i + 1, total: blocks.length })
            }
            let summary: string | null = null
            if (!blocks.length && article.summary) {
              const translatedSummary = (await translateText(article.summary, false)).trim()
              if (translatedSummary) {
                summary = translatedSummary
                send({ type: 'summary', summary })
              }
            }
            send({
              type: 'done',
              translation: {
                title,
                contentHtml: translatedBlocks.length ? translatedBlocks.join('') : null,
                summary
              }
            })
          })
        } catch (err) {
          if (!(err instanceof BusyError)) console.warn('Article translation failed', err)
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
      const title = (await translateText(article.title, false)).trim() || article.title
      let translatedHtml: string | null = null
      if (blocks.length > 0) {
        const translatedBlocks: string[] = []
        for (const block of blocks) {
          translatedBlocks.push(
            shouldTranslateHtmlBlock(block) ? (await translateText(block, true)) || block : block
          )
        }
        translatedHtml = translatedBlocks.join('') || null
      }
      const summary =
        !blocks.length && article.summary
          ? (await translateText(article.summary, false)).trim() || null
          : null
      return { title, contentHtml: translatedHtml, summary }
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
    console.warn('Article translation failed', err)
    return new Response(JSON.stringify({ error: '暂时无法翻译，请稍后重试' }), {
      status: 503,
      headers: { 'content-type': 'application/json; charset=utf-8' }
    })
  }
})
