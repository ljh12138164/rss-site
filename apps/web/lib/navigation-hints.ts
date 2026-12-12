let scripts: Record<string, string[]> | undefined

// A single low-priority static asset per build. Never wait for it on click.
export function loadNavigationHints() {
  const name = process.env.NEXT_PUBLIC_NAV_HINTS
  if (!name || scripts) return
  scripts = {}
  void fetch(`/_next/static/${name}`, { priority: 'low' })
    .then((response) => (response.ok ? response.json() : {}))
    .then((data) => {
      scripts = data
    })
    .catch(() => {
      /* The router loads chunks normally if the hints are unavailable. */
    })
}

export function preloadNavigation(href: string) {
  const key = href.replace(/^\/(\w+)\/[^/]+\/[^/]+--[a-f\d-]{36}$/i, '/$1/[source]/[slug]')
  const files = scripts?.[key]
  if (!Array.isArray(files)) return
  for (const file of files) {
    if (typeof file !== 'string' || !/^[\w.-]+\.js$/.test(file)) continue
    const src = `/_next/static/chunks/${file}`
    if (document.querySelector(`script[src="${src}"], link[href="${src}"]`)) continue
    const link = document.createElement('link')
    link.rel = 'preload'
    link.as = 'script'
    link.href = src
    document.head.append(link)
  }
}
