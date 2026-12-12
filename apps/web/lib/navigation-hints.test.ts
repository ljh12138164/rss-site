// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.resetModules()
  document.head.replaceChildren()
})

it('only preloads missing scripts of the clicked route, including article paths', async () => {
  vi.stubEnv('NEXT_PUBLIC_NAV_HINTS', 'hints.json')
  const fetchHints = vi.fn(async () =>
    Response.json({
      '/ai/[source]/[slug]': ['article.js', 'shared.js', '../other.js'],
      '/skills': ['skills.js']
    })
  )
  vi.stubGlobal('fetch', fetchHints)
  const { loadNavigationHints, preloadNavigation } = await import('./navigation-hints')
  document.head.innerHTML = '<script src="/_next/static/chunks/shared.js"></script>'
  loadNavigationHints()
  loadNavigationHints()
  await new Promise((resolve) => setTimeout(resolve, 0))
  expect(fetchHints).toHaveBeenCalledTimes(1)
  expect(document.querySelector('link')).toBeNull()
  for (let i = 0; i < 2; i++)
    preloadNavigation('/ai/openai/example--12345678-1234-1234-1234-123456789abc')
  expect([...document.querySelectorAll('link')].map((link) => link.getAttribute('href'))).toEqual([
    '/_next/static/chunks/article.js'
  ])
})

it('does not block a click or retry when hints are unavailable', async () => {
  vi.stubEnv('NEXT_PUBLIC_NAV_HINTS', 'hints.json')
  const fetchHints = vi.fn().mockRejectedValue(new Error('offline'))
  vi.stubGlobal('fetch', fetchHints)
  const { loadNavigationHints, preloadNavigation } = await import('./navigation-hints')
  loadNavigationHints()
  preloadNavigation('/skills')
  await new Promise((resolve) => setTimeout(resolve, 0))
  loadNavigationHints()
  expect(fetchHints).toHaveBeenCalledTimes(1)
  expect(document.querySelector('link')).toBeNull()
})
