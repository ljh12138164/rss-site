'use client'

import { hc } from 'hono/client'
import { Languages, LoaderCircle } from 'lucide-react'
import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { pairBilingualBlocks } from '../lib/article-bilingual'
import { looksLikeEnglish } from '../lib/article-language'
import { readArticleTranslationStream } from '../lib/article-translation-stream'
import type { AppType } from '../lib/hono-app'
import { estimateReadingMinutes } from '../lib/reading-progress'
import { parseZhihuQaContent } from '../lib/zhihu-qa'
import { ActionButton } from './action-button'
import { ArticleHtmlBody } from './article-html-body'
import { ArticleReadingTools } from './article-reading-tools'
import { useSiteLocale } from './site-language'
import { UiSegmentedGroup } from './ui/segmented-group'
import { ZhihuQaBody } from './zhihu-qa-body'

const api = hc<AppType>('/')

interface Translation {
  title: string
  contentHtml: string | null
  summary: string | null
}

export type ReadingMode = 'original' | 'bilingual' | 'chinese'

interface ArticleTranslationProps {
  articleId: string
  source: string
  title: string
  contentHtml: string
  summary: string | null
  canTranslate: boolean
  sourceLabel: ReactNode
  metadata: ReactNode
  summaryControl?: ReactNode
  eventTimeline?: ReactNode
  video?: ReactNode
}

function StreamingSkeleton({ label }: { label: string }) {
  return (
    <div aria-live="polite" className="mt-6 space-y-3 rounded-lg border border-border bg-card p-5">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <LoaderCircle className="size-3.5 animate-spin text-primary" aria-hidden="true" />
        <span>{label}</span>
      </div>
      <div aria-hidden="true" className="space-y-2">
        <div className="skeleton-shimmer h-3 w-full rounded-md bg-skeleton" />
        <div className="skeleton-shimmer h-3 w-5/6 rounded-md bg-skeleton" />
        <div className="skeleton-shimmer h-3 w-2/3 rounded-md bg-skeleton" />
      </div>
    </div>
  )
}

