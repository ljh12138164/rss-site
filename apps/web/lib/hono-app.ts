import { createHash, randomUUID, timingSafeEqual } from 'node:crypto'
import { getSignalSource, isSignalSourceId, listSignalSources } from '@rss-site/signals'
import { sql } from 'drizzle-orm'
import { Hono } from 'hono'
import { validator } from 'hono/validator'
import { revalidatePath, revalidateTag } from 'next/cache'
import { after } from 'next/server'
import { MAX_ARTICLE_HTML_BYTES } from '../../../shared/article-limits'
import { isReportDate, shanghaiDate } from '../../../shared/daily-report'
import { validSkillId } from '../../../shared/skills'
import { getAdminDataClient, getAdminIdentity } from './admin-supabase'
import { getEvent, getEventPage, parseEventCursor, validEventSlug } from './ai-events'
import { articleSource } from './article-route'
import type { SearchArticle } from './article-search'
import {
  parseSearchScope,
  SEARCH_PAGE_SIZE,
  searchExcerpt,
  searchValidation
} from './article-search'
import {
  requestArticleSummary,
  requestArticleSummaryStream,
  SummaryRequestError
} from './article-summary'
import {
  TranslationBusyError,
  translateArticleOnce,
  translateEventOnce
} from './article-translation'
import { editAdminArticle, listAdminArticles, readIngestionHealth } from './business-admin'
import { readBusinessRows } from './business-db'
import { CACHE_HEADERS } from './cache'
import { publishContent } from './content-publication'
import { updateContent } from './content-update'
import {
  type ArticleFilter,
  getHomeArticles,
  parseArticleFilter,
  parseHomeCursor
} from './home-articles'
import { listNewsEvents, newsEventQueue, resolveSuggestion } from './news-event-repository'
import { readNewsSummary } from './news-summary-cache'
import { getNewsArticle } from './signal-article'
import { isSiteLocale } from './site-locale'

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const summaryInput = validator('json', (value, c) => {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    return c.json({ error: '文章参数无效' }, 400)
  const input = value as Record<string, unknown>
  if (
    Object.keys(input).some((key) => key !== 'id' && key !== 'locale') ||
    ('locale' in input && !isSiteLocale(input.locale)) ||
    typeof input.id !== 'string' ||
    !uuidPattern.test(input.id)
  )
    return c.json({ error: '文章参数无效' }, 400)
  return {
    id: input.id.toLowerCase(),
    locale: isSiteLocale(input.locale) ? input.locale : undefined
  }
})

const skillSummaryInput = validator('json', (value, c) => {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    return c.json({ error: 'Skill 参数无效' }, 400)
  const input = value as Record<string, unknown>
  if (
    Object.keys(input).some((key) => key !== 'id' && key !== 'locale') ||
    ('locale' in input && !isSiteLocale(input.locale)) ||
    typeof input.id !== 'string' ||
    !validSkillId(input.id)
  )
    return c.json({ error: 'Skill 参数无效' }, 400)
  return { id: input.id, locale: isSiteLocale(input.locale) ? input.locale : undefined }
})

