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

    const ctx = gsap.context(() => {
      const heroItems = root.querySelectorAll<HTMLElement>('[data-motion="hero-stagger"]')
      if (heroItems.length) {
        gsap.from(heroItems, {
          y: 8,
          opacity: 0,
          duration: 0.38,
          stagger: 0.035,
          ease: 'power3.out',
          clearProps: 'transform,opacity'
        })
      }

      if (hasScrollTrigger) {
        for (const group of root.querySelectorAll<HTMLElement>('[data-motion="bento-grid"]')) {
          const items = group.querySelectorAll<HTMLElement>('[data-motion="bento-item"]')
          if (!items.length) continue
          gsap.from(items, {
            y: 10,
            opacity: 0,
            duration: 0.4,
            stagger: 0.04,
            ease: 'power3.out',
            clearProps: 'transform,opacity',
            scrollTrigger: {
              trigger: group,
              start: 'top 90%',
              once: true
            }
          })
        }

        for (const el of root.querySelectorAll<HTMLElement>('[data-motion="reveal"]')) {
          gsap.from(el, {
            y: 10,
            opacity: 0,
            duration: 0.42,
            ease: 'power3.out',
            clearProps: 'transform,opacity',
            scrollTrigger: {
              trigger: el,
              start: 'top 92%',
              once: true
            }
          })
        }
      }
    }, root)

    return () => {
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
