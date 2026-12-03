'use client'

import { useQuery } from '@tanstack/react-query'
import { ArrowRight } from 'lucide-react'
import Link from 'next/link'

export function ArticleNewsEvent({ articleId }: { articleId: string }) {
  const { data } = useQuery({
    queryKey: ['news-event-membership', articleId],
    queryFn: async ({ signal }): Promise<{ id: string; title: string }[]> => {
      const res = await fetch(`/api/news/events/article/${articleId}`, { signal })
      if (!res.ok) throw new Error('News events unavailable')
      return (await res.json()).items
    },
    staleTime: 60000,
    retry: false
  })

  if (!data?.length) return null

  return (
    <aside
      aria-label="所属事件时间线"
      className="my-5 rounded-xl border border-border bg-card p-3.5 sm:p-4"
    >
      <ul className="mt-2 space-y-1.5">
        {data.map((event) => (
          <li key={event.id}>
            <Link
              className="group flex min-h-11 items-center justify-between gap-3 rounded-lg border border-border bg-background px-3 py-2 text-sm transition-colors hover:border-primary/40"
              href={`/news/events/${event.id}`}
            >
              <span className="min-w-0 break-words font-medium text-primary group-hover:underline">
                事件时间线 · {event.title}
              </span>
              <ArrowRight
                className="h-4 w-4 shrink-0 text-primary transition-transform group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </Link>
          </li>
        ))}
      </ul>
    </aside>
  )
}
