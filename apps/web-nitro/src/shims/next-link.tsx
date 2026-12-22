import type { AnchorHTMLAttributes, ReactNode } from 'react'
import { Link as RouterLink } from 'react-router-dom'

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
  onNavigate: _n,
  ...props
}: LinkProps) {
  const target = formatHref(href)
  if (
    /^(?:https?:|mailto:|tel:|\/\/)/.test(target) ||
    target.startsWith('/feeds/') ||
    target.startsWith('/md/')
  ) {
    return <a href={target} {...props} />
  }
  return <RouterLink to={target} replace={replace} {...props} />
}
