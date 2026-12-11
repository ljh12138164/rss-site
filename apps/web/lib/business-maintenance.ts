import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { vercelClient } from '../../../server/api/src/maintenance/vercel'
import {
  RefreshError,
  refreshZhihuCookie,
  requestJson,
  zhihuAccount
} from '../../../server/api/src/maintenance/zhihu'
import {
  type CookieState,
  runZhihuCookieRefresh
} from '../../../server/api/src/maintenance/zhihu-cookie'
import {
  ARTICLE_EMBEDDING_RETENTION_DAYS,
  INGESTION_RUN_RETENTION_DAYS,
  RETENTION_DAYS,
  TOMBSTONE_RETENTION_DAYS
} from '../../../server/api/src/setup/cron'
import { getBusinessDatabase } from './business-db'
import { updateContent } from './content-update'
import { pruneNewsEventDatabase, pruneNewsEventMemoryAndDisk } from './news-event-processing'

function encryptionKey() {
  const key = Buffer.from(process.env.MAINTENANCE_ENCRYPTION_KEY ?? '', 'base64')
  if (key.length !== 32) throw new Error('maintenance_configuration')
  return key
}
export function encryptCookieState(state: CookieState) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(), iv)
  const body = Buffer.concat([cipher.update(JSON.stringify(state), 'utf8'), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64')
}
export function decryptCookieState(encrypted: string): CookieState {
  const buffer = Buffer.from(encrypted, 'base64')
  const decipher = createDecipheriv('aes-256-gcm', encryptionKey(), buffer.subarray(0, 12))
  decipher.setAuthTag(buffer.subarray(12, 28))
  return JSON.parse(
    Buffer.concat([decipher.update(buffer.subarray(28)), decipher.final()]).toString('utf8')
  ) as CookieState
}

export async function refreshBusinessCookie() {
  const token = process.env.VERCEL_API_TOKEN
  if (!token) throw new RefreshError('missing_vercel_configuration')
  const vercel = vercelClient({
    token,
    projectId: 'prj_IrNy4UhevVBN7Z6Jt56vZ7cCa0oG',
    teamId: 'team_o6xV8kVjRVVZ89JHKt353m3A'
  })
  const client = getBusinessDatabase().client
  return runZhihuCookieRefresh({
    // Existing Vault state must be imported before enabling the new task.
    withLock: (action) =>
      client.begin(async (tx) => {
        const [lock] = await tx`select pg_try_advisory_xact_lock(734105981) as acquired`
        if (!lock.acquired) return { status: 'busy' }
        return action({
          async load() {
            const [row] =
              await tx`select value from private.maintenance_state where name='zhihu_cookie_refresh_state'`
            if (!row) throw new RefreshError('missing_imported_cookie_state')
            return decryptCookieState(row.value.encrypted)
          },
          async save(state) {
            const value = { encrypted: encryptCookieState(state) }
            // Commit separately before network calls: rotated credentials must survive a later failure.
            await client`update private.maintenance_state set value=${JSON.stringify(value)}::jsonb where name='zhihu_cookie_refresh_state'`
          }
        })
      }),
    refresh: refreshZhihuCookie,
    account: zhihuAccount,
    publish: vercel.publish,
    deploymentStatus: vercel.status,
    async verifyRsshub() {
      const url = new URL(
        '/api/zhihu/check-cookie',
        process.env.RSSHUB_BASE_URL ?? 'https://rss.ljhboard.cn'
      )
      if (url.protocol !== 'https:') throw new RefreshError('invalid_rsshub_url')
      const response = await requestJson(fetch, url.href)
      if (((await response.json()) as { code: unknown }).code !== 0)
        throw new RefreshError('rsshub_login_check_failed')
    }
  })
}

export async function retainBusinessData() {
  const client = getBusinessDatabase().client
  const outcome = await client.begin(async (tx) => {
    const [lock] = await tx<
      { acquired: boolean }[]
    >`select pg_try_advisory_xact_lock(734105982) as acquired`
    if (!lock.acquired) return null
    await tx`select set_config('app.retention_cleanup', 'on', true)`

    const staleHotItems = await tx<{ section: string }[]>`
      delete from public.hot_items as item
      where item.last_seen_at < now() - ${RETENTION_DAYS} * interval '1 day'
      returning item.section`

    const deletedArticles = await tx<{ section: string }[]>`
      with expired_articles as (
        select article.id
        from public.signal_articles as article
        where article.is_pinned = false
          and article.last_seen_at < now() - ${RETENTION_DAYS} * interval '1 day'
          and not exists (
            select 1
            from public.hot_items as item
            where item.article_id = article.id
          )
          and not exists (
            select 1
            from public.ai_event_articles as event_article
            where event_article.article_id = article.id
          )
          and not exists (
            select 1
            from public.ai_events as event
            where event.auto_article_id = article.id
          )
        order by article.last_seen_at
        limit 1000
      )
      delete from public.signal_articles as article
      using expired_articles
      where article.id = expired_articles.id
      returning article.section`

    const deletedRuns = await tx<{ id: string }[]>`
      delete from public.ingestion_runs as run
      where run.started_at < now() - ${INGESTION_RUN_RETENTION_DAYS} * interval '1 day'
        and not exists (
          select 1
          from public.hot_items as item
          where item.batch_id = run.id
        )
        and not exists (
          select 1
          from public.source_status as source_state
          where source_state.last_batch_id = run.id
        )
      returning run.id`

    const deletedModels = await tx<{ slug: string }[]>`
      delete from public.ai_models as model
      where model.last_seen_at < now() - ${RETENTION_DAYS} * interval '1 day'
        and exists (
          select 1
          from public.ai_models as recent
          where recent.last_seen_at >= now() - ${RETENTION_DAYS} * interval '1 day'
        )
      returning model.slug`

    const deletedSkills = await tx<{ skill_id: string }[]>`
      delete from public.skill_details as skill
      where skill.last_seen_at < now() - ${RETENTION_DAYS} * interval '1 day'
        and not exists (
          select 1
          from public.hot_items as item
          where item.section = 'skills'
            and item.source_key = skill.skill_id
        )
      returning skill.skill_id`

    const deletedTombstones = await tx<{ key: string }[]>`
      with expired_tombstones as (
        select tombstone.kind, tombstone.key
        from public.content_tombstones as tombstone
        where tombstone.kind = 'news'
          and tombstone.removed_at < now() - ${TOMBSTONE_RETENTION_DAYS} * interval '1 day'
        order by tombstone.removed_at
        limit 2000
      )
      delete from public.content_tombstones as tombstone
      using expired_tombstones
      where tombstone.kind = expired_tombstones.kind
        and tombstone.key = expired_tombstones.key
      returning tombstone.key`

    const deletedOutbox = await tx<{ id: string }[]>`
      delete from private.publication_outbox
      where attempts >= 20
        and next_attempt_at < now() - interval '7 days'
      returning id`

    const newsEvents = await pruneNewsEventDatabase(tx)

    const deletedArticleEmbeddings = await tx<{ article_id: string }[]>`
      with expired_embeddings as (
        select e.article_id
        from private.article_embeddings as e
        join public.signal_articles as a on a.id = e.article_id
        where coalesce(a.published_at, a.first_seen_at) < now() - ${ARTICLE_EMBEDDING_RETENTION_DAYS} * interval '1 day'
        order by coalesce(a.published_at, a.first_seen_at), e.article_id
        limit 500
      )
      delete from private.article_embeddings as e
      using expired_embeddings
      where e.article_id = expired_embeddings.article_id
      returning e.article_id`

    return {
      staleHotItems: staleHotItems.length,
      articles: deletedArticles.length,
      ingestionRuns: deletedRuns.length,
      aiModels: deletedModels.length,
      skillDetails: deletedSkills.length,
      tombstones: deletedTombstones.length,
      deadOutbox: deletedOutbox.length,
      articleEmbeddings: deletedArticleEmbeddings.length,
      newsEvents,
      affectedSections: [...new Set(staleHotItems.map((row) => row.section))]
    }
  })

  if (!outcome) return { status: 'busy' as const }
  const { deletedFiles } = await pruneNewsEventMemoryAndDisk(outcome.newsEvents.evictedIds)
  return {
    status: 'retained' as const,
    deleted: {
      staleHotItems: outcome.staleHotItems,
      articles: outcome.articles,
      ingestionRuns: outcome.ingestionRuns,
      aiModels: outcome.aiModels,
      skillDetails: outcome.skillDetails,
      tombstones: outcome.tombstones,
      deadOutbox: outcome.deadOutbox,
      articleEmbeddings: outcome.articleEmbeddings,
      withdrawnNewsInputs: outcome.newsEvents.withdrawnInputs,
      newsEventVectors: outcome.newsEvents.deletedVectors,
      newsEventInputs: outcome.newsEvents.deletedInputs,
      vectorFiles: deletedFiles
    },
    affectedSections: outcome.affectedSections
  }
}

export async function retainHotRankingGenerations() {
  await getBusinessDatabase()
    .client`delete from private.hot_ranking_generations where recorded_at < now() - interval '24 hours'`
  return { status: 'retained' }
}

export async function drainPublicationOutbox() {
  const client = getBusinessDatabase().client
  // Claim a lease and advance next_attempt_at inside a short transaction so HTTP calls never hold DB locks.
  const rows = await client.begin(
    (tx) =>
      tx<{ id: string; payload: unknown }[]>`
        with claimed as (
          select id
          from private.publication_outbox
          where next_attempt_at <= now()
          order by next_attempt_at
          limit 20
          for update skip locked
        )
        update private.publication_outbox as outbox
        set attempts = outbox.attempts + 1,
            next_attempt_at = now() + interval '5 minutes'
        from claimed
        where outbox.id = claimed.id
        returning outbox.id, outbox.payload`
  )
  let accepted = 0
  for (const row of rows) {
    const payload = row.payload as { section: string; source: string; id: string; title: string }
    try {
      const result = await updateContent({
        section: `/${payload.section}`,
        source: payload.source,
        publicationId: row.id,
        durablePublication: true,
        article: { id: payload.id, title: payload.title, previousTitle: payload.title }
      })
      if (!result.cacheInvalidated || !result.publicationAccepted)
        throw new Error('publication_unavailable')
      await client`delete from private.publication_outbox where id=${row.id}`
      accepted++
    } catch {
      // Claim already deferred next_attempt_at by 5 minutes; keep the row for retry.
    }
  }
  return { processed: rows.length, accepted }
}
