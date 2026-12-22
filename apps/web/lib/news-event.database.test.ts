import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { mkdir, mkdtemp, readdir, rm, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Redis } from 'ioredis'
import postgres from 'postgres'
import { describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({ client: null as unknown }))
vi.mock('./business-db', () => ({ getBusinessDatabase: () => ({ client: state.client }) }))

import {
  processNewsEventBatch,
  pruneNewsEventDatabase,
  pruneNewsEventMemoryAndDisk
} from './news-event-processing'
import {
  listNewsEvents,
  readNewsEvent,
  readNewsEventsByArticleIds,
  readNewsEventTimelines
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
      await sql.unsafe(`create schema private;
        create table content_tombstones(kind text not null, key text not null, removed_at timestamptz not null default now(), primary key (kind, key));
        create table signal_articles(id uuid primary key default gen_random_uuid(),source text default 'source',source_key text,section text default 'news',title text,summary text,content_html text,url text default 'https://example.org/a',published_at timestamptz,first_seen_at timestamptz default now());
        insert into signal_articles(source_key,title,published_at) values('a','First report',now() - interval '5 days'),('b','Follow-up',now() - interval '3 days');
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
      const retentionMigration = readFileSync(
        new URL(
          '../../../deploy/postgres/migrations/039-retention-and-news-window.sql',
          import.meta.url
        ),
        'utf8'
      ).replaceAll('to rss_site_app;', 'to current_user;')
      await sql.unsafe(retentionMigration)
      await sql.unsafe(retentionMigration)
      const loggedVectorsMigration = readFileSync(
        new URL(
          '../../../deploy/postgres/migrations/040-logged-news-event-vectors.sql',
          import.meta.url
        ),
        'utf8'
      )
      await sql.unsafe(loggedVectorsMigration)
      await sql.unsafe(loggedVectorsMigration)
      const auditMigration = readFileSync(
        new URL('../../../deploy/postgres/migrations/043-news-vector-audit.sql', import.meta.url),
        'utf8'
      )
      await sql.unsafe(auditMigration)
      const [{ relpersistence }] = await sql`
        select relpersistence from pg_class
        where oid = 'private.news_event_vectors'::regclass`
      expect(relpersistence).toBe('p')
      const vector = Array<number>(1024).fill(0)
      vector[0] = 1
      let fail = true
      let decision = 'advance'
      vi.stubGlobal(
        'fetch',
        vi.fn(async (target: URL, init: RequestInit) => {
          if (fail) {
            fail = false
            return new Response('', { status: 503 })
          }
          if (target.pathname.endsWith('embeddings'))
            return Response.json({ data: [{ embedding: vector }] })
          const payload = JSON.parse(String(init.body))
          const { candidates } = JSON.parse(payload.messages[1].content)
          const followUp = candidates.findIndex(
            ({ sentences }: { sentences: string[] }) => sentences[0] === 'Follow-up'
          )
          return Response.json({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    decision,
                    candidate: Math.max(1, followUp + 1),
                    oldSpan: 0,
                    newSpan: 0
                  })
                }
              }
            ]
          })
        })
      )
      expect((await processNewsEventBatch()).retries).toBe(1)
      await sql`update private.news_event_inputs set retry_at=now()`
      expect(await processNewsEventBatch()).toMatchObject({ completed: 2, advanced: 1 })
      expect((await processNewsEventBatch()).completed).toBe(0)
      const [event] = await listNewsEvents()
      expect(event.nodes).toBe(2)
      const [followUp] = await sql`select id from signal_articles where source_key='b'`
      const [timeline] = await readNewsEventTimelines(followUp.id)
      expect(timeline.id).toBe(event.id)
      expect(timeline.entries.map((entry) => entry.fact)).toEqual(['First report', 'Follow-up'])
      expect(timeline.entries[1].article_id).toBe(followUp.id)
      expect(await readNewsEventTimelines(randomUUID())).toEqual([])
      const byArticle = await readNewsEventsByArticleIds([followUp.id])
      expect(byArticle.get(followUp.id)).toMatchObject({
        id: event.id,
        nodeCount: 2,
        sourceCount: 2,
        earliest: { fact: 'First report' },
        latest: { fact: 'Follow-up', articleId: followUp.id }
      })
      decision = 'support'
      await sql`insert into signal_articles(source_key,title,published_at) values('c','Another account',now() - interval '2 days')`
      const batches = await Promise.all([processNewsEventBatch(), processNewsEventBatch()])
      expect(batches.reduce((n, b) => n + b.completed, 0)).toBe(1)
      expect((await listNewsEvents())[0].nodes).toBe(2)
      expect(await readNewsEvent(event.id)).toHaveLength(3)
      await sql`update signal_articles set section='ai' where source_key='c'`

      await sql`delete from signal_articles where source_key='a'`
      expect((await readNewsEvent(event.id)).map((x) => x.quote)).toEqual([
        'First report',
        'Follow-up'
      ])
      await sql`update signal_articles set summary='Corrected' where source_key='b'`
      expect(await listNewsEvents()).toHaveLength(0)
      decision = 'advance'
      expect((await processNewsEventBatch()).completed).toBe(1)
      expect((await listNewsEvents())[0].nodes).toBe(2)
      // Simulate an uncached repair by invalidating the vector for one finalized input.
      await sql`update private.news_event_inputs set excerpt='Cache miss' where source_key='b'`
      await sql`delete from private.news_event_vectors where input_id=(select id from private.news_event_inputs where source_key='b')`
      expect((await processNewsEventBatch()).repaired).toBe(1)
      await sql`truncate private.news_event_vectors`
      expect((await processNewsEventBatch()).repaired).toBe(2)

      await sql`insert into signal_articles(source_key,title,summary,published_at) values
        ('legacy','Further update',null,now() - interval '1 day'),
        ('roundup','地方新闻精选 | Further update','Unrelated news',now() - interval '1 day'),
        ('stale','Outdated match',null,now() - interval '1 day')`
      await sql`update private.news_event_inputs i set status='review',suggestion=jsonb_build_object(
        'decision','advance','candidate',b.id,'oldQuote',b.title,
        'newQuote',case when i.source_key='roundup' then i.excerpt else i.title end,'candidates',
        jsonb_build_array(jsonb_build_object('id',b.id,'version',case when i.source_key='stale' then '1' else b.version::text end)))
        from private.news_event_inputs b where b.source_key='b' and i.source_key in ('legacy','roundup','stale')`
      await sql`insert into private.news_event_vectors(input_id,version,cache_key)
        select id,version,(select cache_key from private.news_event_vectors limit 1)
        from private.news_event_inputs where status='review'`
      const reviewIndexMigration = readFileSync(
        new URL(
          '../../../deploy/postgres/migrations/045-news-event-review-order.sql',
          import.meta.url
        ),
        'utf8'
      )
      await sql.unsafe(reviewIndexMigration)
      const beforeReplay = vi.mocked(fetch).mock.calls.length
      expect(await processNewsEventBatch()).toMatchObject({
        replayed: 3,
        advanced: 1,
        completed: 0
      })
      await sql.unsafe(reviewIndexMigration)
      expect((await processNewsEventBatch()).replayed).toBe(0)
      expect(vi.mocked(fetch).mock.calls).toHaveLength(beforeReplay)
      expect((await readNewsEvent(event.id)).map((x) => x.article)).toEqual([
        'First report',
        'Follow-up',
        'Further update'
      ])

      const content = `<p>${'Agency officials announced a policy change. '.repeat(18)}</p>`
      const [newArticle] = await sql`insert into signal_articles(source_key,title,content_html)
        values('d','New article',${content}),('e','Another new article',${content}) returning id`
      await sql.unsafe(summaryMigration)
      expect(
        await sql`select article_id from private.news_article_summaries where not finished`
      ).toHaveLength(2)

      const summary = {
        zh: { overview: '机构发布新政策', keyPoints: ['要点一', '要点二', '要点三'] },
        en: {
          overview: 'Officials announced a new policy.',
          keyPoints: ['Point one', 'Point two', 'Point three']
        }
      }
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
          expect(payload.model).toBe('MiniCPM5-15B-A2.5B')
          if (payload.response_format.type === 'json_object') {
            const article = JSON.parse(payload.messages[1].content)
            expect(article.candidates).toBeInstanceOf(Array)
            calls.push('decide')
            return Response.json({
              choices: [{ message: { content: '{"decision":"unrelated"}' } }]
            })
          }
          calls.push('summary')
          expect(payload.response_format).toMatchObject({
            type: 'json_schema',
            json_schema: { name: 'bilingual_news_summary', strict: true }
          })
          const article = payload.messages[1].content
          expect(article).toMatch(/^<article><title>[^<]+<\/title><body>Agency officials announced/)
          expect(article).not.toContain('<p>')
          expect(article).not.toContain('&lt;p&gt;')
          if (calls.indexOf('summary') === calls.length - 1) {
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
        const callsBeforeOverlap = [...calls]
        expect(await processNewsEventBatch()).toMatchObject({
          completed: 0,
          repaired: 0,
          summarized: 0,
          retries: 0
        })
        expect(calls).toEqual(callsBeforeOverlap)
      } finally {
        release.resolve()
      }
      expect(await batch).toMatchObject({ completed: 2, repaired: 0, summarized: 2, retries: 0 })
      expect(calls).toEqual(
        calls[0] === 'summary'
          ? ['summary', 'embed', 'decide', 'summary', 'embed', 'decide']
          : ['embed', 'decide', 'summary', 'embed', 'decide', 'summary']
      )
      const redisUrl = process.env.TEST_REDIS_URL
      const redis = redisUrl ? new Redis(redisUrl) : null
      vi.stubEnv('REDIS_URL', redisUrl)
      const [oldVersion] = await sql`select revision from private.news_article_summaries
        where article_id=${newArticle.id}`
      const key = `rss-site:news-summary:${newArticle.id}:${oldVersion.revision}`
      const enKey = `rss-site:news-summary:en:${newArticle.id}:${oldVersion.revision}`
      try {
        expect(await readNewsSummary(newArticle.id)).toEqual({ ...summary.zh, basis: 'content' })
        expect(await readNewsSummary(newArticle.id, 'en')).toEqual({
          ...summary.en,
          basis: 'content'
        })
        if (redis) {
          expect(await redis.ttl(key)).toBeGreaterThanOrEqual(604799)
          expect(await redis.ttl(enKey)).toBeGreaterThanOrEqual(604799)
        }

        const legacy = {
          overview: '旧版单语摘要',
          keyPoints: ['旧一', '旧二', '旧三'],
          basis: 'content'
        }
        const [{ revision: legacyRevision }] = await sql`
          update private.news_article_summaries
          set revision=gen_random_uuid(), result=${JSON.stringify(legacy)}::text::jsonb
          where article_id=${newArticle.id}
          returning revision`
        const legacyKey = `rss-site:news-summary:${newArticle.id}:${legacyRevision}`
        try {
          expect(await readNewsSummary(newArticle.id, 'zh-CN')).toEqual(legacy)
          expect(await readNewsSummary(newArticle.id, 'en')).toBeNull()
        } finally {
          if (redis) await redis.del(legacyKey)
        }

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

        // Verify 120-day window skips stale backfill, withdraws deleted pending jobs, and keeps evidence.
        await sql`insert into signal_articles(source_key,title,published_at) values
          ('expired-old','Ancient backfill',now() - interval '135 days'),
          ('deleted-pending','Deleted before processing',now() - interval '1 day')`
        expect(
          await sql`select source_key from private.news_event_inputs where source_key in ('expired-old','deleted-pending') and status='pending'`
        ).toHaveLength(2)
        await sql`delete from signal_articles where source_key='deleted-pending'`
        const [withdrawnDeleted] =
          await sql`select status,article_id from private.news_event_inputs where source_key='deleted-pending'`
        expect(withdrawnDeleted).toEqual({ status: 'withdrawn', article_id: null })
        expect((await processNewsEventBatch()).completed).toBe(0)
        await sql`update private.news_event_inputs set reported_at = now() - interval '135 days' where source_key='a'`
        const pruned = await sql.begin((tx) => pruneNewsEventDatabase(tx))
        expect(pruned.withdrawnInputs).toBe(1)
        expect(pruned.deletedVectors).toBe(1)
        expect(pruned.deletedInputs).toBeGreaterThanOrEqual(1)

        // Exercise disk retention using the actual PostgreSQL streaming result.
        const [{ cache_key: retainedKey }] = await sql<{ cache_key: string }[]>`
          select cache_key from private.news_event_vectors limit 1`
        const sweepDir = join(dir, 'retention-fixture')
        await mkdir(sweepDir)
        const retainedFile = join(sweepDir, retainedKey)
        const staleFile = join(sweepDir, 'f'.repeat(64))
        const recentKey = 'e'.repeat(64)
        await Promise.all(
          [retainedFile, staleFile, join(sweepDir, recentKey)].map((file) => writeFile(file, ''))
        )
        const expiredMtime = new Date(Date.now() - 8 * 86_400_000)
        await Promise.all(
          [retainedFile, staleFile].map((file) => utimes(file, expiredMtime, expiredMtime))
        )
        vi.stubEnv('NEWS_EVENT_CACHE_DIR', sweepDir)
        try {
          expect(await pruneNewsEventMemoryAndDisk(pruned.evictedIds)).toEqual({ deletedFiles: 1 })
          expect((await readdir(sweepDir)).sort()).toEqual([retainedKey, recentKey].sort())
        } finally {
          vi.stubEnv('NEWS_EVENT_CACHE_DIR', dir)
        }

        expect((await readNewsEvent(event.id)).map((x) => x.quote)).toEqual([
          'First report',
          'Follow-up',
          'Further update'
        ])

        // All 513 inputs reuse one cached vector. The second page must survive migration replay.
        await sql`update private.news_event_inputs set status='withdrawn'`
        await sql`insert into private.news_event_inputs(source,source_key,title,excerpt,url,reported_at,status)
          select 'audit',n::text,i.title,i.excerpt,i.url,now(),'single'
          from private.news_event_inputs i cross join generate_series(1,513) n where i.source_key='b'`
        expect((await processNewsEventBatch()).repaired).toBe(512)
        await sql.unsafe(auditMigration)
        await sql`delete from private.news_event_vectors where input_id=(
          select id from private.news_event_inputs where source='audit' order by id limit 1)`
        expect((await processNewsEventBatch()).repaired).toBe(1)
        expect((await processNewsEventBatch()).repaired).toBe(1)
        expect((await processNewsEventBatch()).repaired).toBe(0)

        vi.stubEnv('REDIS_URL', '')
        const sitewideSummaryMigration = readFileSync(
          new URL(
            '../../../deploy/postgres/migrations/044-sitewide-article-summaries.sql',
            import.meta.url
          ),
          'utf8'
        )
        const previousSummaries = await sql`select * from private.news_article_summaries
          order by article_id`
        await sql.unsafe(sitewideSummaryMigration)
        expect(
          await sql`select * from private.news_article_summaries
          order by article_id`
        ).toEqual(previousSummaries)
        await sql`update signal_articles set title='Edited historical article'
          where source_key='other'`
        expect(
          await sql`select * from private.news_article_summaries
          order by article_id`
        ).toEqual(previousSummaries)

        const allSections = ['ai', 'finance', 'games', 'news', 'social', 'technology']
        const queued = await sql<{ id: string; section: string }[]>`
          insert into signal_articles(section, source_key, title, content_html)
          select section, 'sitewide-' || section, 'New ' || section || ' article', ${content}
          from unnest(${allSections}::text[]) as section
          returning id, section`
        const finance = queued.find((row) => row.section === 'finance')
        if (!finance) throw new Error('Missing new finance article')
        const [short] = await sql`insert into signal_articles(section, source_key, title, summary)
          values('finance','sitewide-short','Short item','Brief update.') returning id`
        const baiduPolicyMigration = readFileSync(
          new URL(
            '../../../deploy/postgres/migrations/045-exclude-baidu-auto-summaries.sql',
            import.meta.url
          ),
          'utf8'
        )
        const [legacyBaidu, completedBaidu] = await sql`
          insert into signal_articles(section, source, source_key, title, content_html, published_at)
          values ('news', 'baidu', 'baidu-pending', 'Old pending card', ${content}, now()-interval '100 days'),
                 ('news', 'baidu', 'baidu-completed', 'Old completed card', ${content}, now()-interval '100 days')
          returning id`
        const [pendingBefore] = await sql`select revision from private.news_article_summaries
          where article_id=${legacyBaidu.id}`
        await sql`update private.news_article_summaries set finished=true, result='{"preserved":true}'
          where article_id=${completedBaidu.id}`
        await sql.unsafe(baiduPolicyMigration)
        const [newBaidu] =
          await sql`insert into signal_articles(section, source, source_key, title, content_html, published_at)
          values('news','baidu','baidu-new','Long new trend card',${content},now()-interval '100 days') returning id`
        await sql`update signal_articles set title='Updated trend card' where id in (${newBaidu.id},${legacyBaidu.id})`
        expect(
          await sql`select finished, result, revision from private.news_article_summaries
          where article_id=${legacyBaidu.id}`
        ).toEqual([
          {
            finished: true,
            result: null,
            revision: expect.not.stringMatching(pendingBefore.revision)
          }
        ])
        expect(
          await sql`select finished, result from private.news_article_summaries
          where article_id=${completedBaidu.id}`
        ).toEqual([{ finished: true, result: { preserved: true } }])
        expect(
          await sql`select article_id from private.news_article_summaries
          where article_id=${newBaidu.id}`
        ).toEqual([])
        // Replaying the ordered migrations must not duplicate work or narrow the queue.
        await sql.unsafe(summaryMigration)
        await sql.unsafe(sitewideSummaryMigration)
        await sql.unsafe(baiduPolicyMigration)
        expect(
          await sql`select article_id from private.news_article_summaries where not finished`
        ).toHaveLength(7)
        for (const row of queued) {
          expect(await readNewsSummary(row.id)).toBeNull()
        }
        // The same worker also services timeline and repair jobs, so do not require one tick.
        let summarized = 0
        for (let tick = 0; tick < 2 && summarized < 6; tick++) {
          summarized += (await processNewsEventBatch()).summarized
        }
        expect(summarized).toBe(6)
        for (const row of queued) {
          expect(await readNewsSummary(row.id, 'zh-CN')).toEqual({
            ...summary.zh,
            basis: 'content'
          })
          expect(await readNewsSummary(row.id, 'en')).toEqual({ ...summary.en, basis: 'content' })
        }
        expect(
          await sql`select finished, result from private.news_article_summaries
          where article_id=${short.id}`
        ).toEqual([{ finished: true, result: null }])
        await sql`update signal_articles set section='technology' where id=${finance.id}`
        expect(await readNewsSummary(finance.id, 'en')).toEqual({ ...summary.en, basis: 'content' })
        await sql`update signal_articles set title='Corrected finance article' where id=${finance.id}`
        expect(await readNewsSummary(finance.id, 'en')).toBeNull()
        expect((await processNewsEventBatch()).summarized).toBe(1)
        expect(await readNewsSummary(finance.id, 'en')).toEqual({ ...summary.en, basis: 'content' })
      } finally {
        if (redis) {
          await redis.del(key, enKey)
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
