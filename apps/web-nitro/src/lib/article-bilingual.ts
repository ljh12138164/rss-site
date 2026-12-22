export interface BilingualPair {
  id: string
  original: string
  translated: string
}

const VOID_HTML_TAGS = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr'
])
const TAG_TOKEN_PATTERN =
  /<!--[\s\S]*?-->|<(\/?)([a-z][a-z0-9:-]*)(?:\s+(?:"[^"]*"|'[^']*'|[^'">])*)?\s*(\/?)>/gi

function scanTopLevelBlocks(html: string): string[] {
  const blocks: string[] = []
  const stack: string[] = []
  let start = 0
  TAG_TOKEN_PATTERN.lastIndex = 0
  for (const match of html.matchAll(TAG_TOKEN_PATTERN)) {
    const [full, closing, rawTag, selfClosing] = match
    const index = match.index ?? 0
    if (full.startsWith('<!--')) {
      if (stack.length === 0) {
        const leading = html.slice(start, index).trim()
        if (leading) blocks.push(leading)
        start = index + full.length
      }
      continue
    }

    const tag = rawTag.toLowerCase()
    if (!closing) {
      if (stack.length === 0) {
        const leading = html.slice(start, index).trim()
        if (leading) blocks.push(leading)
        start = index
      }
      if (selfClosing || VOID_HTML_TAGS.has(tag)) {
        if (stack.length === 0) {
          blocks.push(full)
          start = index + full.length
        }
        continue
      }
      stack.push(tag)
      continue
    }

    const stackIndex = stack.lastIndexOf(tag)
    if (stackIndex !== -1) {
      stack.length = stackIndex
      if (stack.length === 0) {
        const block = html.slice(start, index + full.length).trim()
        if (block) blocks.push(block)
        start = index + full.length
      }
    }
  }

  const trailing = html.slice(start).trim()
  if (trailing) blocks.push(trailing)
  return blocks
}

function unwrapSinglePlainDiv(block: string): string | null {
  const open = /^<div(\s+(?:"[^"]*"|'[^']*'|[^'">])*)?>([\s\S]*)<\/div>$/i.exec(block)
  if (!open) return null
  if (open[1] && /data-cctv-video/i.test(open[1])) return null
  return open[2].trim()
}

/**
 * Splits sanitized HTML into top-level element blocks using depth-aware tag scanning.
 */
export function splitHtmlBlocks(html: string): string[] {
  let current = html.trim()
  if (!current) return []

  for (;;) {
    const blocks = scanTopLevelBlocks(current)
    if (blocks.length !== 1) return blocks
    const inner = unwrapSinglePlainDiv(blocks[0])
    if (!inner) return blocks
    const innerBlocks = scanTopLevelBlocks(inner)
    if (innerBlocks.length <= 1) return blocks
    current = inner
  }
}

/**
 * Splits sanitized HTML into top-level blocks and pairs each original block
 * with its corresponding translated block for interleaved bilingual reading.
 */
export function pairBilingualBlocks(originalHtml: string, translatedHtml: string): BilingualPair[] {
  const trimmedOrig = originalHtml.trim()
  const trimmedTrans = translatedHtml.trim()

  if (!trimmedOrig && !trimmedTrans) return []
  if (!trimmedOrig) return [{ id: 'pair-0', original: '', translated: trimmedTrans }]
  if (!trimmedTrans) return [{ id: 'pair-0', original: trimmedOrig, translated: '' }]

  const origBlocks = splitHtmlBlocks(trimmedOrig)
  const transBlocks = splitHtmlBlocks(trimmedTrans)

  if (!origBlocks.length || !transBlocks.length) {
    return [{ id: 'pair-0', original: trimmedOrig, translated: trimmedTrans }]
  }

  const maxLen = Math.max(origBlocks.length, transBlocks.length)
  const pairs: BilingualPair[] = []

  for (let i = 0; i < maxLen; i++) {
    pairs.push({
      id: `pair-${i}`,
      original: origBlocks[i] ?? '',
      translated: transBlocks[i] ?? ''
    })
  }

  return pairs
}
