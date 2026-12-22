'use client'

import { ChevronDown } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { Button, Disclosure, DisclosurePanel } from 'react-aria-components'
import { getReadingPosition, saveReadingPosition } from '../lib/reading-progress'
import { cn } from '../lib/utils'
import { ActionButton } from './action-button'

interface Heading {
  id: string
  title: string
  level: number
}

export function ArticleReadingTools({
  articleId,
  contentKey,
  minutes,
  children
}: {
  articleId: string
  contentKey: string
  minutes: number | null
  children: ReactNode
}) {
  const t = useTranslations('article')
  const body = useRef<HTMLDivElement>(null)
  const [headings, setHeadings] = useState<Heading[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [resume, setResume] = useState<number | null>(null)
  const [saveError, setSaveError] = useState(false)

  // biome-ignore lint/correctness/useExhaustiveDependencies: contentKey changes when the rendered reading mode changes.
  useEffect(() => {
    const element = body.current
    if (!element) return
    const collected = Array.from(element.querySelectorAll<HTMLHeadingElement>('h2,h3,h4,h5,h6'))
      .filter((heading) => {
        const pair = heading.closest('.bilingual-pair')
        return !pair || heading.closest('.article-content') === pair.firstElementChild
      })
      .map((heading, index) => {
        heading.id = `reader-${articleId}-heading-${index + 1}`
        heading.style.scrollMarginTop = '10rem'
        return {
          element: heading,
          item: {
            id: heading.id,
            title: heading.textContent?.trim() ?? '',
            level: Number(heading.tagName.slice(1))
          }
        }
      })
      .filter((entry) => entry.item.title)

    setHeadings(collected.map((entry) => entry.item))
    const updateActiveHeading = () => {
      if (!collected.length) {
        setActiveId(null)
        return
      }
      let currentId = collected[0].item.id
      for (const entry of collected) {
        if (entry.element.getBoundingClientRect().top <= 160) {
          currentId = entry.item.id
        } else {
          break
        }
      }
      setActiveId((prev) => (prev === currentId ? prev : currentId))
    }
    updateActiveHeading()

    setResume(getReadingPosition(articleId))
    let latest: number | null = null
    let timer: ReturnType<typeof setTimeout> | undefined
    const persist = () => {
      if (latest !== null && !saveReadingPosition(articleId, latest)) setSaveError(true)
    }
    const onScroll = () => {
      updateActiveHeading()
      const top = element.getBoundingClientRect().top + window.scrollY
      const distance = element.offsetHeight - window.innerHeight
      if (distance <= 0 || window.scrollY < top) return
      latest = Math.max(0, Math.min(1, (window.scrollY - top) / distance))
      if (timer === undefined)
        timer = setTimeout(() => {
          timer = undefined
          persist()
        }, 1000)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('pagehide', persist)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('pagehide', persist)
      if (latest !== null) saveReadingPosition(articleId, latest)
    }
  }, [articleId, contentKey])

  function continueReading() {
    const element = body.current
    if (!element || resume === null) return
    const top = element.getBoundingClientRect().top + window.scrollY
    window.scrollTo({
      top: top + Math.max(0, element.offsetHeight - window.innerHeight) * resume,
      behavior: 'instant'
    })
    setResume(null)
  }

  const hasToc = headings.length > 1
  const minLevel = headings.length ? Math.min(...headings.map((h) => h.level)) : 2

  return (
    <div
      data-article-toc={hasToc ? '' : undefined}
      className={cn(
        hasToc
          ? 'xl:grid xl:grid-cols-[minmax(0,46rem)_14rem] xl:items-start xl:gap-8'
          : 'max-w-[46rem]'
      )}
    >
      <div className="min-w-0">
        {(minutes !== null || resume !== null) && (
          <div className="mt-4 flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
            {minutes !== null && (
              <p className="tabular-nums">{t('estimatedRead', { count: minutes })}</p>
            )}
            {resume !== null && (
              <ActionButton variant="outline" onPress={continueReading}>
                {t('resumeReading', { percent: Math.round(resume * 100) })}
              </ActionButton>
            )}
          </div>
        )}
        {saveError && (
          <p role="alert" className="mt-3 text-sm text-destructive">
            {t('savePositionError')}
          </p>
        )}
        {hasToc && (
          <Disclosure className="group/toc mt-4 rounded-sm border border-border bg-card/70 xl:hidden">
            <Button
              slot="trigger"
              className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 px-4 py-2.5 text-left text-sm font-medium text-foreground outline-none transition-colors hover:bg-row-highlight focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring"
            >
              <span className="tabular-nums">{t('tocTrigger', { count: headings.length })}</span>
              <ChevronDown
                aria-hidden="true"
                className="size-4 shrink-0 text-muted-foreground transition-transform duration-150 group-data-[expanded]/toc:rotate-180"
              />
            </Button>
            <DisclosurePanel className="border-t border-border/70 px-4 py-2">
              <nav aria-label={t('tocLabel')}>
                <ol className="space-y-0.5">
                  {headings.map((heading) => (
                    <li key={heading.id} className={cn(heading.level - minLevel >= 1 && 'pl-4')}>
                      <a
                        href={`#${heading.id}`}
                        title={heading.title}
                        className="block min-h-10 truncate py-2 text-sm text-muted-foreground hover:text-primary focus-visible:outline-2 focus-visible:outline-ring"
                      >
                        {heading.title}
                      </a>
                    </li>
                  ))}
                </ol>
              </nav>
            </DisclosurePanel>
          </Disclosure>
        )}
        <div ref={body}>{children}</div>
      </div>
      {hasToc && (
        <aside className="hidden xl:sticky xl:top-20 xl:block xl:max-h-[calc(100dvh-6rem)] xl:overflow-y-auto xl:pt-8 slim-scrollbar">
          <div className="border-l border-border pl-4">
            <p className="mb-2.5 font-mono text-xs font-semibold text-foreground tabular-nums">
              {t('tocTrigger', { count: headings.length })}
            </p>
            <nav aria-label={t('tocLabel')}>
              <ol className="space-y-1">
                {headings.map((heading) => {
                  const depth = heading.level - minLevel
                  const isActive = activeId === heading.id
                  return (
                    <li
                      key={heading.id}
                      className={cn(depth >= 2 ? 'pl-6' : depth >= 1 ? 'pl-3' : undefined)}
                    >
                      <a
                        href={`#${heading.id}`}
                        title={heading.title}
                        aria-current={isActive ? 'location' : undefined}
                        className={cn(
                          'block truncate py-1 text-xs leading-5 transition-colors hover:text-primary focus-visible:outline-2 focus-visible:outline-ring',
                          isActive ? 'font-medium text-primary' : 'text-muted-foreground'
                        )}
                      >
                        {heading.title}
                      </a>
                    </li>
                  )
                })}
              </ol>
            </nav>
          </div>
        </aside>
      )}
    </div>
  )
}
