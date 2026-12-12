import { compile } from 'html-to-text'

const extractText = compile({
  wordwrap: false,
  selectors: [
    { selector: 'a', options: { ignoreHref: true } },
    { selector: 'img', format: 'skip' }
  ]
})

export function articleSummaryText(html: string | null) {
  return html ? extractText(html).trim() : ''
}

// Count Unicode code points without allocating an array for the entire article.
export function hasSummaryLength(text: string) {
  let count = 0
  for (const character of text) {
    if (/\s/.test(character)) continue
    count += 1
    if (count === 200) return true
  }
  return false
}
