import { defineHandler, readBody } from 'nitro/h3'
import { looksLikeEnglish } from '../../../../src/lib/article-language'
import { BusyError, translateText, withTranslationSlot } from '../../../lib/mtran'

export default defineHandler(async (event) => {
  const body = (await readBody(event)) as {
    event?: { id: string; slug: string; title: string; summary: string }
  }
  const item = body?.event
  if (!item?.title) {
    return new Response(JSON.stringify({ error: '事件参数无效' }), {
      status: 400,
      headers: { 'content-type': 'application/json; charset=utf-8' }
    })
  }
  if (!looksLikeEnglish(`${item.title}\n${item.summary ?? ''}`)) {
    return new Response(JSON.stringify({ error: '当前事件不是英文内容' }), {
      status: 422,
      headers: { 'content-type': 'application/json; charset=utf-8' }
    })
  }
  try {
    const translation = await withTranslationSlot(async () => ({
      title: await translateText(item.title, false),
      summary: await translateText(item.summary ?? '', false)
    }))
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
    console.warn('Event translation failed', err)
    return new Response(JSON.stringify({ error: '暂时无法翻译，请稍后重试' }), {
      status: 503,
      headers: { 'content-type': 'application/json; charset=utf-8' }
    })
  }
})
