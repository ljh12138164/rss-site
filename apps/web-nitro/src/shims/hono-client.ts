// Minimal Proxy shim replacing hono/client so apps/web-nitro carries zero hono dependency.
function buildClient(base: string, segments: string[]): any {
  const fn = () => {}
  return new Proxy(fn, {
    get(_target, prop: string) {
      if (prop === 'then' || prop === '$$typeof') return undefined
      if (prop === '$url') {
        return (args?: { param?: Record<string, string>; query?: Record<string, unknown> }) => {
          let p = '/' + segments.join('/')
          if (args?.param) {
            for (const [k, v] of Object.entries(args.param)) {
              p = p.replace(`:${k}`, encodeURIComponent(v))
            }
          }
          const qs = new URLSearchParams()
          if (args?.query) {
            for (const [k, v] of Object.entries(args.query)) {
              if (v !== undefined && v !== null) qs.set(k, String(v))
            }
          }
          const q = qs.toString()
          return new URL(q ? `${p}?${q}` : p, base || window.location.origin)
        }
      }
      if (prop === '$get' || prop === '$post' || prop === '$patch' || prop === '$delete') {
        const method = prop.slice(1).toUpperCase()
        return (
          args?: {
            param?: Record<string, string>
            query?: Record<string, unknown>
            json?: unknown
            header?: Record<string, string>
          },
          opts?: { headers?: HeadersInit; init?: RequestInit }
        ) => {
          let p = `/${segments.join('/')}`
          if (args?.param) {
            for (const [k, v] of Object.entries(args.param)) {
              p = p.replace(`:${k}`, encodeURIComponent(v))
            }
          }
          const qs = new URLSearchParams()
          if (args?.query) {
            for (const [k, v] of Object.entries(args.query)) {
              if (v !== undefined && v !== null) qs.set(k, String(v))
            }
          }
          const url = qs.toString() ? `${p}?${qs.toString()}` : p
          const headers = new Headers(opts?.init?.headers)
          if (opts?.headers) {
            new Headers(opts.headers).forEach((value, key) => {
              headers.set(key, value)
            })
          }
          if (args?.header) {
            for (const [k, v] of Object.entries(args.header)) headers.set(k, v)
          }
          let body: BodyInit | undefined = opts?.init?.body ?? undefined
          if (args?.json !== undefined) {
            headers.set('Content-Type', 'application/json')
            body = JSON.stringify(args.json)
          }
          return fetch(url, { ...opts?.init, method, headers, body })
        }
      }
      return buildClient(base, [...segments, prop])
    }
  })
}

export function hc<T = any>(base = '/'): T {
  return buildClient(base === '/' ? '' : base.replace(/\/$/, ''), [])
}
