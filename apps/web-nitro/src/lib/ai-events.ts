export interface AiEvent {
  id: string
  slug: string
  title: string
  summary: string
  occurred_at: string
  first_published_at: string
  updated_at: string
  sources?: string[]
}
export interface EventPage {
  items: AiEvent[]
  nextCursor: string | null
}
export const validEventSlug = (slug: string) =>
  slug.length <= 200 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)
