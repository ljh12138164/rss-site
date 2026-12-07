'use client'

import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { useCallback, useEffect, useRef } from 'react'
import { articleArchiveHref } from '../lib/article-archive'
import { articlePageOptions, articleQueryKey } from '../lib/article-query'
import type { ArticleFilter, HomeArticlePage } from '../lib/home-articles'
import { useReadingList } from '../lib/reading-list'
import { ActionButton } from './action-button'
import { HotList } from './hot-list'

export function HomeArticleList({
  initialPage,
  initialError = false,
  section,
  source,
  sources,
  unreadOnly = false
}: {
  initialPage?: HomeArticlePage
  initialError?: boolean
  unreadOnly?: boolean
} & ArticleFilter) {
  const t = useTranslations('home')
  const tCommon = useTranslations('common')
  const client = useQueryClient()
  const { readingHistory } = useReadingList()
  const readIds = new Set(readingHistory.map((item) => item.id))
  const sentinel = useRef<HTMLDivElement>(null)
  const { data, fetchNextPage, hasNextPage, isFetching, isError, refetch } = useInfiniteQuery({
    queryKey: articleQueryKey({ section, source, sources }),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) =>
      client.fetchQuery(articlePageOptions({ section, source, sources }, pageParam)),
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    initialData:
      initialError || !initialPage ? undefined : { pages: [initialPage], pageParams: [null] },
    enabled: !initialError,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    retry: false
  })
  const pages = data?.pages ?? []
  const seen = new Set<string>()
  const seenEvents = new Set<string>()
  const items = pages
    .flatMap((page) => page.items)
    .filter((item) => {
      if (seen.has(item.articleId)) return false
      seen.add(item.articleId)
      if (unreadOnly && readIds.has(item.articleId)) return false
      if (item.newsEvent) {
        if (seenEvents.has(item.newsEvent.id)) return false
        seenEvents.add(item.newsEvent.id)
      }
      return true
    })
  const nextCursor = pages.at(-1)?.nextCursor ?? null
  const archiveHref =
    nextCursor && !unreadOnly
      ? articleArchiveHref({ section, source, sources }, nextCursor)
      : undefined
  const error = isError || (initialError && !data)

  useEffect(() => {
    if (nextCursor && !error)
      void client.prefetchQuery(articlePageOptions({ section, source, sources }, nextCursor))
  }, [client, nextCursor, section, source, sources, error])

  const loadMore = useCallback(async () => {
    if (isFetching) return
    if (!data) await refetch()
    else if (hasNextPage) await fetchNextPage({ cancelRefetch: false })
  }, [isFetching, data, refetch, hasNextPage, fetchNextPage])

  useEffect(() => {
    if (
      !sentinel.current ||
      !hasNextPage ||
      isFetching ||
      error ||
      !('IntersectionObserver' in window)
    )
      return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) void loadMore()
      },
      { rootMargin: '400px' }
    )
    observer.observe(sentinel.current)
    return () => observer.disconnect()
  }, [hasNextPage, isFetching, error, loadMore])

  return (
    <div className="min-w-0" aria-busy={isFetching}>
      <HotList
        returnTo={section ?? '/'}
        source={source}
        items={items.map((item, index) => ({
          ...item,
          platform: source ? undefined : item.platform,
          position: source === 'github' ? item.position : index + 1,
          publishedAt: item.publishedAt ? new Date(item.publishedAt) : null
        }))}
      />
      <div ref={sentinel} className="flex min-h-20 flex-col items-center justify-center gap-3 py-5">
        <p role={error ? 'alert' : 'status'} className="font-mono text-xs text-muted-foreground">
          {isFetching
            ? tCommon('loadingShort')
            : error
              ? tCommon('loadFailedRetry')
              : hasNextPage
                ? ''
                : items.length
                  ? t('reachedEnd')
                  : unreadOnly
                    ? t('noUnread')
                    : tCommon('noContent')}
        </p>
        {(hasNextPage || error) && (
          <ActionButton variant="outline" isDisabled={isFetching} onPress={() => void loadMore()}>
            {error ? tCommon('retry') : tCommon('loadMore')}
          </ActionButton>
        )}
        {archiveHref && (
          <Link
            href={archiveHref}
            prefetch={false}
            rel="nofollow"
            className="inline-flex min-h-10 items-center text-xs font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-ring"
          >
            {t('browseEarlier')}
          </Link>
        )}
      </div>
    </div>
  )
}
