// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { EditorialMotion, ReadingProgressBar } from './editorial-motion'

let root: Root
let container: HTMLDivElement

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('renders EditorialMotion and ReadingProgressBar cleanly when matchMedia is absent or reduced motion is enabled', async () => {
  await act(async () =>
    root.render(
      <EditorialMotion mode="article">
        <ReadingProgressBar />
        <div data-motion="hero-stagger" data-motion-test="lead">
          Lead headline
        </div>
        <div data-motion="bento-grid">
          <div data-motion="bento-item" data-spotlight>
            Bento item
          </div>
        </div>
        <article id="article-body-root">Body content</article>
      </EditorialMotion>
    )
  )

  expect(container.querySelector('[data-motion-mode="article"]')).not.toBeNull()
  expect(container.textContent).toContain('Lead headline')
  expect(container.textContent).toContain('Bento item')

  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({
      matches: true,
      media: '(prefers-reduced-motion: reduce)',
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn()
    }))
  )

  await act(async () =>
    root.render(
      <EditorialMotion mode="home">
        <div data-motion="reveal">Reduced motion section</div>
      </EditorialMotion>
    )
  )
  expect(container.textContent).toContain('Reduced motion section')
})
