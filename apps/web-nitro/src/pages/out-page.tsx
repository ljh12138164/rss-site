import Link from 'next/link'
import type { ReactNode } from 'react'
import { actionStyles } from '../components/action-styles'
import { TranslatedText } from '../components/site-language'
import { TransitMark } from '../components/transit-mark'
import {
  type OutboundReturnPath,
  resolveOutboundDestination,
  resolveOutboundReturnPath
} from '../lib/outbound-link'

function OutboundFrame({ children }: { children: ReactNode }) {
  return (
    <main className="min-h-dvh bg-background px-5 py-12 sm:px-8 sm:py-20">
      <div className="mx-auto w-full max-w-3xl">
        <Link
          href="/"
          className="inline-flex items-center gap-2.5 text-foreground hover:text-primary"
        >
          <TransitMark className="size-8" />
          <span className="text-xl font-bold tracking-tight">
            <TranslatedText id="common.siteName" />
          </span>
        </Link>
        <section className="mt-6 rounded-sm border border-border bg-card px-6 py-8 shadow-sm sm:px-10 sm:py-9">
          {children}
        </section>
      </div>
    </main>
  )
}

function UnavailableNotice({ returnTo }: { returnTo: OutboundReturnPath }) {
  return (
    <OutboundFrame>
      <h1 className="text-xl font-medium tracking-[-0.02em]">
        <TranslatedText id="outbound.blockedTitle" />
      </h1>
      <p className="mt-5 text-sm leading-6 text-muted-foreground">
        <TranslatedText id="outbound.blockedBody" />
      </p>
      <div className="mt-8 flex justify-end border-t border-border pt-6">
        <Link className={actionStyles('outline')} href={returnTo}>
          <TranslatedText id="outbound.backToStories" />
        </Link>
      </div>
    </OutboundFrame>
  )
}

export function OutPage({ rawUrl, from }: { rawUrl?: string; from?: string }) {
  const destination = resolveOutboundDestination(rawUrl ?? '')
  const returnTo = resolveOutboundReturnPath(from ?? '')

  if (!destination) {
    return <UnavailableNotice returnTo={returnTo} />
  }

  return (
    <OutboundFrame>
      <h1 className="headline-display text-xl sm:text-2xl" id="outbound-title">
        <TranslatedText id="outbound.leavingTitle" />
      </h1>
      <p className="mt-5 break-all text-sm leading-6 text-muted-foreground sm:text-base">
        {destination}
      </p>
      <div className="mt-8 flex justify-end border-t border-border pt-6">
        <a
          className={actionStyles('primary')}
          href={destination}
          rel="noreferrer noopener external"
        >
          <TranslatedText id="common.continue" />
        </a>
      </div>
    </OutboundFrame>
  )
}
