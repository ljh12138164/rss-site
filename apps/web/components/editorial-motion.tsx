'use client'

import { type ReactNode, useEffect, useRef } from 'react'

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
    if (
      !root?.animate ||
      !window.IntersectionObserver ||
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    )
      return

    const animations: Animation[] = []
    function reveal(el: Element, delay: number) {
      animations.push(
        el.animate(
          [
            { opacity: 0, transform: 'translateY(8px)' },
            { opacity: 1, transform: 'translateY(0)' }
          ],
          { duration: 380, delay, easing: 'cubic-bezier(.17,.84,.44,1)', fill: 'backwards' }
        )
      )
    }
    root.querySelectorAll('[data-motion="hero-stagger"]').forEach((el, i) => {
      reveal(el, i * 35)
    })
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue
          const el = entry.target
          observer.unobserve(el)
          if (el.matches('[data-motion="bento-grid"]')) {
            el.querySelectorAll('[data-motion="bento-item"]').forEach((item, i) => {
              reveal(item, i * 40)
            })
          } else if (entry.boundingClientRect.top > window.innerHeight * 0.5) reveal(el, 0)
        }
      },
      { rootMargin: '0px 0px -8% 0px' }
    )
    root.querySelectorAll('[data-motion="reveal"], [data-motion="bento-grid"]').forEach((el) => {
      observer.observe(el)
    })
    return () => {
      observer.disconnect()
      for (const animation of animations) animation.cancel()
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
      bar.style.transform = `scaleX(${ratio})`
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
      <div
        ref={barRef}
        className="h-full w-full origin-left scale-x-0 bg-primary/90 motion-safe:transition-transform motion-safe:duration-150"
      />
    </div>
  )
}
