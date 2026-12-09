'use client'

import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { type ReactNode, useEffect, useRef } from 'react'

let scrollTriggerReady = false
function ensureScrollTrigger() {
  if (
    scrollTriggerReady ||
    typeof window === 'undefined' ||
    typeof window.matchMedia !== 'function'
  )
    return false
  gsap.registerPlugin(ScrollTrigger)
  scrollTriggerReady = true
  return true
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

export function EditorialMotion({
  children,
  className,
  mode = 'home'
}: {
  children: ReactNode
  className?: string
  mode?: 'home' | 'section' | 'article'
}) {
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const root = rootRef.current
    if (!root || typeof window === 'undefined' || prefersReducedMotion()) return
    const hasScrollTrigger = ensureScrollTrigger()

    let activeSpotlight: HTMLElement | null = null
    let spotlightFrame = 0
    let pendingX = 0
    let pendingY = 0

    const flushSpotlight = () => {
      spotlightFrame = 0
      if (!activeSpotlight) return
      const rect = activeSpotlight.getBoundingClientRect()
      activeSpotlight.style.setProperty('--mx', `${pendingX - rect.left}px`)
      activeSpotlight.style.setProperty('--my', `${pendingY - rect.top}px`)
    }

    const onPointerMove = (event: PointerEvent) => {
      if (!(event.target instanceof Element)) return
      const card = event.target.closest<HTMLElement>('[data-spotlight]')
      if (!card) return
      activeSpotlight = card
      pendingX = event.clientX
      pendingY = event.clientY
      if (!spotlightFrame) spotlightFrame = window.requestAnimationFrame(flushSpotlight)
    }

    const finePointer = Boolean(window.matchMedia?.('(hover: hover) and (pointer: fine)')?.matches)
    const tiltCleanup: Array<() => void> = []

    if (finePointer) {
      for (const card of root.querySelectorAll<HTMLElement>('[data-motion="tilt"]')) {
        const handleTiltMove = (event: PointerEvent) => {
          const rect = card.getBoundingClientRect()
          if (!rect.width || !rect.height) return
          const relX = (event.clientX - rect.left) / rect.width - 0.5
          const relY = (event.clientY - rect.top) / rect.height - 0.5
          gsap.to(card, {
            rotateY: relX * 2.2,
            rotateX: -relY * 2.2,
            duration: 0.35,
            ease: 'power2.out',
            transformPerspective: 1000,
            overwrite: 'auto'
          })
        }
        const handleTiltLeave = () => {
          gsap.to(card, {
            rotateY: 0,
            rotateX: 0,
            duration: 0.45,
            ease: 'power3.out',
            clearProps: 'transform'
          })
        }
        card.addEventListener('pointermove', handleTiltMove)
        card.addEventListener('pointerleave', handleTiltLeave)
        tiltCleanup.push(() => {
          card.removeEventListener('pointermove', handleTiltMove)
          card.removeEventListener('pointerleave', handleTiltLeave)
        })
      }
    }

    root.addEventListener('pointermove', onPointerMove, { passive: true })

    const ctx = gsap.context(() => {
      const heroItems = root.querySelectorAll<HTMLElement>('[data-motion="hero-stagger"]')
      if (heroItems.length) {
        gsap.from(heroItems, {
          y: 12,
          opacity: 0,
          duration: 0.52,
          stagger: 0.05,
          ease: 'power3.out',
          clearProps: 'transform,opacity'
        })
      }

      if (hasScrollTrigger) {
        for (const group of root.querySelectorAll<HTMLElement>('[data-motion="bento-grid"]')) {
          const items = group.querySelectorAll<HTMLElement>('[data-motion="bento-item"]')
          if (!items.length) continue
          gsap.from(items, {
            y: 16,
            opacity: 0,
            duration: 0.5,
            stagger: 0.055,
            ease: 'power3.out',
            clearProps: 'transform,opacity',
            scrollTrigger: {
              trigger: group,
              start: 'top 88%',
              once: true
            }
          })
        }

        for (const el of root.querySelectorAll<HTMLElement>('[data-motion="reveal"]')) {
          gsap.from(el, {
            y: 16,
            opacity: 0,
            duration: 0.55,
            ease: 'power3.out',
            clearProps: 'transform,opacity',
            scrollTrigger: {
              trigger: el,
              start: 'top 90%',
              once: true
            }
          })
        }
      }
    }, root)

    return () => {
      if (spotlightFrame) window.cancelAnimationFrame(spotlightFrame)
      root.removeEventListener('pointermove', onPointerMove)
      for (const dispose of tiltCleanup) dispose()
      ctx.revert()
    }
  }, [])

  return (
    <div ref={rootRef} data-motion-mode={mode} className={className}>
      {children}
    </div>
  )
}

export function ReadingProgressBar({ targetId = 'article-body-root' }: { targetId?: string }) {
  const barRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const bar = barRef.current
    if (!bar || typeof window === 'undefined') return

    const reduced = prefersReducedMotion()
    const setProgress = reduced
      ? null
      : gsap.quickTo(bar, 'scaleX', { duration: 0.16, ease: 'power2.out' })

    const update = () => {
      const target = document.getElementById(targetId)
      if (!target) {
        bar.style.transform = 'scaleX(0)'
        return
      }
      const rect = target.getBoundingClientRect()
      const total = Math.max(1, target.offsetHeight - window.innerHeight * 0.65)
      const scrolled = Math.max(0, -rect.top + window.innerHeight * 0.2)
      const ratio = Math.max(0, Math.min(1, scrolled / total))
      if (setProgress) setProgress(ratio)
      else bar.style.transform = `scaleX(${ratio})`
    }

    update()
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update, { passive: true })
    return () => {
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [targetId])

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-14 z-20 h-[2px] bg-transparent"
    >
      <div ref={barRef} className="h-full w-full origin-left scale-x-0 bg-primary/90" />
    </div>
  )
}
