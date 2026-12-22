'use client'

import type { SignalSectionId } from '@rss-site/signals'
import { Rss, X } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { lazy, Suspense } from 'react'
import { Dialog, DialogTrigger, Heading, Modal, ModalOverlay } from 'react-aria-components'
import { ActionButton } from './action-button'

const RssSubscriptionPanel = lazy(() => import('./rss-subscription-panel'))

export function RssSubscription({
  basePath = '/ai',
  sectionId = 'ai',
  triggerVariant = 'button',
  defaultMode = 'section',
  className
}: {
  basePath?: string
  sectionId?: SignalSectionId
  triggerVariant?: 'button' | 'topbar'
  defaultMode?: 'section' | 'custom'
  className?: string
}) {
  const t = useTranslations('rss')
  const tCommon = useTranslations('common')
  const tSections = useTranslations('sections')
  return (
    <DialogTrigger>
      {triggerVariant === 'topbar' ? (
        <ActionButton
          variant="ghost"
          aria-label={t('title')}
          className={
            className ??
            'h-9 w-9 min-h-9 gap-1.5 rounded-sm border border-border bg-card px-0 text-xs text-foreground hover:border-primary/60 hover:text-primary sm:w-auto sm:px-2.5'
          }
        >
          <Rss size={14} aria-hidden="true" />
          <span className="hidden sm:inline">RSS</span>
        </ActionButton>
      ) : (
        <ActionButton
          variant="outline"
          className={className ?? 'h-9 px-3 text-xs'}
          aria-label={t('subscribeSection', { section: tSections(`${sectionId}.shortTitle`) })}
        >
          <Rss size={14} aria-hidden="true" />
          RSS
        </ActionButton>
      )}
      <ModalOverlay
        isDismissable
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
      >
        <Modal className="w-full max-w-lg overflow-hidden rounded-sm border border-strong bg-popover text-popover-foreground shadow-2xl">
          <Dialog className="max-h-[calc(var(--visual-viewport-height,100dvh)-2rem)] overflow-y-auto slim-scrollbar p-5 outline-none sm:p-6">
            {({ close }) => (
              <>
                <div className="flex items-center justify-between gap-3 border-b border-border pb-3">
                  <Heading slot="title" className="min-w-0 text-lg font-semibold">
                    {t('title')}
                  </Heading>
                  <ActionButton
                    variant="ghost"
                    size="icon"
                    aria-label={tCommon('closeDialog')}
                    onPress={close}
                  >
                    <X size={18} aria-hidden="true" />
                  </ActionButton>
                </div>

                <Suspense
                  fallback={
                    <p role="status" className="mt-4">
                      {tCommon('loadingEllipsis')}
                    </p>
                  }
                >
                  <RssSubscriptionPanel basePath={basePath} defaultMode={defaultMode} />
                </Suspense>
              </>
            )}
          </Dialog>
        </Modal>
      </ModalOverlay>
    </DialogTrigger>
  )
}
