// @vitest-environment jsdom
import { act, type ComponentProps } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { aiSources } from '../lib/technology-sources'
import { HoverPrefetchLink } from './hover-prefetch-link'
import { SiteLanguageProvider } from './site-language'
import { SourceNavigation } from './source-navigation'

vi.mock('next/link', () => ({
  default: ({
    prefetch,
    href,
    children,
    onNavigate: _onNavigate,
    ...rest
  }: ComponentProps<'a'> & { onNavigate?: unknown; prefetch?: boolean | 'auto' | null }) => {
    return (
      <a href={href} data-prefetch={String(prefetch)} {...rest}>
        {children}
      </a>
    )
  }
}))

let root: Root
let container: HTMLDivElement

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function startIntent(anchor: HTMLAnchorElement | null | undefined, type: string) {
  if (type === 'focusin') anchor?.focus()
  else if (type === 'mousemove')
    anchor?.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, movementX: 4 }))
  else anchor?.dispatchEvent(new Event(type, { bubbles: true }))
}

async function waitForIntent() {
  await act(async () => {
    vi.advanceTimersByTime(200)
  })
}

it.each(['mouseout', 'click', 'touchcancel', 'focusout'])(
  'skips speculative work when %s happens before the delay',
  async (end) => {
    await act(async () => {
      root.render(
        <HoverPrefetchLink href="/skills" fullPrefetch>
          Skills
        </HoverPrefetchLink>
      )
    })
    const anchor = container.querySelector('a')
    const start =
      end === 'touchcancel' ? 'touchstart' : end === 'focusout' ? 'focusin' : 'mousemove'
    await act(async () => {
      startIntent(anchor, start)
    })
    await act(async () => {
      vi.advanceTimersByTime(150)
    })
    expect(anchor?.dataset.prefetch).toBe('false')
    await act(async () => {
      anchor?.dispatchEvent(new Event(end, { bubbles: true }))
    })
    await waitForIntent()
    expect(anchor?.dataset.prefetch).toBe('false')
  }
)

it('disables automatic viewport prefetch and prefetches only on hover', async () => {
  const onMouseEnter = vi.fn()
  await act(async () => {
    root.render(
      <HoverPrefetchLink href="/ai" onMouseEnter={onMouseEnter}>
        AI
      </HoverPrefetchLink>
    )
  })

  const anchor = container.querySelector('a')
  expect(anchor?.getAttribute('data-prefetch')).toBe('false')

  await act(async () => {
    anchor?.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))
  })
  await waitForIntent()
  expect(anchor?.dataset.prefetch).toBe('false')
  await act(async () => {
    startIntent(anchor, 'mousemove')
  })
  await waitForIntent()
  expect(anchor?.dataset.prefetch).toBe('null')
  expect(onMouseEnter).toHaveBeenCalledTimes(1)
  await act(async () => {
    anchor?.dispatchEvent(new MouseEvent('mouseout', { bubbles: true }))
  })
  expect(anchor?.dataset.prefetch).toBe('false')
})

it.each([
  ['mousemove', 'mouseout'],
  ['mousemove', 'click'],
  ['focusin', 'focusout'],
  ['touchstart', 'touchcancel']
])('enables full channel prefetch on %s until %s', async (start, end) => {
  await act(async () => {
    root.render(
      <HoverPrefetchLink href="/ai" fullPrefetch>
        AI
      </HoverPrefetchLink>
    )
  })
  const anchor = container.querySelector('a')
  expect(anchor?.dataset.prefetch).toBe('false')
  await act(async () => {
    startIntent(anchor, start)
  })
  await waitForIntent()
  expect(anchor?.dataset.prefetch).toBe('true')
  anchor?.addEventListener('click', (event) => event.preventDefault())
  await act(async () => {
    anchor?.dispatchEvent(new Event(end, { bubbles: true, cancelable: true }))
  })
  expect(anchor?.dataset.prefetch).toBe('false')
})

it('does not transfer focus intent to another destination', async () => {
  const onFocus = vi.fn()
  await act(async () => {
    root.render(
      <HoverPrefetchLink href="/daily" onFocus={onFocus}>
        Daily
      </HoverPrefetchLink>
    )
  })
  const anchor = container.querySelector('a')
  await act(async () => {
    startIntent(anchor, 'focusin')
  })
  expect(onFocus).toHaveBeenCalledTimes(1)
  await waitForIntent()
  expect(anchor?.dataset.prefetch).toBe('null')
  await act(async () => {
    root.render(<HoverPrefetchLink href="/news">News</HoverPrefetchLink>)
  })
  expect(anchor?.dataset.prefetch).toBe('false')
})

it.each(['page', 'date'] as const)('skips prefetching for aria-current=%s', async (current) => {
  await act(async () => {
    root.render(
      <HoverPrefetchLink href="/ai" aria-current={current}>
        AI
      </HoverPrefetchLink>
    )
  })

  const anchor = container.querySelector('a')
  await act(async () => {
    startIntent(anchor, 'mousemove')
    startIntent(anchor, 'focusin')
  })
  await waitForIntent()
  expect(anchor?.dataset.prefetch).toBe('false')
})

it('disables viewport prefetch across SourceNavigation tabs and prefetches inactive tabs on hover', async () => {
  const sampleSources = aiSources.slice(0, 2)
  const activeSource = sampleSources[0]
  const inactiveSource = sampleSources[1]
  await act(async () => {
    root.render(
      <SiteLanguageProvider>
        <SourceNavigation
          active={activeSource.id}
          ariaLabel="AI 来源"
          basePath="/ai"
          sources={sampleSources}
        />
      </SiteLanguageProvider>
    )
  })

  const links = Array.from(container.querySelectorAll('a'))
  expect(links).toHaveLength(3)
  expect(links.every((link) => link.getAttribute('data-prefetch') === 'false')).toBe(true)

  const activeLink = links.find((link) => link.getAttribute('href') === `/ai/${activeSource.id}`)
  const allLink = links.find((link) => link.getAttribute('href') === '/ai')
  const inactiveLink = links.find(
    (link) => link.getAttribute('href') === `/ai/${inactiveSource.id}`
  )

  await act(async () => {
    startIntent(activeLink, 'mousemove')
  })

  await act(async () => {
    startIntent(allLink, 'mousemove')
    startIntent(inactiveLink, 'focusin')
  })
  await waitForIntent()
  expect(activeLink?.dataset.prefetch).toBe('false')
  expect(allLink?.dataset.prefetch).toBe('null')
  expect(inactiveLink?.dataset.prefetch).toBe('null')
})
