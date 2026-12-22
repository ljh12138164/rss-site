import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState
} from 'react'

type ThemeValue = 'light' | 'dark' | 'system'

interface ThemeContextValue {
  theme: ThemeValue
  resolvedTheme: 'light' | 'dark'
  setTheme: (theme: string) => void
  themes: string[]
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: 'dark',
  resolvedTheme: 'dark',
  setTheme: () => {},
  themes: ['light', 'dark', 'system']
})

function resolveSystem(): 'light' | 'dark' {
  if (typeof window === 'undefined') return 'dark'
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function ThemeProvider({
  children,
  defaultTheme = 'dark',
  storageKey = 'theme'
}: {
  children: ReactNode
  attribute?: string
  defaultTheme?: string
  enableSystem?: boolean
  disableTransitionOnChange?: boolean
  storageKey?: string
}) {
  const [theme, setThemeState] = useState<ThemeValue>(() => {
    if (typeof window === 'undefined') return (defaultTheme as ThemeValue) || 'dark'
    try {
      const saved = localStorage.getItem(storageKey)
      if (saved === 'light' || saved === 'dark' || saved === 'system') return saved
    } catch {}
    return (defaultTheme as ThemeValue) || 'dark'
  })

  const [system, setSystem] = useState<'light' | 'dark'>(() => resolveSystem())

  useEffect(() => {
    const mql = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => setSystem(mql.matches ? 'dark' : 'light')
    mql.addEventListener('change', onChange)
    return () => mql.removeEventListener('change', onChange)
  }, [])

  const resolvedTheme = theme === 'system' ? system : theme

  useEffect(() => {
    const root = document.documentElement
    root.classList.toggle('dark', resolvedTheme === 'dark')
    root.style.colorScheme = resolvedTheme
  }, [resolvedTheme])

  const setTheme = useCallback(
    (next: string) => {
      const normalized: ThemeValue =
        next === 'light' || next === 'dark' || next === 'system' ? next : 'dark'
      setThemeState(normalized)
      try {
        localStorage.setItem(storageKey, normalized)
      } catch {}
    },
    [storageKey]
  )

  const value = useMemo(
    () => ({ theme, resolvedTheme, setTheme, themes: ['light', 'dark', 'system'] }),
    [theme, resolvedTheme, setTheme]
  )

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme() {
  return useContext(ThemeContext)
}
