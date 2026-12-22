import { type ComponentType, lazy, type ReactNode, Suspense } from 'react'

export default function dynamic<P extends object>(
  loader: () => Promise<{ default: ComponentType<P> } | ComponentType<P>>,
  options?: { ssr?: boolean; loading?: () => ReactNode }
) {
  const Lazy = lazy(async () => {
    const mod = await loader()
    return 'default' in mod ? mod : { default: mod }
  })
  return function DynamicWrapper(props: P) {
    const fallback = options?.loading ? options.loading() : null
    if (options?.ssr === false && typeof window === 'undefined') return fallback
    return (
      <Suspense fallback={fallback}>
        <Lazy {...props} />
      </Suspense>
    )
  }
}
