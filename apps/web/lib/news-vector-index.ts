export function compactVector(key: string, unit: Float32Array) {
  let peak = 0
  for (let i = 0; i < unit.length; i++) peak = Math.max(peak, Math.abs(unit[i]))
  const scale = peak / 127 || 1
  const codes = new Int8Array(unit.length)
  let squaredError = 0
  for (let i = 0; i < unit.length; i++) {
    codes[i] = Math.round(unit[i] / scale)
    squaredError += (unit[i] - codes[i] * scale) ** 2
  }
  return { key, codes, scale, error: Math.sqrt(squaredError) }
}

type Entry = ReturnType<typeof compactVector> & { id: string; version: string }

export class MissingNewsVector extends Error {
  constructor(readonly entry: Entry) {
    super('News vector unavailable')
  }
}

export async function* rankedPages(
  unit: Float32Array,
  index: Iterable<Entry>,
  self: string,
  load: (key: string) => Promise<Float32Array | undefined>,
  signal: AbortSignal
) {
  signal.throwIfAborted()
  const norm = Math.hypot(...unit)
  // Each query owns its heap. Keep numeric state in dense arrays instead of allocating
  // an object per candidate, and move only indices when restoring heap order.
  const entries = Array.from(index)
  const scores = new Float64Array(entries.length)
  const exact = new Uint8Array(entries.length)
  const order = new Uint32Array(entries.length)
  let size = 0
  for (let j = 0; j < entries.length; j++) {
    const entry = entries[j]
    if (entry.id === self) continue
    let dot = 0
    for (let i = 0; i < unit.length; i++) dot += unit[i] * entry.codes[i]
    // Cauchy-Schwarz bounds the omitted residual. Allow for double rounding on 1024 unit coordinates.
    scores[j] = dot * entry.scale + norm * entry.error + 1e-9
    order[size++] = j
  }

  function precedes(a: number, b: number) {
    return (
      scores[a] > scores[b] ||
      (scores[a] === scores[b] && entries[a].id.localeCompare(entries[b].id) < 0)
    )
  }
  function siftDown(i: number) {
    const item = order[i]
    while (2 * i + 1 < size) {
      let child = 2 * i + 1
      if (child + 1 < size && precedes(order[child + 1], order[child])) child++
      if (!precedes(order[child], item)) break
      order[i] = order[child]
      i = child
    }
    order[i] = item
  }
  for (let i = Math.floor(size / 2) - 1; i >= 0; i--) siftDown(i)

  // Only an exact maximum can leave the heap. Resume if filtering needs another page.
  let page: Entry[] = []
  while (size) {
    signal.throwIfAborted()
    const top = order[0]
    const entry = entries[top]
    if (!exact[top]) {
      const original = await load(entry.key)
      signal.throwIfAborted()
      if (!original) throw new MissingNewsVector(entry)
      let score = 0
      for (let i = 0; i < unit.length; i++) score += unit[i] * original[i]
      scores[top] = score
      exact[top] = 1
    } else {
      page.push(entry)
      size--
      order[0] = order[size]
      if (page.length === 12) {
        yield page
        page = []
      }
    }
    if (size) siftDown(0)
  }
  if (page.length) yield page
}
