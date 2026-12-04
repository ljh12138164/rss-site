import { getBusinessDatabase } from './business-db'
import {
  type NewsCandidate,
  type NewsInput,
  newsSentences,
  type Suggestion
} from './news-event-model'

export type ReviewItem = NewsInput & { suggestion: Suggestion; candidates: NewsCandidate[] }
export type Resolution = {
  action: 'advance' | 'support' | 'dismiss' | 'retry'
  version: string
  candidate: string
  fact: string
  oldSpan: number
  newSpan: number
}

export async function newsEventQueue() {
  const sql = getBusinessDatabase().client
  const counts = await sql<
    { status: string; count: number; retrying: number }[]
  >`select status,count(*)::int as count,count(*) filter (where failures>0)::int as retrying from private.news_event_inputs group by status`
  const inputs = await sql<
    (NewsInput & { suggestion: Suggestion })[]
  >`select id,version::text,title,excerpt,url,reported_at,suggestion
    from private.news_event_inputs where status='review' order by reported_at,id limit 12`
  const ids = inputs.flatMap((row) => row.suggestion.candidates.map((ref) => ref.id))
  const candidates = ids.length
    ? await sql<
        NewsCandidate[]
      >`select i.id,i.version::text,i.title,i.excerpt,i.url,i.reported_at,e.node_id
    from private.news_event_inputs i left join private.news_event_evidence e on e.input_id=i.id and e.version=i.version
    where i.id in ${sql(ids)} and i.status<>'withdrawn'`
    : []
  return {
    counts,
    items: inputs.map((row) => ({
      ...row,
      candidates: row.suggestion.candidates.flatMap((ref) => {
        const candidate = candidates.find(
          (c) => c.id === ref.id && c.version === ref.version && c.node_id === ref.node_id
        )
        return candidate ? [candidate] : []
      })
    }))
  }
}

type ReviewRow = NewsInput & { status: string; source: string; suggestion: Suggestion }
export async function resolveSuggestion(id: string, input: Resolution, actor: string) {
  const sql = getBusinessDatabase().client
  return sql.begin(async (tx) => {
    const ids = ['dismiss', 'retry'].includes(input.action) ? [id] : [id, input.candidate]
    const rows = await tx<
      ReviewRow[]
    >`select id,version::text,title,excerpt,url,reported_at,status,source,suggestion
      from private.news_event_inputs where id in ${tx(ids)} order by id for update`
    const current = rows.find((row) => row.id === id)
    if (!current || current.version !== input.version) return 'conflict'
    if (current.status !== 'review') {
      const [prior] = await tx`select 1 from private.news_event_inputs where id=${id}
        and resolution=${JSON.stringify(input)}::text::jsonb and reviewer=${actor}`
      return prior ? 'saved' : 'conflict'
    }
    if (input.action === 'retry') {
      await tx`update private.news_event_inputs set status='pending',suggestion=null,retry_at=now() where id=${id}`
      return 'saved'
    }
    if (input.action !== 'dismiss') {
      const old = rows.find((row) => row.id === input.candidate)
      const ref = current.suggestion.candidates.find((c) => c.id === input.candidate)
      if (!old || !ref || old.status === 'withdrawn' || ref.version !== old.version)
        return 'conflict'
      const oldQuote = newsSentences(old)[input.oldSpan]
      const newQuote = newsSentences(current)[input.newSpan]
      if (!oldQuote || !newQuote) return 'invalid'
      const [anchor] = await tx`select n.id,n.event_id from private.news_event_evidence s
        join private.news_event_nodes n on n.id=s.node_id where s.input_id=${old.id} and s.version=${old.version}`
      if ((anchor?.id ?? null) !== ref.node_id) return 'conflict'
      async function addNode(eventId: string, text: string, at: string) {
        const [node] = await tx`insert into private.news_event_nodes(event_id,fact,reported_at)
          values(${eventId},${text},${at}) returning id`
        return node.id as string
      }
      async function addSource(nodeId: string, article: ReviewRow, quote: string) {
        await tx`insert into private.news_event_evidence(input_id,node_id,version,title,url,source,quote)
          values(${article.id},${nodeId},${article.version},${article.title},${article.url},${article.source},${quote})
          on conflict(input_id) do update set node_id=excluded.node_id,version=excluded.version,title=excluded.title,
            url=excluded.url,source=excluded.source,quote=excluded.quote`
      }
      let eventId = anchor?.event_id
      let nodeId = anchor?.id
      if (!anchor) {
        const [event] =
          await tx`insert into private.news_events(title) values(${old.title}) returning id`
        eventId = event.id
        nodeId = await addNode(eventId, old.title, old.reported_at)
        await addSource(nodeId, old, oldQuote)
        await tx`update private.news_event_inputs set status='approved',reviewer=${actor},decided_at=now() where id=${old.id}`
      }
      if (input.action === 'advance')
        nodeId = await addNode(eventId, input.fact, current.reported_at)
      await addSource(nodeId, current, newQuote)
    }
    await tx`update private.news_event_inputs set status=${input.action === 'dismiss' ? 'dismissed' : 'approved'},
      resolution=${JSON.stringify(input)}::text::jsonb,reviewer=${actor},decided_at=now() where id=${id}`
    return 'saved'
  })
}

// Only nodes with a current, editor-confirmed source can be published.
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
