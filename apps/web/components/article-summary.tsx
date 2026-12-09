'use client'

import { hc } from 'hono/client'
import { ChevronDown, ChevronUp, Sparkles } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useEffect, useId, useRef, useState } from 'react'
import { readLocalSummary, writeLocalSummary } from '../lib/article-summary-cache'
import type { ArticleSummary as Summary, SummaryResult } from '../lib/article-summary-result'
import { readSummaryStream } from '../lib/article-summary-stream'
import type { AppType } from '../lib/hono-app'
import { DEFAULT_LOCALE, type SiteLocale } from '../lib/site-locale'
import { ActionButton } from './action-button'
import { useSiteLocale } from './site-language'

const api = hc<AppType>('/')

type SummaryErrorKey =
  | 'summaryNotFound'
  | 'summaryInvalidArticle'
  | 'summaryInvalidSkill'
  | 'summarySkillNotFound'
  | 'summarySkillNoMd'
  | 'summarySkillTooLong'
  | 'summaryBusy'
  | 'summaryServiceDown'
  | 'summaryTooShort'
  | 'summaryTooLong'
  | 'summaryUnavailable'

const SUMMARY_ERROR_KEYS = new Map<string, SummaryErrorKey>([
  ['文章不存在', 'summaryNotFound'],
  ['文章参数无效', 'summaryInvalidArticle'],
  ['Skill 参数无效', 'summaryInvalidSkill'],
  ['Skill 未找到', 'summarySkillNotFound'],
  ['暂未收录 SKILL.md，无法生成总结', 'summarySkillNoMd'],
  ['SKILL.md 内容过长，请阅读原文', 'summarySkillTooLong'],
  ['总结任务较多，请稍后重试', 'summaryBusy'],
  ['总结服务暂不可用，请检查 ai-base 配置或稍后重试', 'summaryServiceDown'],
  ['文章内容少于 200 字，无需生成总结', 'summaryTooShort'],
  ['文章内容超过总结长度限制，请查看原文', 'summaryTooLong'],
  ['暂时无法生成总结，请稍后重试', 'summaryUnavailable']
])

interface ArticleSummaryProps {
  articleId: string
  cacheKey: string
  kind?: 'article' | 'skill'
  automatic?: boolean
}

export function ArticleSummary({ cacheKey, ...props }: ArticleSummaryProps) {
  const locale = useSiteLocale()
  const localizedKey = locale === DEFAULT_LOCALE ? cacheKey : `${locale}:${cacheKey}`
  return <SummaryPanel key={localizedKey} cacheKey={localizedKey} locale={locale} {...props} />
}

