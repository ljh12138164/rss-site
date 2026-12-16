import { mkdtemp, readdir, rm, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({ client: vi.fn() }))
vi.mock('./business-db', () => ({
  getBusinessDatabase: () => ({ client: state.client })
}))

import { pruneNewsEventMemoryAndDisk } from './news-event-processing'

describe('news vector cache retention', () => {
  let dir: string

  const retained = 'a'.repeat(64)
  const expired = 'b'.repeat(64)
  const recent = 'c'.repeat(64)
  const unrelated = 'keep.txt'

  async function writeCacheFile(name: string, ageDays = 8) {
    const path = join(dir, name)
    const mtime = new Date(Date.now() - ageDays * 86_400_000)
    await writeFile(path, '')
    await utimes(path, mtime, mtime)
  }

  beforeEach(async () => {
    state.client.mockReset()
    dir = await mkdtemp(join(tmpdir(), 'news-vector-retention-'))
    vi.stubEnv('NEWS_EVENT_CACHE_DIR', dir)
  })

  afterEach(async () => {
    vi.unstubAllEnvs()
    await rm(dir, { recursive: true, force: true })
  })

  it('streams one retained-key query before removing only old unreferenced files', async () => {
    const forEach = vi.fn(async (consume: (row: { cache_key: string }) => void) => {
      await Promise.resolve()
      consume({ cache_key: retained })
    })
    state.client.mockReturnValue({ forEach })
    const expiredTemporary = `${expired}.01234567-89ab-cdef-0123-456789abcdef`
    await Promise.all([
      writeCacheFile(retained),
      writeCacheFile(expired),
      writeCacheFile(expiredTemporary),
      writeCacheFile(recent, 1),
      writeCacheFile(unrelated)
    ])

    expect(await pruneNewsEventMemoryAndDisk([])).toEqual({ deletedFiles: 2 })
    expect(state.client).toHaveBeenCalledExactlyOnceWith([
      'select distinct cache_key from private.news_event_vectors'
    ])
    expect(forEach).toHaveBeenCalledTimes(1)
    expect((await readdir(dir)).sort()).toEqual([retained, recent, unrelated].sort())
  })

  it('does not delete files if the retained-key stream fails partway through', async () => {
    const forEach = vi.fn(async (consume: (row: { cache_key: string }) => void) => {
      consume({ cache_key: retained })
      throw new Error('query interrupted')
    })
    state.client.mockReturnValue({ forEach })
    await Promise.all([writeCacheFile(retained), writeCacheFile(expired)])

    await expect(pruneNewsEventMemoryAndDisk([])).rejects.toThrow('query interrupted')
    expect((await readdir(dir)).sort()).toEqual([retained, expired])
  })
})