const editInput = validator('json', (value, c) => {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    return c.json({ error: '编辑内容无效' }, 400)
  const input = value as Record<string, unknown>
  if (
    Object.keys(input).some(
      (key) =>
        ![
          'title',
          'summary',
          'contentHtml',
          'imageUrl',
          'author',
          'publishedAt',
          'isPinned'
        ].includes(key)
    ) ||
    typeof input.title !== 'string' ||
    !input.title.trim() ||
    input.title.length > 500 ||
    (input.summary !== null && typeof input.summary !== 'string') ||
    (input.contentHtml !== null && typeof input.contentHtml !== 'string') ||
    (typeof input.contentHtml === 'string' &&
      Buffer.byteLength(input.contentHtml, 'utf8') > MAX_ARTICLE_HTML_BYTES) ||
    (input.imageUrl !== null &&
      (typeof input.imageUrl !== 'string' || !/^https?:\/\//.test(input.imageUrl))) ||
    (input.author !== null && typeof input.author !== 'string') ||
    (input.publishedAt !== null &&
      (typeof input.publishedAt !== 'string' || !Number.isFinite(Date.parse(input.publishedAt)))) ||
    typeof input.isPinned !== 'boolean'
  )
    return c.json({ error: '编辑内容无效' }, 400)
  return {
    title: input.title.trim(),
    summary: input.summary as string | null,
    contentHtml: input.contentHtml as string | null,
    imageUrl: input.imageUrl as string | null,
    author: input.author as string | null,
    publishedAt: input.publishedAt as string | null,
    isPinned: input.isPinned
  }
})

const translationInput = validator('json', (value, c) => {
  if (!value || typeof value !== 'object') return c.json({ error: '请求格式无效' }, 400)
  const { id, source } = value as Record<string, unknown>
  if (typeof id !== 'string' || !uuidPattern.test(id) || typeof source !== 'string') {
    return c.json({ error: '文章参数无效' }, 400)
  }
  return { id: id.toLowerCase(), source }
})

const eventTranslationInput = validator('json', (value, c) => {
  if (!value || typeof value !== 'object') return c.json({ error: '请求格式无效' }, 400)
  const { slug } = value as Record<string, unknown>
  if (typeof slug !== 'string' || !validEventSlug(slug)) {
    return c.json({ error: '事件参数无效' }, 400)
  }
  return { slug }
})

export const app = new Hono()
  .basePath('/api')
  .post('/skills/summarize', skillSummaryInput, async (c) => {
    c.header('Cache-Control', 'no-store')
    const { id, locale } = c.req.valid('json')
    try {
      if (c.req.header('accept')?.includes('application/x-ndjson'))
        return await requestArticleSummaryStream(id, c.req.raw.signal, 'skill', locale)
      const summary = await requestArticleSummary(id, c.req.raw.signal, 'skill', locale)
      return c.json({ summary }, 200)
    } catch (error) {
      if (error instanceof SummaryRequestError && error.status === 404)
        return c.json({ error: 'Skill 未找到' }, 404)
      if (error instanceof SummaryRequestError && error.status === 422)
        return c.json({ error: '暂未收录 SKILL.md，无法生成总结' }, 422)
      if (error instanceof SummaryRequestError && error.status === 413)
        return c.json({ error: 'SKILL.md 内容过长，请阅读原文' }, 413)
      if (error instanceof SummaryRequestError && error.status === 429)
        return c.json({ error: '总结任务较多，请稍后重试' }, 429)
      return c.json({ error: '总结服务暂不可用，请检查 ai-base 配置或稍后重试' }, 503)
    }
  })
  .get('/news/summary/:id', async (c) => {
    c.header('Cache-Control', 'no-store')
    const id = c.req.param('id')
    if (!uuidPattern.test(id)) return c.json({ error: 'invalid_article' }, 400)
    return c.json({ summary: await readNewsSummary(id) })
  })
  .post('/articles/summarize', summaryInput, async (c) => {
    c.header('Cache-Control', 'no-store')
    const { id, locale } = c.req.valid('json')
    try {
      if (c.req.header('accept')?.includes('application/x-ndjson'))
        return await requestArticleSummaryStream(id, c.req.raw.signal, 'article', locale)
      const summary = await requestArticleSummary(id, c.req.raw.signal, 'article', locale)
      return c.json({ summary }, 200)
    } catch (error) {
      if (error instanceof SummaryRequestError && error.status === 404)
        return c.json({ error: '文章不存在' }, 404)
      if (error instanceof SummaryRequestError && error.status === 429)
        return c.json({ error: '总结任务较多，请稍后重试' }, 429)
      if (error instanceof SummaryRequestError && error.status === 422)
        return c.json({ error: '文章内容少于 200 字，无需生成总结' }, 422)
      if (error instanceof SummaryRequestError && error.status === 413)
        return c.json({ error: '文章内容超过总结长度限制，请查看原文' }, 413)
      return c.json({ error: '暂时无法生成总结，请稍后重试' }, 503)
    }
  })
  .post('/articles/translate', translationInput, async (c) => {
    const { id, source } = c.req.valid('json')
    const entry = articleSource(source)
    if (!entry) return c.json({ error: '文章来源无效' }, 400)

    try {
      const article = await getNewsArticle(id, entry.source.id)
      if (!article) return c.json({ error: '文章不存在' }, 404)
      const translation = await translateArticleOnce(article, entry.section.id)
      return c.json({ translation }, 200)
    } catch (error) {
      if (error instanceof TranslationBusyError) {
        return c.json({ error: '翻译任务较多，请稍后重试' }, 429)
      }
      if (error instanceof Error && error.message === 'ARTICLE_NOT_ENGLISH') {
        return c.json({ error: '当前文章不是英文内容' }, 422)
      }
      return c.json({ error: '暂时无法翻译，请稍后重试' }, 503)
    }
  })
  .post('/events/translate', eventTranslationInput, async (c) => {
    const { slug } = c.req.valid('json')

    try {
      const event = await getEvent(slug)
      if (!event) return c.json({ error: '事件不存在' }, 404)
      const translation = await translateEventOnce(event)
      return c.json({ translation }, 200)
    } catch (error) {
      if (error instanceof TranslationBusyError) {
        return c.json({ error: '翻译任务较多，请稍后重试' }, 429)
      }
      if (error instanceof Error && error.message === 'EVENT_NOT_ENGLISH') {
        return c.json({ error: '当前事件不是英文内容' }, 422)
      }
      return c.json({ error: '暂时无法翻译，请稍后重试' }, 503)
    }
  })
  .get('/articles', async (c) => {
    let filter: ArticleFilter
    let cursor: ReturnType<typeof parseHomeCursor> | null
    try {
      const value = c.req.query('cursor')
      cursor = value === undefined ? null : parseHomeCursor(value)
      filter = parseArticleFilter(
        c.req.query('section') ?? null,
        c.req.query('source') ?? null,
        c.req.query('sources') ?? null
      )
    } catch {
      return c.json({ error: '分页位置无效，请刷新页面。' }, 400)
    }
    try {
      c.header('Cache-Control', 'no-store')
      return c.json(await getHomeArticles(cursor, c.req.raw.signal, filter))
    } catch {
      return c.json({ error: '暂时无法加载，请稍后重试。' }, 503)
    }
  })
  .get('/events', async (c) => {
    const cursor = c.req.query('cursor') ?? null
    try {
      parseEventCursor(cursor)
    } catch {
      return c.json({ error: 'Invalid cursor' }, 400)
    }
    try {
      c.header('Cache-Control', 'no-store')
      return c.json(await getEventPage(cursor))
    } catch {
      return c.json({ error: 'Events unavailable' }, 503)
    }
  })
  .get('/search', async (c) => {
    const query = (c.req.query('q') ?? '').trim()
    const page = Number(c.req.query('page') ?? '0')
    const validation = searchValidation(query)
    if (validation || !Number.isInteger(page) || page < 0 || page > 49)
      return c.json({ error: validation ?? '页码无效' }, 400)
    let scope: ReturnType<typeof parseSearchScope>
    try {
      scope = parseSearchScope(
        c.req.query('section') ?? null,
        c.req.query('source') ?? null,
        c.req.query('range'),
        c.req.query('at')
      )
    } catch {
      return c.json({ error: '搜索筛选条件无效' }, 400)
    }
    try {
      const sourceIds = listSignalSources({ isArticle: true }).map((source) => source.id)
      const pattern = `%${query.replace(/[\\%_]/g, '\\$&')}%`
      c.req.raw.signal.throwIfAborted()
      const data = await readBusinessRows<SearchArticle>(sql`
        select id,title,summary,source,section,url,published_at from signal_articles
        where source in (${sql.join(
          sourceIds.map((id) => sql`${id}`),
          sql`, `
        )})
          and (title ilike ${pattern} or summary ilike ${pattern})
          ${scope.section ? sql`and section=${scope.section.slice(1)}` : sql``}
          ${scope.source ? sql`and source=${scope.source}` : sql``}
          ${c.req.query('at') ? sql`and first_seen_at<=${scope.at}::timestamptz` : sql``}
          ${scope.since ? sql`and published_at between ${scope.since}::timestamptz and ${scope.at}::timestamptz` : sql``}
        order by published_at desc nulls last,id limit ${SEARCH_PAGE_SIZE + 1} offset ${page * SEARCH_PAGE_SIZE}`)
      c.header('Cache-Control', 'public, max-age=30, s-maxage=30')
      return c.json({
        items: (data ?? []).slice(0, SEARCH_PAGE_SIZE).map((item) => ({
          ...item,
          summary: item.summary ? searchExcerpt(item.summary, query) : null
        })),
        hasMore: (data?.length ?? 0) > SEARCH_PAGE_SIZE && page < 49
      })
    } catch {
      return c.json({ error: '暂时无法搜索，请稍后重试' }, 503)
    }
  })
  .post('/revalidate', async (c) => {
    const secret = process.env.REVALIDATE_SECRET
    if (!secret) return c.json({ error: 'Revalidation is not configured' }, 503)
    const authorization = c.req.header('authorization')
    if (
      !authorization?.startsWith('Bearer ') ||
      !timingSafeEqual(
        createHash('sha256').update(authorization.slice(7)).digest(),
        createHash('sha256').update(secret).digest()
      )
    )
      return c.json({ error: 'Unauthorized' }, 401)

    let section: string | undefined
    let source: string | undefined
    let eventSlugs: string[] = []
    let skillIds: string[] = []
    let dailyReportDate: string | undefined
    let home = false
    let publicationId = randomUUID()
    try {
      const input = await c.req.json()
      if (
        !input ||
        typeof input !== 'object' ||
        Array.isArray(input) ||
        Object.keys(input).some(
          (key) =>
            ![
              'section',
              'source',
              'events',
              'skills',
              'batchId',
              'dailyReportDate',
              'home'
            ].includes(key)
        )
      )
        throw new Error('Invalid scope')
      if (input.batchId !== undefined) {
        if (
          typeof input.batchId !== 'string' ||
          !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(input.batchId)
        )
          throw new Error('Invalid batch')
        publicationId = input.batchId
      }
      if (input.home !== undefined) {
        if (
          input.home !== true ||
          ['section', 'source', 'events', 'skills', 'dailyReportDate'].some((key) => key in input)
        )
          throw new Error('Invalid home scope')
        home = true
      }
      if (input.dailyReportDate !== undefined) {
        if (
          !isReportDate(input.dailyReportDate) ||
          input.dailyReportDate > shanghaiDate() ||
          ['section', 'source', 'events', 'skills', 'home'].some((key) => key in input)
        )
          throw new Error('Invalid daily report scope')
        dailyReportDate = input.dailyReportDate
      }
      if (input.events !== undefined) {
        if (
          !Array.isArray(input.events) ||
          input.events.length > 100 ||
          !input.events.every((slug: unknown) => typeof slug === 'string' && validEventSlug(slug))
        )
          throw new Error('Invalid events')
        eventSlugs = [...new Set<string>(input.events)]
      }
      if (input.skills !== undefined) {
        if (
          !Array.isArray(input.skills) ||
          input.skills.length + eventSlugs.length > 100 ||
          !input.skills.every((id: unknown) => typeof id === 'string' && validSkillId(id))
        )
          throw new Error('Invalid Skills')
        skillIds = [...new Set<string>(input.skills)]
      }
      if (input.section !== undefined || input.source !== undefined) {
        if (typeof input.section !== 'string' || typeof input.source !== 'string')
          throw new Error('Invalid scope')
        if (!isSignalSourceId(input.source)) throw new Error('Invalid scope')
        const signalSource = getSignalSource(input.source)
        if (signalSource.section !== input.section) throw new Error('Invalid scope')
        section = `/${signalSource.section}`
        source = signalSource.id
        if (skillIds.length && section !== '/skills') throw new Error('Invalid scope')
      } else if (skillIds.length) section = '/skills'
      else if (!eventSlugs.length && !dailyReportDate && !home) throw new Error('Invalid scope')
    } catch {
      return c.json({ error: 'Invalid section or source' }, 400)
    }

    try {
      const { paths, cacheInvalidated } = await updateContent({
        section,
        source,
        eventSlugs,
        skillIds,
        dailyReportDate,
        home: home || undefined,
        publicationId
      })
      c.header('Cache-Control', CACHE_HEADERS.NO_STORE['Cache-Control'])
      return c.json(
        { revalidated: cacheInvalidated, paths, publicationId },
        cacheInvalidated ? 200 : 503
      )
    } catch {
      return c.json({ error: 'Failed to revalidate' }, 500)
    }
  })
  .get('/news/events/article/:id', async (c) => {
    const id = c.req.param('id')
    if (!uuidPattern.test(id)) return c.json({ error: 'invalid_article' }, 400)
    const rows = await listNewsEvents(id)
    c.header('Cache-Control', 'public, max-age=60')
    return c.json({ items: rows.map(({ id, title }) => ({ id, title })) })
  })
  .get('/admin/news-event-suggestions', async (c) => {
    c.header('Cache-Control', 'no-store')
    if (!(await getAdminDataClient(c.req.header('authorization'))))
      return c.json({ error: 'Unauthorized' }, 401)
    return c.json(await newsEventQueue())
  })
  .post('/admin/news-event-suggestions/:id/resolve', async (c) => {
    const admin = await getAdminIdentity(c.req.header('authorization'))
    if (!admin) return c.json({ error: 'Unauthorized' }, 401)
    const id = c.req.param('id')
    const body = await c.req.json().catch(() => null)
    if (
      !uuidPattern.test(id) ||
      !body ||
      !['dismiss', 'support', 'advance', 'retry'].includes(body.action) ||
      typeof body.version !== 'string' ||
      !/^\d+$/.test(body.version)
    )
      return c.json({ error: 'invalid_input' }, 400)
    if (
      body.action === 'advance' &&
      (typeof body.fact !== 'string' || !body.fact.trim() || body.fact.length > 500)
    )
      return c.json({ error: 'invalid_fact' }, 400)
    if (
      ['advance', 'support'].includes(body.action) &&
      (typeof body.candidate !== 'string' ||
        !uuidPattern.test(body.candidate) ||
        !Number.isInteger(body.oldSpan) ||
        !Number.isInteger(body.newSpan))
    )
      return c.json({ error: 'invalid_candidate' }, 400)
    const result = await resolveSuggestion(id, body, admin.userId)
    if (result === 'invalid') return c.json({ error: result }, 400)
    if (result === 'conflict') return c.json({ error: result }, 409)
    if (body.action === 'advance' || body.action === 'support') {
      revalidatePath('/news/events')
      revalidateTag('sitemap', { expire: 0 })
      const publicationId = randomUUID()
      after(async () => {
        try {
          await publishContent(
            ['/news/events', '/sitemap.xml', '/sitemap/shard-0.xml'],
            publicationId
          )
        } catch {
          console.warn('News event cache refresh failed', publicationId)
        }
      })
    }
    return c.json({ status: result })
  })
  .get('/admin/ingestion', async (c) => {
    c.header('Cache-Control', 'no-store')
    try {
      const client = await getAdminDataClient(c.req.header('authorization'))
      if (!client) return c.json({ error: 'Unauthorized' }, 401)
      return c.json({ items: await readIngestionHealth() })
    } catch {
      return c.json({ error: '采集统计读取失败，请重试' }, 503)
    }
  })
  .get('/admin/articles', async (c) => {
    const client = await getAdminDataClient(c.req.header('authorization'))
    if (!client) return c.json({ error: 'Unauthorized' }, 401)
    const page = Number(c.req.query('page') ?? '0')
    const search = (c.req.query('q') ?? '').trim()
    if (!Number.isInteger(page) || page < 0 || page > 999) return c.json({ error: '页码无效' }, 400)
    if (search.length > 80) return c.json({ error: '搜索词过长' }, 400)
    let data: Awaited<ReturnType<typeof listAdminArticles>>
    try {
      data = await listAdminArticles(page, search)
    } catch {
      return c.json({ error: '文章加载失败' }, 503)
    }
    c.header('Cache-Control', 'no-store')
    return c.json({ items: (data ?? []).slice(0, 30), hasMore: (data?.length ?? 0) > 30 })
  })
  .patch('/admin/articles/:id', editInput, async (c) => {
    const client = await getAdminDataClient(c.req.header('authorization'))
    if (!client) return c.json({ error: 'Unauthorized' }, 401)
    const id = c.req.param('id')
    if (!uuidPattern.test(id)) return c.json({ error: '文章 ID 无效' }, 400)
    const input = c.req.valid('json')
    let saved: Awaited<ReturnType<typeof editAdminArticle>>
    try {
      saved = await editAdminArticle(id, input)
    } catch {
      return c.json({ error: '保存失败，请检查字段和管理员权限' }, 503)
    }
    if (!saved) return c.json({ error: '文章不存在或无法读取' }, 404)
    const data = saved.article
    try {
      await updateContent({
        section: `/${data.section}`,
        source: data.source,
        article: { id, previousTitle: saved.previousTitle, title: data.title }
      })
    } catch {
      // The edit is already saved; invalidation failure must not invite a duplicate save.
    }
    c.header('Cache-Control', 'no-store')
    return c.json({ article: data })
  })

export type AppType = typeof app
