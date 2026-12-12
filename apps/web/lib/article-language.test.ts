import { expect, it } from 'vitest'
import { looksLikeEnglish } from './article-language'

it('preserves the Latin threshold and strict ratio for mixed and supplementary Han text', () => {
  for (const count of [0, 19, 20, 21, 50]) {
    for (const suffix of [
      'éö 123!',
      '文'.repeat(10),
      '𠀀'.repeat(10),
      '世🌎界 abc 𠀀'.repeat(13)
    ]) {
      const text = `${'A'.repeat(count)}${suffix}`
      const latin = text.match(/[A-Za-z]/g)?.length ?? 0
      const han = text.match(/\p{Script=Han}/gu)?.length ?? 0
      expect(looksLikeEnglish(text)).toBe(latin >= 20 && latin > han * 2)
    }
  }
})
