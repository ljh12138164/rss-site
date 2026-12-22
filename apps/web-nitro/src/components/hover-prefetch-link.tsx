'use client'

import Link from 'next/link'
import { type ComponentProps, useEffect, useState } from 'react'
import { preloadNavigation } from '../lib/navigation-hints'

type HoverPrefetchLinkProps = Omit<ComponentProps<typeof Link>, 'href' | 'prefetch'> & {
  href: string
  fullPrefetch?: boolean
}

export function HoverPrefetchLink({
  href,
  fullPrefetch = false,
  ...props
}: HoverPrefetchLinkProps) {
  const [target, setTarget] = useState<string | null>(null)
  const isCurrentPage = props['aria-current'] === 'page' || props['aria-current'] === 'date'
  const [intent, setIntent] = useState<string | null>(null)

  // A quick click should issue only the navigation request, not a concurrent prefetch.
  useEffect(() => {
    if (isCurrentPage || intent !== href) return
    const timer = setTimeout(() => setTarget(href), 200)
    return () => clearTimeout(timer)
  }, [href, intent, isCurrentPage])

  function cancel() {
    setIntent(null)
    setTarget(null)
  }

  const prefetch = !isCurrentPage && target === href ? (fullPrefetch ? true : null) : false

  return (
    <Link
      {...props}
      href={href}
      prefetch={prefetch}
      onNavigate={(event) => {
        props.onNavigate?.(event)
        if (href !== window.location.pathname) preloadNavigation(href)
      }}
      onClick={(event) => {
        cancel()
        props.onClick?.(event)
      }}
      onMouseMove={(event) => {
        // Closing a drawer can place a link under a stationary cursor.
        if (event.movementX || event.movementY) setIntent(href)
        props.onMouseMove?.(event)
      }}
      onMouseLeave={(event) => {
        cancel()
        props.onMouseLeave?.(event)
      }}
      onFocus={(event) => {
        setIntent(href)
        props.onFocus?.(event)
      }}
      onBlur={(event) => {
        cancel()
        props.onBlur?.(event)
      }}
      onTouchStart={(event) => {
        if (fullPrefetch) setIntent(href)
        props.onTouchStart?.(event)
      }}
      onTouchCancel={(event) => {
        cancel()
        props.onTouchCancel?.(event)
      }}
    />
  )
}
