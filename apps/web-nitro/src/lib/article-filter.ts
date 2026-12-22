import type { OutboundReturnPath } from './outbound-link'

export interface ArticleFilter {
  section?: OutboundReturnPath
  source?: string
  sources?: string[]
}

export function parseArticleFilter(
  section: string | null,
  source: string | null,
  sources?: string | null
): ArticleFilter {
  return {
    ...(section ? { section: section as OutboundReturnPath } : {}),
    ...(source ? { source } : {}),
    ...(sources ? { sources: sources.split(',').filter(Boolean) } : {})
  }
}
