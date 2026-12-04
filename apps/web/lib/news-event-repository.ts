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
export async function readNewsEvent(id: string) {
  const sql = getBusinessDatabase().client
  const rows = await sql<
    {
      title: string
      id: string
      fact: string
      reported_at: string
      source: string
      evidence_id: string
      article: string
      url: string
      quote: string
    }[]
  >`
    select t.title,n.id,n.fact,n.reported_at,e.input_id as evidence_id,e.source,e.title as article,e.url,e.quote
    from private.news_events t join private.news_event_nodes n on n.event_id=t.id
    join private.news_event_evidence e on e.node_id=n.id join private.news_event_inputs i on i.id=e.input_id
    and i.version=e.version and i.status<>'withdrawn' where t.id=${id} order by n.reported_at,n.id,e.source,e.input_id`
  return new Set(rows.map((row) => row.id)).size >= 2 ? rows : []
}
