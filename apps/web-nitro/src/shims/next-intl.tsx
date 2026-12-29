import { createContext, type ReactNode, useContext, useMemo } from 'react'
import { useTranslation } from 'react-i18next'

export type DateTimeFormatOptions = Intl.DateTimeFormatOptions

type Messages = Record<string, unknown>

const MessagesContext = createContext<{ provided: boolean; locale: string; messages: Messages }>({
  provided: false,
  locale: 'zh-CN',
  messages: {}
})

export function NextIntlClientProvider({
  locale = 'zh-CN',
  messages = {},
  children
}: {
  locale?: string
  messages?: Messages
  children: ReactNode
  timeZone?: string
}) {
  const value = useMemo(() => ({ provided: true, locale, messages }), [locale, messages])
  return <MessagesContext.Provider value={value}>{children}</MessagesContext.Provider>
}

export function useLocale(): string {
  const { i18n } = useTranslation()
  const ctx = useContext(MessagesContext)
  if (ctx.provided) return ctx.locale || 'zh-CN'
  return i18n?.language || ctx.locale || 'zh-CN'
}

function getPath(obj: unknown, key: string): string | undefined {
  let cur: unknown = obj
  for (const part of key.split('.')) {
    if (!cur || typeof cur !== 'object') return undefined
    cur = (cur as Record<string, unknown>)[part]
  }
  return typeof cur === 'string' ? cur : undefined
}

function interpolate(tpl: string, values?: Record<string, unknown>): string {
  if (!values) return tpl
  return tpl.replace(/\{([a-zA-Z0-9_]+)\}/g, (m, k) => {
    const val = values[k]
    return val !== undefined && typeof val !== 'function' ? String(val) : m
  })
}

export function useTranslations(namespace?: string) {
  const { i18n } = useTranslation()
  const ctx = useContext(MessagesContext)
  const bundle = ctx.provided
    ? ctx.messages
    : ((i18n?.getResourceBundle(i18n.language, 'translation') as Messages | undefined) ??
      ctx.messages)

  return useMemo(() => {
    const fn = (key: string, values?: Record<string, unknown>): string => {
      const full = namespace ? `${namespace}.${key}` : key
      const found = getPath(bundle, full) ?? key
      return interpolate(found, values)
    }
    fn.rich = (
      key: string,
      values?: Record<string, ((chunks: ReactNode) => ReactNode) | string | number>
    ): ReactNode => {
      const full = namespace ? `${namespace}.${key}` : key
      const raw = getPath(bundle, full) ?? key
      if (!values) return raw
      const parts: ReactNode[] = []
      const re = /<([a-zA-Z0-9_]+)>([\s\S]*?)<\/\1>|\{([a-zA-Z0-9_]+)\}/g
      let last = 0
      let idx = 0
      for (const m of raw.matchAll(re)) {
        const start = m.index ?? 0
        if (start > last) parts.push(raw.slice(last, start))
        if (m[1]) {
          const renderer = values[m[1]]
          const inner = interpolate(m[2], values)
          parts.push(
            typeof renderer === 'function' ? <span key={idx++}>{renderer(inner)}</span> : inner
          )
        } else if (m[3]) {
          const v = values[m[3]]
          parts.push(v !== undefined && typeof v !== 'function' ? String(v) : m[0])
        }
        last = start + m[0].length
      }
      if (last < raw.length) parts.push(raw.slice(last))
      return parts.length === 1 ? parts[0] : parts
    }
    fn.has = (key: string): boolean =>
      getPath(bundle, namespace ? `${namespace}.${key}` : key) !== undefined
    fn.raw = (key: string): unknown => {
      const full = namespace ? `${namespace}.${key}` : key
      let cur: unknown = bundle
      for (const p of full.split('.')) {
        if (!cur || typeof cur !== 'object') return undefined
        cur = (cur as Record<string, unknown>)[p]
      }
      return cur
    }
    return fn
  }, [bundle, namespace])
}

export function useFormatter() {
  const locale = useLocale()
  return useMemo(
    () => ({
      dateTime: (value: Date | number | string, opts?: Intl.DateTimeFormatOptions) =>
        new Intl.DateTimeFormat(locale, opts).format(new Date(value)),
      number: (value: number, opts?: Intl.NumberFormatOptions) =>
        new Intl.NumberFormat(locale, opts).format(value),
      relativeTime: (value: Date | number | string) => {
        const diffSec = Math.round((new Date(value).getTime() - Date.now()) / 1000)
        const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' })
        if (Math.abs(diffSec) < 60) return rtf.format(diffSec, 'second')
        if (Math.abs(diffSec) < 3600) return rtf.format(Math.round(diffSec / 60), 'minute')
        if (Math.abs(diffSec) < 86400) return rtf.format(Math.round(diffSec / 3600), 'hour')
        return rtf.format(Math.round(diffSec / 86400), 'day')
      }
    }),
    [locale]
  )
}
