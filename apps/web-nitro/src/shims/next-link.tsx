import type { AnchorHTMLAttributes, ReactNode } from 'react'

type Href = string | { pathname?: string; query?: Record<string, string | number | undefined> }

function formatHref(href: Href): string {
  if (typeof href === 'string') return href
  const base = href.pathname ?? '/'
  if (!href.query) return base
  const params = new URLSearchParams()
  for (const [k, v] of Object.entries(href.query)) {
    if (v !== undefined) params.set(k, String(v))
  }
  const qs = params.toString()
  return qs ? `${base}?${qs}` : base
}

export interface LinkProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> {
  href: Href
  prefetch?: boolean
  replace?: boolean
  scroll?: boolean
  onNavigate?: (event: { preventDefault: () => void }) => void
  children?: ReactNode
}

export default function Link({
  href,
  prefetch: _p,
  replace,
  scroll: _s,
  onNavigate,
  onClick,
  ...props
}: LinkProps) {
  const target = formatHref(href)
  return (
    <a
      href={target}
      {...props}
      onClick={(event) => {
        onClick?.(event)
        if (event.defaultPrevented) return
        if (
          event.button === 0 &&
          !event.metaKey &&
          !event.ctrlKey &&
          !event.shiftKey &&
          !event.altKey &&
          !props.target
        ) {
          onNavigate?.({ preventDefault: () => event.preventDefault() })
          if (replace && !event.defaultPrevented && typeof window !== 'undefined') {
            event.preventDefault()
            window.location.replace(target)
          }
        }
      }}
    />
  )
}
