'use client'

import {
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  BookmarkCheck,
  Clock,
  History,
  Trash2
} from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { Tab, TabList, TabPanel, Tabs } from 'react-aria-components'
import { ActionButton } from '../../components/action-button'
import { HoverPrefetchLink } from '../../components/hover-prefetch-link'
import { FormattedDate } from '../../components/site-language'
import { SiteShell } from '../../components/site-shell'
import {
  type ReadingHistoryItem,
  type SavedArticleItem,
  useReadingList
} from '../../lib/reading-list'
import { cn } from '../../lib/utils'

const dateOptions = {
  month: 'numeric',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'Asia/Shanghai'
} satisfies Intl.DateTimeFormatOptions

export default function ReadingListPage() {
  const t = useTranslations('readingList')
  const [activeTab, setActiveTab] = useState<'saved' | 'history'>('saved')
  const {
    savedArticles,
    readingHistory,
    isSaved,
    toggleSave,
    removeSavedArticle,
    clearSavedArticles,
    removeReadingHistory,
    clearReadingHistory
  } = useReadingList()

  const [confirmClear, setConfirmClear] = useState(false)

  const handleClearAll = () => {
    if (!confirmClear) {
      setConfirmClear(true)
      return
    }
    if (activeTab === 'saved') {
      clearSavedArticles()
    } else {
      clearReadingHistory()
    }
    setConfirmClear(false)
  }

  return (
    <SiteShell mainClassName="mx-auto w-full max-w-4xl py-8 sm:py-12">
      <Tabs
        selectedKey={activeTab}
        onSelectionChange={(key) => {
          setActiveTab(key === 'history' ? 'history' : 'saved')
          setConfirmClear(false)
        }}
      >
        <header className="mb-6 border-b border-border pb-6">
          <h1 className="headline-display text-3xl sm:text-4xl">{t('title')}</h1>
          <p className="mt-2.5 text-pretty text-sm leading-6 text-muted-foreground">
            {t('subtitle')}
          </p>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
            <TabList
              aria-label={t('tabsAria')}
              className="inline-flex overflow-x-auto overflow-y-hidden rounded-sm border border-border bg-muted p-1 text-xs font-medium"
            >
              <Tab
                id="saved"
                className="flex min-h-8 cursor-pointer items-center gap-2 rounded-sm px-3.5 py-1.5 text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring data-[selected]:bg-card data-[selected]:font-semibold data-[selected]:text-foreground data-[selected]:shadow-xs"
              >
                <Bookmark className="size-3.5" aria-hidden="true" />
                <span>{t('savedTab')}</span>
                <span className="rounded-sm bg-primary/14 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-primary">
                  {savedArticles.length}
                </span>
              </Tab>
              <Tab
                id="history"
                className="flex min-h-8 cursor-pointer items-center gap-2 rounded-sm px-3.5 py-1.5 text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring data-[selected]:bg-card data-[selected]:font-semibold data-[selected]:text-foreground data-[selected]:shadow-xs"
              >
                <History className="size-3.5" aria-hidden="true" />
                <span>{t('historyTab')}</span>
                <span className="rounded-sm bg-secondary px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-muted-foreground">
                  {readingHistory.length}
                </span>
              </Tab>
            </TabList>

            {((activeTab === 'saved' && savedArticles.length > 0) ||
              (activeTab === 'history' && readingHistory.length > 0)) && (
              <ActionButton
                variant="ghost"
                onPress={handleClearAll}
                className={cn(
                  'min-h-8 px-2.5 text-xs',
                  confirmClear
                    ? 'font-semibold text-destructive hover:bg-destructive/10 hover:text-destructive'
                    : 'text-muted-foreground hover:text-destructive'
                )}
              >
                {confirmClear
                  ? t('confirmClear')
                  : activeTab === 'saved'
                    ? t('clearSaved')
                    : t('clearHistory')}
              </ActionButton>
            )}
          </div>
        </header>

        <TabPanel id="saved" className="outline-none">
          {savedArticles.length === 0 ? (
            <EmptyState
              icon={<Bookmark className="size-9 text-muted-foreground/45" />}
              title={t('emptySavedTitle')}
              description={t('emptySavedDesc')}
            />
          ) : (
            <ol className="divide-y divide-border rounded-sm border border-border bg-card">
              {savedArticles.map((item) => (
                <SavedItemRow
                  key={item.id}
                  item={item}
                  onRemove={() => removeSavedArticle(item.id)}
                />
              ))}
            </ol>
          )}
        </TabPanel>

        <TabPanel id="history" className="outline-none">
          {readingHistory.length === 0 ? (
            <EmptyState
              icon={<History className="size-9 text-muted-foreground/45" />}
              title={t('emptyHistoryTitle')}
              description={t('emptyHistoryDesc')}
            />
          ) : (
            <ol className="divide-y divide-border rounded-sm border border-border bg-card">
              {readingHistory.map((item) => (
                <HistoryItemRow
                  key={item.id}
                  item={item}
                  isSaved={isSaved(item.id)}
                  onToggleSave={() =>
                    toggleSave({
                      id: item.id,
                      title: item.title,
                      url: item.url,
                      source: item.source,
                      sourceName: item.sourceName,
                      section: item.section
                    })
                  }
                  onRemove={() => removeReadingHistory(item.id)}
                />
              ))}
            </ol>
          )}
        </TabPanel>
      </Tabs>
    </SiteShell>
  )
}

