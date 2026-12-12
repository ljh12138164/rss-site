'use client'

import { Search } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { lazy, Suspense, useEffect, useState } from 'react'
import { Dialog, DialogTrigger, Modal, ModalOverlay } from 'react-aria-components'
import { ActionButton } from './action-button'

const SearchPanel = lazy(() => import('./article-search-panel'))

export function ArticleSearch({ variant = 'topbar' }: { variant?: 'topbar' | 'icon' }) {
  const t = useTranslations('search')
  const loading = useTranslations('common')('loadingEllipsis')
  const [isOpen, setIsOpen] = useState(false)

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        if ((variant === 'topbar') !== window.matchMedia('(min-width: 64rem)').matches) return
        e.preventDefault()
        setIsOpen((prev) => !prev)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [variant])

  return (
    <DialogTrigger isOpen={isOpen} onOpenChange={setIsOpen}>
      {variant === 'icon' ? (
        <ActionButton
          variant="ghost"
          size="icon"
          aria-label={t('buttonLabel')}
          className="size-9 rounded-md border border-border bg-card text-muted-foreground hover:border-strong hover:text-foreground"
        >
          <Search aria-hidden="true" className="size-4" />
        </ActionButton>
      ) : (
        <ActionButton
          variant="ghost"
          aria-label={t('title')}
          className="h-9 w-full max-w-sm min-h-9 justify-between rounded-md border border-border bg-card px-3 text-sm text-muted-foreground hover:border-strong hover:bg-card hover:text-foreground"
        >
          <span className="flex min-w-0 items-center gap-2 truncate">
            <Search aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
            <span className="truncate">{t('triggerPlaceholder')}</span>
          </span>
          <kbd className="hidden sm:inline-flex shrink-0 items-center rounded-sm border border-border bg-muted px-1.5 py-0.5 font-mono text-[11px] font-medium text-muted-foreground">
            ⌘K
          </kbd>
        </ActionButton>
      )}
      <ModalOverlay
        isDismissable
        className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 px-3 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur-xs sm:pt-20"
      >
        <Modal className="w-full max-w-2xl overflow-hidden rounded-lg border border-strong bg-popover text-popover-foreground shadow-2xl">
          <Dialog
            aria-label={t('title')}
            className="flex max-h-[calc(var(--visual-viewport-height,100dvh)-7rem)] flex-col outline-none [&_button:focus-visible]:outline-2 [&_button:focus-visible]:outline-ring"
          >
            <Suspense
              fallback={
                <p role="status" className="p-5">
                  {loading}
                </p>
              }
            >
              <SearchPanel />
            </Suspense>
          </Dialog>
        </Modal>
      </ModalOverlay>
    </DialogTrigger>
  )
}
