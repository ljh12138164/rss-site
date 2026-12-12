import { expect, it } from 'vitest'
import { pageScripts } from './navigation-hints.mjs'

it('limits preload hints to the destination layout, fallback and page script files', () => {
  expect(
    pageScripts({
      '[project]/apps/web/app/layout': ['static/chunks/root.js'],
      '[project]/apps/web/app/skills/layout': ['static/chunks/shared.js'],
      '[project]/apps/web/app/skills/loading': ['static/chunks/fallback.js'],
      '[project]/apps/web/app/skills/page': [
        'static/chunks/shared.js',
        'static/chunks/list.js',
        'static/chunks/a.css',
        'static/chunks/../private.js',
        'https://example.org/b.js'
      ],
      '[project]/apps/web/app/error': ['static/chunks/error.js']
    })
  ).toEqual(['shared.js', 'fallback.js', 'list.js'])
})
