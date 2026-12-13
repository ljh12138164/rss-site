import { expect, it } from 'vitest'
import { compactVector, MissingNewsVector, rankedPages } from './news-vector-index'

function fixture(count: number) {
  let seed = 135
  function vector() {
    const values = Float32Array.from({ length: 1024 }, () => {
      seed = (1664525 * seed + 1013904223) >>> 0
      return seed / 2 ** 32 - 0.5
    })
    const norm = Math.hypot(...values)
    return values.map((x) => x / norm)
  }
  const query = vector()
  const rows = Array.from({ length: count }, (_, i) => {
    const id = String(i).padStart(5, '0')
    const unit = i === 2 || i === 3 ? query : vector()
    return { id, version: '1', unit }
  })
  const entries = rows.map(({ id, version, unit }) => ({ id, version, ...compactVector(id, unit) }))
  return { query, rows, entries }
}

it('matches full precision order through every page, including ties, self and the final partial page', async () => {
  const { query, rows, entries } = fixture(129)
  const expected = rows
    .slice(1)
    .map(({ id, unit }) => ({
      id,
      score: unit.reduce((sum, v, i) => sum + v * query[i], 0)
    }))
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
  const pages = []
  for await (const page of rankedPages(
    query,
    entries,
    rows[0].id,
    async (key) => rows[Number(key)].unit,
    new AbortController().signal
  )) {
    pages.push(page.map((hit) => hit.id))
  }
  expect(pages.map((page) => page.length)).toEqual([...Array(10).fill(12), 8])
  expect(pages.flat()).toEqual(expected.map((hit) => hit.id))
})

it('stops loading originals when the first candidate page is proven', async () => {
  const { query, rows, entries } = fixture(800)
  expect(entries[0].codes.byteLength).toBe(1024)
  let reads = 0
  for await (const page of rankedPages(
    query,
    entries,
    '',
    async (key) => {
      reads++
      return rows[Number(key)].unit
    },
    new AbortController().signal
  )) {
    expect(page.slice(0, 2).map((row) => row.id)).toEqual(['00002', '00003'])
    break
  }
  expect(reads).toBeGreaterThanOrEqual(12)
  expect(reads).toBeLessThan(400)
})

it('propagates an abort during refinement without emitting a partial page', async () => {
  const { query, entries, rows } = fixture(50)
  const controller = new AbortController()
  const result = rankedPages(
    query,
    entries,
    '',
    async (key) => {
      controller.abort(new Error('deadline'))
      return rows[Number(key)].unit
    },
    controller.signal
  )
  await expect(result.next()).rejects.toThrow('deadline')
})

it('does not rank a missing original using its compressed estimate', async () => {
  const { query, entries } = fixture(2)
  const result = rankedPages(
    query,
    entries,
    '',
    async () => undefined,
    new AbortController().signal
  )
  await expect(result.next()).rejects.toBeInstanceOf(MissingNewsVector)
})

it('keeps two concurrent page iterators independent', async () => {
  const { query, entries, rows } = fixture(50)
  const load = async (key: string) => rows[Number(key)].unit
  const signal = new AbortController().signal
  const first = rankedPages(query, entries, '', load, signal)
  const next = rankedPages(rows[5].unit, entries, '', load, signal)
  const results = await Promise.all([first.next(), next.next()])
  expect(results[0].value?.[0].id).toBe('00002')
  expect(results[1].value?.[0].id).toBe('00005')
  const all = results[0].value ?? []
  for await (const page of first) all.push(...page)
  expect(new Set(all.map((entry) => entry.id)).size).toBe(50)
})
