'use client'

import Link from 'next/link'
import { type ComponentProps, useState } from 'react'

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
  // Dynamic channels need the complete route. Other links keep Next's automatic strategy.
  const prefetch = !isCurrentPage && target === href ? (fullPrefetch ? true : null) : false

  return (
    <Link
      {...props}
      href={href}
      prefetch={prefetch}
      onClick={(event) => {
        // Stop pending prefetch work when navigation takes over.
        setTarget(null)
        props.onClick?.(event)
      }}
      onMouseEnter={(event) => {
        setTarget(href)
        props.onMouseEnter?.(event)
      }}
      onMouseLeave={(event) => {
        setTarget(null)
        props.onMouseLeave?.(event)
      }}
      onFocus={(event) => {
        setTarget(href)
        props.onFocus?.(event)
      }}
      onBlur={(event) => {
        setTarget(null)
        props.onBlur?.(event)
      }}
      onTouchStart={(event) => {
        if (fullPrefetch) setTarget(href)
        props.onTouchStart?.(event)
      }}
      onTouchCancel={(event) => {
        setTarget(null)
        props.onTouchCancel?.(event)
      }}
    />
  )
}