function EmptyState({
  icon,
  title,
  description
}: {
  icon: React.ReactNode
  title: string
  description: string
}) {
  const tCommon = useTranslations('common')
  return (
    <div className="flex flex-col items-center justify-center rounded-sm border border-border bg-card px-6 py-16 text-center sm:py-20">
      <div className="mb-3">{icon}</div>
      <h2 className="headline-display text-lg font-semibold sm:text-xl">{title}</h2>
      <p className="mt-2 max-w-md text-sm leading-6 text-muted-foreground">{description}</p>
      <HoverPrefetchLink
        href="/"
        className="mt-5 inline-flex min-h-10 items-center gap-1.5 rounded-sm border border-strong bg-secondary px-4 py-2 text-xs font-medium text-foreground transition-colors hover:bg-accent"
      >
        <span>{tCommon('browseAllStories')}</span>
        <ArrowRight className="size-3.5" aria-hidden="true" />
      </HoverPrefetchLink>
    </div>
  )
}

function SavedItemRow({ item, onRemove }: { item: SavedArticleItem; onRemove: () => void }) {
  const tArticle = useTranslations('article')
  const isInternal = item.url.startsWith('/')

  return (
    <li className="flex flex-col gap-2 px-4 py-3.5 transition-colors hover:bg-row-highlight sm:flex-row sm:items-center sm:justify-between sm:px-5">
      <div className="min-w-0 flex-1">
        <div className="mb-1 flex items-center gap-2 font-mono text-[11px] text-muted-foreground">
          {item.sourceName && <span className="font-semibold text-primary">{item.sourceName}</span>}
          <span>·</span>
          <span className="inline-flex items-center gap-1">
            <Clock className="size-3" aria-hidden="true" />
            <time dateTime={new Date(item.savedAt).toISOString()}>
              <FormattedDate date={item.savedAt} options={dateOptions} />
            </time>
          </span>
        </div>
        <HoverPrefetchLink
          href={item.url}
          className="group inline-flex items-start gap-1.5 text-base font-medium text-foreground transition-colors hover:text-primary sm:text-[1.0625rem]"
        >
          <span className="min-w-0 wrap-anywhere">{item.title}</span>
          {isInternal ? (
            <ArrowRight
              aria-hidden="true"
              className="mt-1.5 size-3.5 shrink-0 text-muted-foreground transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-primary"
            />
          ) : (
            <ArrowUpRight
              aria-hidden="true"
              className="mt-1.5 size-3.5 shrink-0 text-muted-foreground transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary"
            />
          )}
        </HoverPrefetchLink>
      </div>

      <div className="flex shrink-0 items-center gap-1 pt-1 sm:pt-0">
        <ActionButton
          variant="ghost"
          size="icon"
          onPress={onRemove}
          className="size-9 text-muted-foreground/75 hover:bg-destructive/10 hover:text-destructive"
          aria-label={tArticle('removeFromReadingList')}
        >
          <Trash2 className="size-4" aria-hidden="true" />
        </ActionButton>
      </div>
    </li>
  )
}

function HistoryItemRow({
  item,
  isSaved,
  onToggleSave,
  onRemove
}: {
  item: ReadingHistoryItem
  isSaved: boolean
  onToggleSave: () => void
  onRemove: () => void
}) {
  const t = useTranslations('readingList')
  const tArticle = useTranslations('article')
  const isInternal = item.url.startsWith('/')

  return (
    <li className="flex flex-col gap-2 px-4 py-3.5 transition-colors hover:bg-row-highlight sm:flex-row sm:items-center sm:justify-between sm:px-5">
      <div className="min-w-0 flex-1">
        <div className="mb-1 flex items-center gap-2 font-mono text-[11px] text-muted-foreground">
          {item.sourceName && <span className="font-semibold text-primary">{item.sourceName}</span>}
          <span>·</span>
          <span className="inline-flex items-center gap-1">
            <Clock className="size-3" aria-hidden="true" />
            <time dateTime={new Date(item.readAt).toISOString()}>
              <FormattedDate date={item.readAt} options={dateOptions} />
            </time>
          </span>
        </div>
        <HoverPrefetchLink
          href={item.url}
          className="group inline-flex items-start gap-1.5 text-base font-medium text-foreground transition-colors hover:text-primary sm:text-[1.0625rem]"
        >
          <span className="min-w-0 wrap-anywhere">{item.title}</span>
          {isInternal ? (
            <ArrowRight
              aria-hidden="true"
              className="mt-1.5 size-3.5 shrink-0 text-muted-foreground transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-primary"
            />
          ) : (
            <ArrowUpRight
              aria-hidden="true"
              className="mt-1.5 size-3.5 shrink-0 text-muted-foreground transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary"
            />
          )}
        </HoverPrefetchLink>
      </div>

      <div className="flex shrink-0 items-center gap-1 pt-1 sm:pt-0">
        <ActionButton
          variant="ghost"
          size="icon"
          onPress={onToggleSave}
          className={cn(
            'size-9',
            isSaved
              ? 'text-primary hover:text-primary/80'
              : 'text-muted-foreground/75 hover:text-foreground'
          )}
          aria-label={isSaved ? tArticle('removeFromReadingList') : tArticle('saveForLater')}
        >
          {isSaved ? (
            <BookmarkCheck className="size-4" aria-hidden="true" />
          ) : (
            <Bookmark className="size-4" aria-hidden="true" />
          )}
        </ActionButton>
        <ActionButton
          variant="ghost"
          size="icon"
          onPress={onRemove}
          className="size-9 text-muted-foreground/75 hover:bg-destructive/10 hover:text-destructive"
          aria-label={t('removeHistoryItem')}
        >
          <Trash2 className="size-4" aria-hidden="true" />
        </ActionButton>
      </div>
    </li>
  )
}
