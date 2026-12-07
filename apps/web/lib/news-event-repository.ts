import type { TransactionSql } from 'postgres'
import { getBusinessDatabase } from './business-db'
import { isNewsRoundup, type NewsInput, newsSentences, type Suggestion } from './news-event-model'

type EventArticle = NewsInput & { source: string }

async function addNode(tx: TransactionSql, eventId: string, article: EventArticle) {
  const [node] = await tx<
    { id: string }[]
  >`insert into private.news_event_nodes(event_id,fact,reported_at)
    values(${eventId},${article.title},${article.reported_at}) returning id`
  return node.id
}

async function addEvidence(
  tx: TransactionSql,
  nodeId: string,
  article: EventArticle,
  quote: string
) {
  await tx`insert into private.news_event_evidence(input_id,node_id,version,title,url,source,quote)
    values(${article.id},${nodeId},${article.version},${article.title},${article.url},${article.source},${quote})
    on conflict(input_id) do update set node_id=excluded.node_id,version=excluded.version,title=excluded.title,
      url=excluded.url,source=excluded.source,quote=excluded.quote`
}

export async function linkNewsEvent(
  tx: TransactionSql,
  current: EventArticle,
  suggestion: Suggestion | null
) {
  if (
    !suggestion ||
    !['support', 'advance'].includes(suggestion.decision) ||
    isNewsRoundup(current)
  )
    return
  const ref = Array.isArray(suggestion.candidates)
    ? suggestion.candidates.find((candidate) => candidate?.id === suggestion.candidate)
    : undefined
  const { oldQuote, newQuote } = suggestion
  if (!ref || !oldQuote || !newQuote || !newsSentences(current).includes(newQuote)) return

  const [old] = await tx<
    EventArticle[]
  >`select id,version::text,title,excerpt,url,reported_at,source
    from private.news_event_inputs where id=${ref.id} and version=${ref.version}
    and status not in ('withdrawn','pending','running')
    and (reported_at,id)<(${current.reported_at}::timestamptz,${current.id}::uuid) for update`
  if (!old || isNewsRoundup(old) || !newsSentences(old).includes(oldQuote)) return

  let [anchor] = await tx<{ id: string; event_id: string }[]>`select n.id,n.event_id
    from private.news_event_evidence e join private.news_event_nodes n on n.id=e.node_id
    where e.input_id=${old.id} and e.version=${old.version}`
  if (!anchor) {
    const [event] = await tx<
      { id: string }[]
    >`insert into private.news_events(title) values(${old.title}) returning id`
    const id = await addNode(tx, event.id, old)
    await addEvidence(tx, id, old, oldQuote)
    anchor = { id, event_id: event.id }
  }

  let nodeId = anchor.id
  if (suggestion.decision === 'advance' && newQuote !== oldQuote) {
    const [existing] = await tx<{ id: string }[]>`select n.id from private.news_event_nodes n
      join private.news_event_evidence e on e.node_id=n.id
      where n.event_id=${anchor.event_id} and e.quote=${newQuote} order by n.reported_at,n.id limit 1`
    if (!existing) {
      await addEvidence(tx, await addNode(tx, anchor.event_id, current), current, newQuote)
      return 'advance'
    }
    nodeId = existing.id
  }
  await addEvidence(tx, nodeId, current, newQuote)
  return 'support'
}

// Only nodes with current evidence count towards a public timeline.
export async function listNewsEvents(articleId?: string, limit = 50, offset = 0) {
  const sql = getBusinessDatabase().client
  return sql<
    { id: string; title: string; latest: string; nodes: number }[]
  >`select t.id,t.title,max(n.reported_at) as latest,
    count(distinct n.id)::int as nodes from private.news_events t join private.news_event_nodes n on n.event_id=t.id
    join private.news_event_evidence e on e.node_id=n.id join private.news_event_inputs i
    on i.id=e.input_id and i.version=e.version and i.status<>'withdrawn'
    ${
      articleId
        ? sql`where t.id in (
      select member.event_id from private.news_event_inputs a
      join private.news_event_evidence link on link.input_id=a.id and link.version=a.version
      join private.news_event_nodes member on member.id=link.node_id
      where a.article_id=${articleId} and a.status<>'withdrawn')`
        : sql``
    }
    group by t.id having count(distinct n.id)>=2
    order by latest desc,t.id limit ${limit} offset ${offset}`
}
export async function readNewsEvent(id: string): Promise<NewsEventReport[]> {
  const sql = getBusinessDatabase().client
  const rows = await sql<NewsEventReport[]>`
    select t.title,n.id,n.fact,n.reported_at,e.input_id as evidence_id,i.article_id,e.source,e.title as article,e.url,e.quote
    from private.news_events t join private.news_event_nodes n on n.event_id=t.id
    join private.news_event_evidence e on e.node_id=n.id join private.news_event_inputs i on i.id=e.input_id
    and i.version=e.version and i.status<>'withdrawn' where t.id=${id} order by n.reported_at,n.id,e.source,e.input_id`
  return new Set(rows.map((row) => row.id)).size >= 2 ? rows : []
}

