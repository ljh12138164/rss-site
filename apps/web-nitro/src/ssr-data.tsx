import { createContext, type ReactNode, useContext } from 'react'

export interface InitialPageData {
  route: string
  locale: 'zh-CN' | 'en'
  pathname: string
  status?: number
  payload?: any
}

const InitialDataContext = createContext<InitialPageData | null>(null)

export function InitialDataProvider({
  value,
  children
}: {
  value: InitialPageData | null
  children: ReactNode
}) {
  return <InitialDataContext.Provider value={value}>{children}</InitialDataContext.Provider>
}

export function useInitialData(): InitialPageData | null {
  return useContext(InitialDataContext)
}

export function readClientInitialData(): InitialPageData | null {
  if (typeof document === 'undefined') return null
  const el = document.getElementById('__INITIAL_DATA__')
  if (!el?.textContent) return null
  try {
    return JSON.parse(el.textContent) as InitialPageData
  } catch {
    return null
  }
}
