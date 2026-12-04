import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Redis } from 'ioredis'
import postgres from 'postgres'
import { describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({ client: null as unknown }))
vi.mock('./business-db', () => ({ getBusinessDatabase: () => ({ client: state.client }) }))

import { processNewsEventBatch } from './news-event-processing'
import {
  listNewsEvents,
  newsEventQueue,
  readNewsEvent,
  resolveSuggestion
} from './news-event-repository'
import { readNewsSummary } from './news-summary-cache'

const testUrl = process.env.NEWS_EVENTS_TEST_ADMIN_URL ?? process.env.DAILY_REPORT_TEST_DATABASE_URL
describe.skipIf(!testUrl)('full news backfill in an isolated PostgreSQL database', () => {
  it('backfills events and alternates with new summaries under one lock', async () => {
    const url = new URL(testUrl as string)
    const admin = postgres(url.href)
    const name = `news_${randomUUID().replaceAll('-', '')}`
    await admin.unsafe(`create database ${name}`)
    url.pathname = `/${name}`
    const sql = postgres(url.href)
    const dir = await mkdtemp(join(tmpdir(), 'rss-news-events-'))
    vi.stubEnv('NEWS_EVENT_CACHE_DIR', dir)
    state.client = sql
    try {
      await sql.unsafe(`create schema private; create table signal_articles(id uuid primary key default gen_random_uuid(),source text default 'source',source_key text,section text default 'news',title text,summary text,content_html text,url text default 'https://example.org/a',published_at timestamptz,first_seen_at timestamptz default now());
        insert into signal_articles(source_key,title,published_at) values('a','First report','2020-01-01'),('b','Follow-up','2020-01-05');
        insert into signal_articles(section,source_key,title) values('ai','other','Other section');`)
      const migrate = readFileSync(
        new URL('../../../deploy/postgres/migrations/035-news-events.sql', import.meta.url),
        'utf8'
      ).replaceAll('to rss_site_app;', 'to current_user;')
      await sql.unsafe(migrate)
      await sql.unsafe(migrate)
      const summaryMigration = readFileSync(
        new URL(
          '../../../deploy/postgres/migrations/037-news-article-summaries.sql',
          import.meta.url
        ),
        'utf8'
      ).replaceAll('to rss_site_app;', 'to current_user;')
      await sql.unsafe(summaryMigration)
      const vector = Array<number>(1024).fill(0)
      vector[0] = 1
      let fail = true
      vi.stubGlobal(
        'fetch',
        vi.fn(async (target: URL) => {
          if (fail) {
            fail = false
            return new Response('', { status: 503 })
          }
          return Response.json(
            target.pathname.endsWith('embeddings')
              ? { data: [{ embedding: vector }] }
              : {
                  choices: [
                    {
                      message: {
                        content: JSON.stringify({
                          decision: 'advance',
                          candidate: '1',
                          oldSpan: 0,
                          newSpan: 0
                        })
                      }
                    }
                  ]
                }
          )
        })
      )
      expect((await processNewsEventBatch()).retries).toBe(1)
      await sql`update private.news_event_inputs set retry_at=now()`
      expect((await processNewsEventBatch()).completed).toBe(2)
      expect((await processNewsEventBatch()).completed).toBe(0)
      const queue = await newsEventQueue()
      expect(queue.items).toHaveLength(1)
      const item = queue.items[0]
      expect(item.title).toBe('Follow-up')
      const choice = {
        action: 'advance' as const,
        version: item.version,
        candidate: item.candidates[0].id,
        fact: 'New fact',
        oldSpan: 0,
        newSpan: 0
      }
      expect(await listNewsEvents()).toHaveLength(0)
      expect(await resolveSuggestion(item.id, choice, 'editor')).toBe('saved')
      expect(await resolveSuggestion(item.id, choice, 'editor')).toBe('saved')
      const [event] = await listNewsEvents()
      expect(event.nodes).toBe(2)
      await sql`insert into signal_articles(source_key,title,published_at) values('c','Another account','2020-01-06')`
      const batches = await Promise.all([processNewsEventBatch(), processNewsEventBatch()])
      expect(batches.reduce((n, b) => n + b.completed, 0)).toBe(1)
      const [third] = (await newsEventQueue()).items
      const repeat = third.candidates.find((c) => c.title === 'Follow-up')
      if (!repeat) throw new Error('Expected the prior follow-up to be a candidate')
      expect(
        await resolveSuggestion(
          third.id,
          { ...choice, version: third.version, action: 'support', candidate: repeat.id },
          'editor'
        )
      ).toBe('saved')
      expect((await listNewsEvents())[0].nodes).toBe(2)
      expect(await readNewsEvent(event.id)).toHaveLength(3)
      await sql`update signal_articles set section='ai' where source_key='c'`

      await sql`delete from signal_articles where source_key='a'`
      expect((await readNewsEvent(event.id)).map((x) => x.quote)).toEqual([
        'First report',
        'Follow-up'
      ])
      await sql`update signal_articles set summary='Corrected' where source_key='b'`
      expect(await resolveSuggestion(item.id, choice, 'editor')).toBe('conflict')
      expect(await listNewsEvents()).toHaveLength(0)
      expect((await processNewsEventBatch()).completed).toBe(1)
      await sql`truncate private.news_event_vectors`
      expect((await processNewsEventBatch()).repaired).toBe(2)

      const content = `<p>${'Agency officials announced a policy change. '.repeat(18)}</p>`
      const [newArticle] = await sql`insert into signal_articles(source_key,title,content_html)
        values('d','New article',${content}),('e','Another new article',${content}) returning id`
      await sql.unsafe(summaryMigration)
      expect(await sql`select article_id from private.news_article_summaries`).toHaveLength(2)

      const summary = { overview: '机构发布新政策', keyPoints: ['要点一', '要点二', '要点三'] }
      const calls: string[] = []
      const entered = Promise.withResolvers<void>()
      const release = Promise.withResolvers<void>()
      let failSummary = false
      vi.stubGlobal(
        'fetch',
        vi.fn(async (target: URL, init: RequestInit) => {
          if (target.pathname.endsWith('embeddings')) {
            calls.push('embed')
            return Response.json({ data: [{ embedding: vector }] })
          }
          const payload = JSON.parse(String(init.body))
          expect(payload.model).toBe('qwen3.5-9b')
          const article = JSON.parse(payload.messages[1].content)
          if (!article.text) {
            calls.push('decide')
            return Response.json({
              choices: [{ message: { content: '{"decision":"unrelated"}' } }]
            })
          }
          calls.push('summary')
          expect(article.text).not.toContain('<p>')
          if (calls.length === 1) {
            entered.resolve()
            await release.promise
          }
          if (failSummary) return new Response('', { status: 503 })
          return Response.json({ choices: [{ message: { content: JSON.stringify(summary) } }] })
        })
      )

      const batch = processNewsEventBatch()
      try {
        await Promise.race([
          entered.promise,
          batch.then(() => {
            throw new Error('Missing model call')
          })
        ])
        expect(await processNewsEventBatch()).toEqual({
          completed: 0,
          repaired: 0,
          summarized: 0,
          retries: 0
        })
        expect(calls).toEqual(['summary'])
      } finally {
        release.resolve()
      }
      expect(await batch).toEqual({ completed: 2, repaired: 0, summarized: 2, retries: 0 })
      expect(calls).toEqual(['summary', 'embed', 'decide', 'summary', 'embed', 'decide'])
      const redisUrl = process.env.TEST_REDIS_URL
      const redis = redisUrl ? new Redis(redisUrl) : null
      vi.stubEnv('REDIS_URL', redisUrl)
      const [oldVersion] = await sql`select revision from private.news_article_summaries
        where article_id=${newArticle.id}`
      const key = `rss-site:news-summary:${newArticle.id}:${oldVersion.revision}`
      try {
        expect(await readNewsSummary(newArticle.id)).toEqual({ ...summary, basis: 'content' })
        if (redis) expect(await redis.ttl(key)).toBeGreaterThanOrEqual(604799)

        await sql`update signal_articles set content_html=${`${content}<p>Correction.</p>`} where id=${newArticle.id}`
        expect(await readNewsSummary(newArticle.id)).toBeNull()
        failSummary = true
        expect((await processNewsEventBatch()).retries).toBe(1)
        const [retry] = await sql`select failures, retry_at > now() as waiting
          from private.news_article_summaries where article_id=${newArticle.id}`
        expect(retry).toEqual({ failures: 1, waiting: true })
        expect((await processNewsEventBatch()).retries).toBe(0)
        await sql`update private.news_article_summaries set retry_at=now() where article_id=${newArticle.id}`
        failSummary = false
        expect((await processNewsEventBatch()).summarized).toBe(1)
        await sql`delete from signal_articles where id=${newArticle.id}`
        expect(await readNewsSummary(newArticle.id)).toBeNull()
      } finally {
        if (redis) {
          await redis.del(key)
          await redis.quit()
        }
      }
    } finally {
      vi.unstubAllGlobals()
      vi.unstubAllEnvs()
      await rm(dir, { recursive: true, force: true })
      await sql.end()
      await admin.unsafe(`drop database ${name}`)
      await admin.end()
    }
  }, 60000)
})