export type NewsEventReport = {
  title: string
  id: string
  fact: string
  reported_at: string
  source: string
  evidence_id: string
  article_id: string | null
  article: string
  url: string
  quote: string
}

export interface NewsEventPreviewNode {
  id: string
  fact: string
  reportedAt: string
  articleId: string | null
  source: string
  article: string
  url: string
}

export interface HomeArticleNewsEvent {
  id: string
  title: string
  nodeCount: number
  sourceCount: number
  earliest: NewsEventPreviewNode
  latest: NewsEventPreviewNode
}

type ArticleEventRow = {
  event_id: string
  title: string
  node_id: string
  fact: string
  reported_at: string | Date
  evidence_id: string
  article_id: string | null
  source: string
  article: string
  url: string
}

function toIsoString(value: string | Date): string {
  return value instanceof Date ? value.toISOString() : String(value)
}

function toPreviewNode(row: ArticleEventRow): NewsEventPreviewNode {
  return {
    id: row.node_id,
    fact: row.fact,
    reportedAt: toIsoString(row.reported_at),
    articleId: row.article_id,
    source: row.source,
    article: row.article,
    url: row.url
  }
}

export async function readNewsEventsByArticleIds(
  articleIds: string[]
): Promise<Map<string, HomeArticleNewsEvent>> {
  const uniqueIds = Array.from(new Set(articleIds.filter(Boolean)))
  if (!uniqueIds.length) return new Map()

  const sql = getBusinessDatabase().client
  const rows = await sql<ArticleEventRow[]>`
    select t.id as event_id,t.title,n.id as node_id,n.fact,n.reported_at,
      e.input_id as evidence_id,i.article_id,e.source,e.title as article,e.url
    from private.news_events t
    join private.news_event_nodes n on n.event_id=t.id
    join private.news_event_evidence e on e.node_id=n.id
    join private.news_event_inputs i on i.id=e.input_id and i.version=e.version and i.status<>'withdrawn'
    where t.id in (
      select member.event_id from private.news_event_inputs a
      join private.news_event_evidence link on link.input_id=a.id and link.version=a.version
      join private.news_event_nodes member on member.id=link.node_id
      where a.article_id in ${sql(uniqueIds)} and a.status<>'withdrawn'
    )
    order by n.reported_at,n.id,e.source,e.input_id`

  const rowsByEvent = new Map<string, ArticleEventRow[]>()
  for (const row of rows) {
    const group = rowsByEvent.get(row.event_id)
    if (group) group.push(row)
    else rowsByEvent.set(row.event_id, [row])
  }

  const targetIds = new Set(uniqueIds)
  const result = new Map<string, HomeArticleNewsEvent>()

  for (const [eventId, eventRows] of rowsByEvent) {
    const nodes: ArticleEventRow[] = []
    const seenNodes = new Set<string>()
    for (const row of eventRows) {
      if (seenNodes.has(row.node_id)) continue
      seenNodes.add(row.node_id)
      nodes.push(row)
    }
    if (nodes.length < 2) continue

    const event: HomeArticleNewsEvent = {
      id: eventId,
      title: eventRows[0].title,
      nodeCount: nodes.length,
      sourceCount: eventRows.length,
      earliest: toPreviewNode(nodes[0]),
      latest: toPreviewNode(nodes[nodes.length - 1])
    }

    for (const row of eventRows) {
      if (!row.article_id || !targetIds.has(row.article_id)) continue
      const existing = result.get(row.article_id)
      if (!existing || event.latest.reportedAt > existing.latest.reportedAt) {
        result.set(row.article_id, event)
      }
    }
  }

  return result
}

export async function readNewsEventTimelines(articleId?: string, limit?: number) {
  const events = await listNewsEvents(articleId, limit)
  const timelines = await Promise.all(
    events.map(async ({ id, title }) => ({ id, title, entries: await readNewsEvent(id) }))
  )
  return timelines.filter(({ entries }) => entries.length > 0)
}
