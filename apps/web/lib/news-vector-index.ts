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
type Hit = { entry: Entry; score: number; exact: boolean }

export class MissingNewsVector extends Error {
  constructor(readonly entry: Entry) {
    super('News vector unavailable')
  }
}

function precedes(a: Hit, b: Hit) {
  return a.score > b.score || (a.score === b.score && a.entry.id.localeCompare(b.entry.id) < 0)
}

function siftDown(heap: Hit[], i: number) {
  for (;;) {
    let child = 2 * i + 1
    if (child >= heap.length) return
    if (child + 1 < heap.length && precedes(heap[child + 1], heap[child])) child++
    if (!precedes(heap[child], heap[i])) return
    const tmp = heap[i]
    heap[i] = heap[child]
    heap[child] = tmp
    i = child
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
  const heap: Hit[] = []
  for (const entry of index) {
    if (entry.id === self) continue
    let dot = 0
    for (let i = 0; i < unit.length; i++) dot += unit[i] * entry.codes[i]
    // Cauchy-Schwarz bounds the omitted residual. Allow for double rounding on 1024 unit coordinates.
    const score = dot * entry.scale + norm * entry.error + 1e-9
    heap.push({ entry, score, exact: false })
  }
  for (let i = Math.floor(heap.length / 2) - 1; i >= 0; i--) siftDown(heap, i)

  // Only an exact maximum can leave the heap. Resume if filtering needs another page.
  let page: Entry[] = []
  while (heap.length) {
    signal.throwIfAborted()
    const hit = heap[0]
    if (!hit.exact) {
      const original = await load(hit.entry.key)
      signal.throwIfAborted()
      if (!original) throw new MissingNewsVector(hit.entry)
      let score = 0
      for (let i = 0; i < unit.length; i++) score += unit[i] * original[i]
      hit.score = score
      hit.exact = true
    } else {
      page.push(hit.entry)
      const last = heap.pop()
      if (heap.length && last) heap[0] = last
      if (page.length === 12) {
        yield page
        page = []
      }
    }
    siftDown(heap, 0)
  }
  if (page.length) yield page
}
