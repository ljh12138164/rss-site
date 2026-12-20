import { getSignalSource } from '@rss-site/signals'
import { parseArticleFilter } from './article-filter'

export const SEARCH_PAGE_SIZE = 20

export type SearchRange = 'all' | 'day' | 'week'

export function parseSearchScope(
  section: string | null,
  source: string | null,
  range = 'all',
  at?: string,
  now = Date.now()
) {
  const filter = parseArticleFilter(section, source)
  if (filter.source && !getSignalSource(filter.source).isArticle) throw new Error('Invalid source')
  if (!['all', 'day', 'week'].includes(range)) throw new Error('Invalid range')
  const timestamp = at === undefined ? now : Date.parse(at)
  if (!Number.isFinite(timestamp) || timestamp > now + 60000 || timestamp < 0)
    throw new Error('Invalid snapshot')
  return {
    ...filter,
    at: new Date(timestamp).toISOString(),
    since:
      range === 'all'
        ? undefined
        : new Date(timestamp - (range === 'day' ? 1 : 7) * 86400000).toISOString()
  }
}

export interface SearchArticle {
  id: string
  title: string
  summary: string | null
  source: string
  section: string
  url: string
  published_at: string | null
}

export function searchValidation(query: string) {
  if (Array.from(query.trim()).length < 2) return '请输入至少 2 个字或字符'
  if (query.length > 80) return '关键词请控制在 80 个字符以内'
  if (query.includes('*')) return '请去掉星号后再搜索'
  return null
}

export function searchFilter(query: string) {
  // Quote the PostgREST value separately from escaping SQL LIKE wildcards.
  const pattern = JSON.stringify(`%${query.replace(/[\\%_]/g, '\\$&')}%`)
  return `title.ilike.${pattern},summary.ilike.${pattern}`
}

// Keep literal searches (including C++, %, and _) unchanged. Limit SQL predicates
// for unspaced Chinese phrases and explicit multi-word Chinese queries.
let chineseSegmenter: Intl.Segmenter | undefined

export function searchTerms(query: string) {
  if (!/\p{Script=Han}/u.test(query) || !/^[\p{L}\p{N}\s]+$/u.test(query)) return [query]
  if (typeof Intl.Segmenter !== 'function') return [query]
  chineseSegmenter ??= new Intl.Segmenter('zh', { granularity: 'word' })
  const words = new Set<string>()
  // Some ICU dictionaries split unknown words into individual Han characters.
  // Keep adjacent ones together instead of matching each anywhere in an article.
  let hanRun = ''
  for (const { segment, isWordLike } of chineseSegmenter.segment(query)) {
    if (!isWordLike && segment.trim()) return [query]
    if (isWordLike && /^\p{Script=Han}$/u.test(segment)) {
      hanRun += segment
      continue
    }
    if (hanRun) words.add(hanRun)
    hanRun = ''
    if (isWordLike) words.add(segment)
    if (words.size > 4) return [query]
  }
  if (hanRun) words.add(hanRun)
  const terms = Array.from(words)
  if (terms.length < 2 || terms.length > 4 || !terms.some((term) => !/^.$/u.test(term)))
    return [query]
  return terms.sort((a, b) => b.length - a.length)
}

export function searchExcerpt(text: string, query: string, terms: readonly string[] = [query]) {
  const lower = text.toLowerCase()
  let position = lower.indexOf(query.toLowerCase())
  if (position < 0 && terms.length > 1) {
    for (const term of terms) {
      const match = lower.indexOf(term.toLowerCase())
      if (match >= 0 && (position < 0 || match < position)) position = match
    }
  }
  const start = Math.max(0, position - 30)
  const end = start + Math.max(120, query.length + 60)
  return `${start ? '…' : ''}${text.slice(start, end)}${end < text.length ? '…' : ''}`
}