function SummaryPanel({
  articleId,
  cacheKey,
  kind = 'article',
  automatic = false,
  locale
}: ArticleSummaryProps & { locale: SiteLocale }) {
  const t = useTranslations('article')
  const tCommon = useTranslations('common')
  const [summary, setSummary] = useState<Summary | null>(null)
  const [draft, setDraft] = useState<SummaryResult | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<{
    key?: SummaryErrorKey | 'summaryTimeout'
    raw?: string
  } | null>(null)
  const [visible, setVisible] = useState(true)
  const restoration = useRef<Promise<Summary | null> | null>(null)
  const request = useRef<AbortController | null>(null)
  const contentId = useId()
  const displayed = summary ?? draft

  useEffect(() => {
    const controller = new AbortController()
    restoration.current = readLocalSummary(cacheKey).then(async (cached) => {
      if (cached || !automatic || locale !== DEFAULT_LOCALE || controller.signal.aborted)
        return cached
      try {
        const response = await api.api.news.summary[':id'].$get(
          { param: { id: articleId } },
          {
            init: {
              priority: 'low',
              signal: AbortSignal.any([controller.signal, AbortSignal.timeout(3000)])
            }
          }
        )
        return response.ok ? (await response.json()).summary : null
      } catch {
        return null
      }
    })
    void restoration.current.then((cached) => {
      if (!controller.signal.aborted && cached) setSummary(cached)
    })
    return () => {
      controller.abort()
      request.current?.abort()
    }
  }, [articleId, automatic, cacheKey, locale])

  async function summarize() {
    if (pending) return
    if (summary) {
      setVisible(!visible)
      return
    }
    setPending(true)
    setError(null)
    setDraft(null)
    const controller = new AbortController()
    request.current = controller
    try {
      const cached = await (restoration.current ?? readLocalSummary(cacheKey))
      controller.signal.throwIfAborted()
      if (cached) {
        setSummary(cached)
        setVisible(true)
        return
      }
      const invoke =
        kind === 'skill' ? api.api.skills.summarize.$post : api.api.articles.summarize.$post
      const response = await invoke(
        { json: { id: articleId, locale } },
        {
          init: {
            signal: AbortSignal.any([controller.signal, AbortSignal.timeout(130_000)]),
            headers: { accept: 'application/x-ndjson', 'content-type': 'application/json' }
          }
        }
      )
      const result = await readSummaryStream(response, (partial) => {
        if (!controller.signal.aborted) setDraft(partial)
      })
      controller.signal.throwIfAborted()
      setSummary(result)
      setDraft(null)
      setVisible(true)
      void writeLocalSummary(cacheKey, result)
    } catch (failure) {
      if (controller.signal.aborted) return
      setDraft(null)
      if (failure instanceof Error && failure.name === 'TimeoutError') {
        setError({ key: 'summaryTimeout' })
      } else if (failure instanceof Error) {
        const mapped = SUMMARY_ERROR_KEYS.get(failure.message)
        setError(mapped ? { key: mapped } : { raw: failure.message })
      } else {
        setError({ key: 'summaryUnavailable' })
      }
    } finally {
      if (!controller.signal.aborted) setPending(false)
    }
  }

  return (
    <section
      aria-label={t('summaryTitle')}
      data-spotlight
      data-motion="hero-stagger"
      className="editorial-surface spotlight-surface relative mt-6 rounded-xl p-5 sm:p-6"
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-primary via-primary/40 to-transparent"
      />
      <div className="flex min-w-0 items-center justify-between gap-3">
        <h2 className="flex min-w-0 items-center gap-2.5 text-balance font-mono text-sm font-semibold text-primary">
          <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-lg bg-primary/15">
            <Sparkles className="size-3.5 shrink-0" aria-hidden="true" />
          </span>
          <span className="truncate">{t('summaryTitle')}</span>
        </h2>
        <ActionButton
          variant="ghost"
          isDisabled={pending}
          onPress={summarize}
          aria-label={
            pending
              ? t('summaryGeneratingLabel')
              : summary
                ? visible
                  ? t('summaryCollapseLabel')
                  : t('summaryExpandLabel')
                : error
                  ? t('summaryRetryLabel')
                  : t('summaryGenerateLabel')
          }
          aria-expanded={summary ? visible : undefined}
          aria-controls={summary ? contentId : undefined}
          className="rounded-full border border-border/80 bg-background/70 px-3 text-xs text-primary hover:border-primary/50 hover:bg-accent hover:text-primary focus-visible:ring-2 focus-visible:ring-ring"
        >
          {pending
            ? t('summaryGenerating')
            : summary
              ? visible
                ? t('summaryCollapse')
                : t('summaryExpand')
              : error
                ? tCommon('retry')
                : t('summaryGenerate')}
          {summary &&
            (visible ? (
              <ChevronUp className="size-4 shrink-0" aria-hidden="true" />
            ) : (
              <ChevronDown className="size-4 shrink-0" aria-hidden="true" />
            ))}
        </ActionButton>
      </div>
      <div id={contentId} aria-live="polite" aria-busy={pending}>
        {pending && (
          <div className="mt-3">
            <p className="text-pretty text-sm text-muted-foreground">{t('summaryExtracting')}</p>
            {!draft && (
              <div aria-hidden="true" className="mt-3 space-y-2">
                <div className="skeleton-shimmer h-3 w-full rounded-md bg-skeleton" />
                <div className="skeleton-shimmer h-3 w-5/6 rounded-md bg-skeleton" />
                <div className="skeleton-shimmer h-3 w-2/3 rounded-md bg-skeleton" />
              </div>
            )}
          </div>
        )}
        {error && (
          <p role="alert" className="mt-3 text-pretty text-sm leading-6 text-destructive">
            {error.key ? t(error.key) : error.raw}
          </p>
        )}
        {displayed && visible && (
          <div className="mt-4 space-y-3 border-t border-border/70 pt-3.5">
            <p className="break-words text-pretty text-sm leading-7 text-foreground">
              {displayed.overview}
            </p>
            <ol className="space-y-2.5 text-sm leading-7">
              {displayed.keyPoints.map((point, index) => (
                <li className="flex items-start gap-2.5 break-words text-pretty" key={point}>
                  <span
                    aria-hidden="true"
                    className="mt-1 inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/12 font-mono text-[11px] font-semibold tabular-nums text-primary"
                  >
                    {index + 1}
                  </span>
                  <span className="min-w-0 flex-1">{point}</span>
                </li>
              ))}
            </ol>
            {summary && (
              <p className="pt-1 text-pretty font-mono text-xs leading-5 text-muted-foreground">
                {kind === 'skill'
                  ? t('summaryBasisSkill')
                  : summary.basis === 'excerpt'
                    ? t('summaryBasisExcerpt')
                    : t('summaryBasisContent')}
              </p>
            )}
          </div>
        )}
      </div>
    </section>
  )
}
