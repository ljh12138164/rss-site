import { type ReactNode, useEffect } from 'react'

type ScriptProps = {
  src?: string
  id?: string
  strategy?: string
  async?: boolean
  defer?: boolean
  crossOrigin?: string
  children?: ReactNode
} & Record<`data-${string}`, string | undefined>

function inlineScriptText(children: ReactNode): string {
  if (typeof children === 'string') return children
  if (Array.isArray(children)) {
    return children.filter((part): part is string => typeof part === 'string').join('')
  }
  return ''
}

export default function Script(props: ScriptProps) {
  const inlineCode = inlineScriptText(props.children)
  const dataAttrs = Object.entries(props)
    .filter(([key, value]) => key.startsWith('data-') && typeof value === 'string')
    .sort(([a], [b]) => a.localeCompare(b)) as [string, string][]
  const dataKey = JSON.stringify(dataAttrs)

  useEffect(() => {
    if (!props.src && !inlineCode) return
    if (props.id && document.getElementById(props.id)) return
    const el = document.createElement('script')
    if (props.id) el.id = props.id
    for (const [key, value] of JSON.parse(dataKey) as [string, string][]) {
      el.setAttribute(key, value)
    }
    if (props.src) {
      el.src = props.src
      if (props.async !== false) el.async = true
      if (props.defer) el.defer = true
      if (props.crossOrigin) el.crossOrigin = props.crossOrigin
    } else {
      el.textContent = inlineCode
    }
    document.head.appendChild(el)
  }, [props.src, props.id, props.async, props.defer, props.crossOrigin, inlineCode, dataKey])

  return null
}
