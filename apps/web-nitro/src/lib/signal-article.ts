export interface SignalArticle {
  id: string
  section: string
  source: string
  sourceKey: string
  title: string
  url: string
  imageUrl?: string | null
  summary: string | null
  contentHtml?: string | null
  author: string | null
  publishedAt: string | Date | null
  firstSeenAt: string | Date
  lastSeenAt: string | Date
  isIndexable?: boolean
}
