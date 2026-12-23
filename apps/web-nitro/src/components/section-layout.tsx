'use client'

import { usePathname } from 'next/navigation'
import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'
import { aiSourceTitleKey } from '../lib/ai-source-title-key'
import type { OutboundReturnPath } from '../lib/outbound-link'
import { rssSourcesPath } from '../lib/rss-selection'
import type { SignalSectionId, SignalSource } from '../lib/technology-sources'
import { getTransitLine } from '../lib/transit-lines'
import { EditorialMotion } from './editorial-motion'
import { HoverPrefetchLink } from './hover-prefetch-link'
import { RssSubscription } from './rss-subscription'
import { SiteShell } from './site-shell'
import { SourceNavigation } from './source-navigation'

export function SectionLayout({
  children,
  basePath,
  sectionId,
  sources
}: {
  children: ReactNode
  basePath: OutboundReturnPath
  sectionId: SignalSectionId
  sources: readonly SignalSource[]
}) {
  const tNav = useTranslations('nav')
  const tCommon = useTranslations('common')
  const tSections = useTranslations('sections')
  const tSources = useTranslations('sources')
  const tSourcePage = useTranslations('sourcePage')
  const pathname = usePathname()
  const segments = pathname.slice(basePath.length).split('/').filter(Boolean)
  const source = sources.find((s) => s.id === segments[0])

  const aiTitleKey = basePath === '/ai' && source ? aiSourceTitleKey(source.id) : undefined
  const sourceRssPath = basePath === '/ai' && source?.isArticle ? rssSourcesPath([source.id]) : null
  const sourceDescription = source ? tSources(source.id) : undefined
  const sourceText =
    source && sourceDescription
      ? basePath === '/ai'
        ? {
            title: aiTitleKey ? tSourcePage(aiTitleKey) : `${source.name} ${sourceDescription}`,
            description: tSourcePage('aiDescriptionTemplate', {
              name: source.name,
              description: sourceDescription
            })
          }
        : { title: source.name, description: sourceDescription }
      : undefined
  const line = getTransitLine(basePath)

  // Article details own their reading layout, outside the platform list shell.
  if (segments.length > 1 || (segments.length === 1 && !source)) return children

  return (
    <SiteShell>
      <EditorialMotion mode="section">
        {source && (
          <nav aria-label={tCommon('breadcrumb')} className="mb-4" data-motion="hero-stagger">
            <ol className="flex flex-wrap items-center gap-2 font-mono text-xs text-muted-foreground">
              <li>
                <HoverPrefetchLink
                  className="inline-flex min-h-8 items-center rounded-md px-2 transition-colors hover:bg-accent hover:text-primary"
                  href="/"
                >
                  {tCommon('allStories')}
                </HoverPrefetchLink>
              </li>
              <li aria-hidden="true">/</li>
              <li>
                <HoverPrefetchLink
                  className="inline-flex min-h-8 items-center rounded-md px-2 transition-colors hover:bg-accent hover:text-primary"
                  href={basePath}
                >
                  {tSections(`${sectionId}.shortTitle`)}
                </HoverPrefetchLink>
              </li>
              <li aria-hidden="true">/</li>
              <li aria-current="page" className="px-2 font-medium text-foreground">
                {source.shortName}
              </li>
            </ol>
          </nav>
        )}

        <header
          data-motion="hero-stagger"
          className="mb-5 flex flex-wrap items-center justify-between gap-4"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              {line && (
                <span
                  aria-hidden="true"
                  className="size-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: line.cssVar }}
                />
              )}
              <h1 className="headline-display text-2xl text-foreground sm:text-[1.75rem]">
                {sourceText?.title ?? tSections(`${sectionId}.pageTitle`)}
              </h1>
            </div>
            {!source && (
              <p className="mt-2.5 max-w-2xl text-xs leading-6 text-muted-foreground sm:text-sm">
                {tSections(`${sectionId}.description`)}{' '}
                <HoverPrefetchLink
                  className="text-primary underline underline-offset-2"
                  href={basePath === '/ai' ? '/ai/events' : '/daily'}
                >
                  {tNav(basePath === '/ai' ? 'aiTimeline' : 'dailyBriefing')}
                </HoverPrefetchLink>
              </p>
            )}
            {source && sourceText?.description && (
              <p className="mt-2.5 max-w-2xl text-xs leading-6 text-muted-foreground sm:text-sm">
                {sourceText.description}
                {basePath === '/ai' && source.id === 'chatgpt' && (
                  <>
                    {' '}
                    <a
                      className="inline-block text-primary underline-offset-2 hover:underline"
                      href="https://help.openai.com/en/articles/6825453-chatgpt-release-notes"
                    >
                      {tSourcePage('chatgptReleaseNotes')}
                    </a>
                  </>
                )}
                {sourceRssPath && (
                  <>
                    {' '}
                    <a
                      className="inline-block text-primary underline-offset-2 hover:underline"
                      href={sourceRssPath}
                      type="application/rss+xml"
                    >
                      {tSourcePage('sourceRss', { name: source.name })}
                    </a>
                  </>
                )}
              </p>
            )}
          </div>
          <RssSubscription key={basePath} basePath={basePath} sectionId={sectionId} />
        </header>

        <div data-motion="hero-stagger">
          <SourceNavigation
            active={source?.id}
            ariaLabel={tCommon('filterBySource')}
            basePath={basePath}
            lineColor={line?.cssVar}
            sources={sources}
          />
        </div>

        <div className="mt-6 min-w-0">{children}</div>
      </EditorialMotion>
    </SiteShell>
  )
}
