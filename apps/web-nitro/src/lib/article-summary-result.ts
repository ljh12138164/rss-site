import { DEFAULT_LOCALE, type SiteLocale } from './site-locale'

export const ARTICLE_SUMMARY_VERSION = 'cloudflare-qwen3-30b-a3b-fp8-zh-v2'

export interface SummaryResult {
  overview: string
  keyPoints: string[]
}

export interface ArticleSummary extends SummaryResult {
  basis: 'content' | 'excerpt'
}

export type BilingualNewsSummary = Record<SiteLocale, ArticleSummary>

export function isSummaryResult(value: unknown): value is SummaryResult {
  if (!value || typeof value !== 'object') return false
  const item = value as Record<string, unknown>
  return (
    typeof item.overview === 'string' &&
    Boolean(item.overview.trim()) &&
    item.overview.length <= 800 &&
    Array.isArray(item.keyPoints) &&
    item.keyPoints.length >= 3 &&
    item.keyPoints.length <= 5 &&
    item.keyPoints.every(
      (point: unknown) => typeof point === 'string' && Boolean(point.trim()) && point.length <= 500
    )
  )
}

export function isArticleSummary(value: unknown): value is ArticleSummary {
  return (
    isSummaryResult(value) &&
    'basis' in value &&
    (value.basis === 'content' || value.basis === 'excerpt')
  )
}

export function isBilingualNewsSummary(value: unknown): value is BilingualNewsSummary {
  if (!value || typeof value !== 'object') return false
  const item = value as Record<string, unknown>
  return isArticleSummary(item['zh-CN']) && isArticleSummary(item.en)
}

export function extractNewsSummary(value: unknown, locale: SiteLocale): ArticleSummary | null {
  if (value && typeof value === 'object') {
    const localized = (value as Record<string, unknown>)[locale]
    if (isArticleSummary(localized)) return localized
  }
  if (locale === DEFAULT_LOCALE && isArticleSummary(value)) return value
  return null
}