export function ArticleTranslation({
  articleId,
  source,
  title,
  contentHtml,
  summary,
  canTranslate,
  sourceLabel,
  metadata,
  summaryControl,
  eventTimeline,
  video
}: ArticleTranslationProps) {
  const t = useTranslations('article')
  const locale = useSiteLocale()
  const translationEnabled = canTranslate && locale === 'zh-CN'
  const [translation, setTranslation] = useState<Translation | null>(null)
  const [draft, setDraft] = useState<Translation | null>(null)
  const [progress, setProgress] = useState<{ completed: number; total: number } | null>(null)
  const [mode, setMode] = useState<ReadingMode>('original')
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')
  const requestRef = useRef<AbortController | null>(null)
  const userSelectedModeRef = useRef(false)

  useEffect(() => {
    return () => {
      requestRef.current?.abort()
    }
  }, [])

  const { hasBody, originalLang } = useMemo(() => {
    const text = (contentHtml || summary || title).replace(/<[^>]*>/g, '')
    return {
      hasBody: Boolean(
        contentHtml && (text.trim() || /<(?:img|video|source)\b[^>]*\bsrc="/i.test(contentHtml))
      ),
      originalLang: looksLikeEnglish(text) ? 'en' : 'zh-CN'
    }
  }, [contentHtml, summary, title])
  const zhihuQa = source === 'zhihu' && contentHtml ? parseZhihuQaContent(contentHtml) : null

  function handleModeChange(next: ReadingMode) {
    userSelectedModeRef.current = true
    setMode(next)
  }

  async function requestTranslation() {
    if (!translationEnabled || isLoading) return
    if (translation) {
      handleModeChange(mode === 'original' ? 'chinese' : 'original')
      return
    }

    userSelectedModeRef.current = false
    const controller = new AbortController()
    requestRef.current = controller
    setIsLoading(true)
    setError('')
    setDraft(null)
    setProgress(null)
    try {
      const response = await api.api.articles.translate.$post(
        {
          json: { id: articleId, source }
        },
        {
          init: {
            signal: AbortSignal.any([controller.signal, AbortSignal.timeout(300_000)]),
            headers: { accept: 'application/x-ndjson', 'content-type': 'application/json' }
          }
        }
      )
      const result = await readArticleTranslationStream(response, (partial, nextProgress) => {
        if (controller.signal.aborted) return
        setDraft(partial)
        setProgress(nextProgress)
        if (!userSelectedModeRef.current) setMode('chinese')
      })
      if (controller.signal.aborted) return
      setTranslation(result)
      setDraft(null)
      setProgress(null)
      if (!userSelectedModeRef.current) setMode('chinese')
    } catch (requestError) {
      if (controller.signal.aborted) return
      setDraft(null)
      setProgress(null)
      if (!translation) setMode('original')
      setError(
        requestError instanceof DOMException && requestError.name === 'TimeoutError'
          ? t('translateTimeout')
          : requestError instanceof Error
            ? requestError.message
            : t('translateFailed')
      )
    } finally {
      if (!controller.signal.aborted) setIsLoading(false)
    }
  }

  const activeTranslation = translation ?? draft

  // Derived display titles
  const isBilingual = translationEnabled && mode === 'bilingual' && Boolean(activeTranslation)
  const isChinese = translationEnabled && mode === 'chinese' && Boolean(activeTranslation)

  const displayedTitle = isChinese && activeTranslation ? activeTranslation.title || title : title
  const titleLang = /\p{Script=Han}/u.test(title)
    ? 'zh-CN'
    : /[A-Za-z]/.test(title)
      ? 'en'
      : originalLang

  return (
    <>
      <header className="max-w-[46rem] border-b border-border pb-7 sm:pb-9">
        {sourceLabel}
        <h1
          data-motion="hero-stagger"
          lang={isChinese ? 'zh-CN' : titleLang}
          className="headline-display text-pretty text-2xl leading-[1.3] tracking-[-0.025em] sm:text-[2rem] sm:leading-[1.24]"
        >
          {displayedTitle}
        </h1>
        {isBilingual && activeTranslation && (
          <p
            lang="zh-CN"
            className="mt-3 text-pretty text-xl font-medium text-muted-foreground/90 sm:text-2xl"
          >
            {activeTranslation.title || title}
          </p>
        )}
        {metadata}
        {translationEnabled && (
          <div data-motion="hero-stagger" className="mt-5 flex flex-wrap items-center gap-3">
            {activeTranslation ? (
              <>
                <UiSegmentedGroup
                  ariaLabel="双语阅读模式选择"
                  value={mode}
                  onChange={handleModeChange}
                  options={[
                    { value: 'chinese', label: '仅译文' },
                    { value: 'bilingual', label: '双语对照' },
                    { value: 'original', label: '仅原文' }
                  ]}
                />
                {isLoading && (
                  <span
                    aria-live="polite"
                    className="inline-flex items-center gap-1.5 font-mono text-xs text-muted-foreground tabular-nums"
                  >
                    <LoaderCircle
                      className="size-3.5 animate-spin text-primary"
                      aria-hidden="true"
                    />
                    <span>
                      {progress && progress.total > 0
                        ? `正在翻译 ${progress.completed}/${progress.total}…`
                        : '正在翻译中…'}
                    </span>
                  </span>
                )}
              </>
            ) : (
              <ActionButton variant="primary" onPress={requestTranslation} isDisabled={isLoading}>
                {isLoading ? (
                  <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Languages className="size-4" aria-hidden="true" />
                )}
                {isLoading ? '正在翻译中…' : '翻译为中文'}
              </ActionButton>
            )}
          </div>
        )}
        {translationEnabled && error && (
          <p className="mt-3 text-sm text-destructive" role="alert">
            {error}
          </p>
        )}
      </header>
      {video && <div className="max-w-[46rem]">{video}</div>}
      {summaryControl && <div className="max-w-[46rem]">{summaryControl}</div>}
      {eventTimeline && <div className="max-w-[46rem]">{eventTimeline}</div>}
      {(!video || hasBody || summary) && (
        <ArticleReadingTools
          articleId={articleId}
          contentKey={
            translationEnabled ? `${mode}:${translation ? 'ready' : 'pending'}` : 'original'
          }
          minutes={video ? null : estimateReadingMinutes(contentHtml || summary || '')}
        >
          <section
            id="article-body-root"
            aria-label={
              video ? t('bilibiliDescription') : t(hasBody ? 'contentLabel' : 'excerptLabel')
            }
            className={video ? 'pb-6' : 'py-8 sm:py-10'}
          >
            {isBilingual && activeTranslation ? (
              hasBody ? (
                <div className="bilingual-article space-y-6">
                  {pairBilingualBlocks(contentHtml, activeTranslation.contentHtml ?? '').map(
                    (pair) => (
                      <div key={pair.id} className="bilingual-pair group">
                        {pair.original && (
                          <ArticleHtmlBody
                            html={pair.original}
                            lang={originalLang}
                            className="article-content text-foreground font-serif leading-relaxed"
                          />
                        )}
                        {pair.translated && (
                          <ArticleHtmlBody
                            html={pair.translated}
                            lang="zh-CN"
                            className="article-content mt-2.5 rounded-lg border border-primary/25 bg-primary/6 px-4 py-2.5 font-sans text-[0.95em] leading-relaxed text-muted-foreground transition-colors group-hover:border-primary/45 group-hover:text-foreground"
                          />
                        )}
                      </div>
                    )
                  )}
                </div>
              ) : (
                <div className="bilingual-summary space-y-4">
                  {summary && (
                    <div className="rounded-lg border border-border bg-card p-5">
                      <p className="mb-2 font-mono text-xs font-semibold text-muted-foreground">
                        原文摘要
                      </p>
                      <p
                        lang={originalLang}
                        className="whitespace-pre-line text-sm leading-7 text-foreground/90"
                      >
                        {summary}
                      </p>
                    </div>
                  )}
                  {activeTranslation.summary ? (
                    <div className="rounded-lg border border-primary/35 bg-primary/8 p-5">
                      <p className="mb-2 font-mono text-xs font-semibold text-primary">中文摘要</p>
                      <p
                        lang="zh-CN"
                        className="whitespace-pre-line text-sm leading-7 text-foreground"
                      >
                        {activeTranslation.summary}
                      </p>
                    </div>
                  ) : (
                    isLoading && !translation && <StreamingSkeleton label="正在翻译摘要…" />
                  )}
                </div>
              )
            ) : isChinese && activeTranslation ? (
              activeTranslation.contentHtml ? (
                <>
                  <ArticleHtmlBody html={activeTranslation.contentHtml} lang="zh-CN" />
                  {isLoading && !translation && <StreamingSkeleton label="正在流式翻译后续段落…" />}
                </>
              ) : activeTranslation.summary ? (
                <div className="article-content">
                  <p className="mb-4 font-mono text-xs text-muted-foreground">{t('excerpt')}</p>
                  <p lang="zh-CN" className="whitespace-pre-line">
                    {activeTranslation.summary}
                  </p>
                </div>
              ) : isLoading && !translation ? (
                <StreamingSkeleton label={hasBody ? '正在翻译正文…' : '正在翻译摘要…'} />
              ) : (
                <p className="text-base leading-8 text-muted-foreground">{t('noBodyFallback')}</p>
              )
            ) : zhihuQa ? (
              <ZhihuQaBody qa={zhihuQa} lang={originalLang} />
            ) : hasBody && contentHtml ? (
              <ArticleHtmlBody html={contentHtml} lang={originalLang} />
            ) : summary ? (
              <div className="article-content">
                <p className="mb-4 font-mono text-xs text-muted-foreground">{t('excerpt')}</p>
                <p lang={originalLang} className="whitespace-pre-line">
                  {summary}
                </p>
              </div>
            ) : (
              <p className="text-base leading-8 text-muted-foreground">{t('noBodyFallback')}</p>
            )}
          </section>
        </ArticleReadingTools>
      )}
    </>
  )
}
