export function articleSummaryText(html: string | null | undefined): string {
  if (!html) return ''
  return html
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function hasSummaryLength(text: string): boolean {
  let count = 0
  for (const ch of text) {
    if (/\s/.test(ch)) continue
    count++
    if (count === 200) return true
  }
  return false
}
