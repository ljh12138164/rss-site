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

export async function readNewsEventTimelines(): Promise<
  { id: string; title: string; entries: NewsEventReport[] }[]
> {
  return []
}
