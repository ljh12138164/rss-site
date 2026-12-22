import { type ReactNode, useEffect } from 'react'

export default function Script(props: {
  src?: string
  id?: string
  strategy?: string
  async?: boolean
  defer?: boolean
  crossOrigin?: string
  children?: ReactNode
}) {
  useEffect(() => {
    if (!props.src) return
    if (props.id && document.getElementById(props.id)) return
    const el = document.createElement('script')
    el.src = props.src
    if (props.id) el.id = props.id
    if (props.async !== false) el.async = true
    if (props.defer) el.defer = true
    if (props.crossOrigin) el.crossOrigin = props.crossOrigin
    document.head.appendChild(el)
  }, [props.src, props.id, props.async, props.defer, props.crossOrigin])
  return null
}
