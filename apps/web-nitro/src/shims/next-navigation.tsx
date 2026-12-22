import { useMemo } from 'react'
import { useLocation, useNavigate, useSearchParams as useRRSearchParams } from 'react-router-dom'

export function usePathname(): string {
  return useLocation().pathname
}

export function useSearchParams(): URLSearchParams {
  const [params] = useRRSearchParams()
  return useMemo(() => new URLSearchParams(params), [params])
}

export function useRouter() {
  const navigate = useNavigate()
  return useMemo(
    () => ({
      push: (href: string) => navigate(href),
      replace: (href: string) => navigate(href, { replace: true }),
      back: () => navigate(-1),
      forward: () => navigate(1),
      refresh: () => window.location.reload(),
      prefetch: () => {}
    }),
    [navigate]
  )
}

export function redirect(url: string): never {
  if (typeof window !== 'undefined') window.location.replace(url)
  throw new Error(`REDIRECT:${url}`)
}

export function notFound(): never {
  throw new Error('NOT_FOUND')
}
