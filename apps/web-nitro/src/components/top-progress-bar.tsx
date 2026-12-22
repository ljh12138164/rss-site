'use client'

import { useEffect, useRef, useState } from 'react'

function isNavigableLink(event: MouseEvent): boolean {
  if (
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  ) {
    return false
  }
  const anchor = (event.target as Element | null)?.closest('a[href]') as HTMLAnchorElement | null
  if (!anchor) return false
  if (anchor.hasAttribute('download')) return false
  const target = anchor.getAttribute('target')
  if (target && target !== '_self') return false
  let url: URL
  try {
    url = new URL(anchor.href, window.location.href)
  } catch {
    return false
  }
  if (url.origin !== window.location.origin) return false
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return false
  if (url.pathname.startsWith('/feeds/') || url.pathname.startsWith('/md/')) return false
  if (url.pathname === window.location.pathname && url.search === window.location.search) {
    return false
  }
  return true
}

export function TopProgressBar() {
  const [visible, setVisible] = useState(false)
  const [progress, setProgress] = useState(0)
  const trickleRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const safetyRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    const reset = () => {
      if (trickleRef.current) {
        clearInterval(trickleRef.current)
        trickleRef.current = null
      }
      if (safetyRef.current) {
        clearTimeout(safetyRef.current)
        safetyRef.current = null
      }
      setVisible(false)
      setProgress(0)
    }

    const start = () => {
      reset()
      setVisible(true)
      setProgress(0.18)
      trickleRef.current = setInterval(() => {
        setProgress((prev) => Math.min(0.88, prev + (0.9 - prev) * 0.16))
      }, 180)
      safetyRef.current = setTimeout(reset, 12000)
    }

    const onClick = (event: MouseEvent) => {
      if (isNavigableLink(event)) start()
    }

    document.addEventListener('click', onClick)
    window.addEventListener('pageshow', reset)
    return () => {
      document.removeEventListener('click', onClick)
      window.removeEventListener('pageshow', reset)
      reset()
    }
  }, [])

  if (!visible) return null

  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-50 h-[2px]" aria-hidden="true">
      <div
        className="h-full origin-left transition-[transform,opacity] duration-200 ease-out motion-reduce:transition-none"
        style={{
          backgroundColor: 'var(--primary)',
          transform: `scaleX(${progress})`
        }}
      />
    </div>
  )
}
