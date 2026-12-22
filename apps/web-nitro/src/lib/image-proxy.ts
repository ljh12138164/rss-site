export function isSafeExternalImageUrl(raw: string | null | undefined): boolean {
  if (!raw || raw.length > 2048) return false
  try {
    const u = new URL(raw)
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false
    if (u.username || u.password) return false
    const host = u.hostname.toLowerCase().replace(/\.$/, '')
    if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal'))
      return false
    if (u.pathname.toLowerCase().endsWith('.svg')) return false
    return true
  } catch {
    return false
  }
}
