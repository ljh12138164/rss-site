import { convert } from 'html-to-text'
import { expect, it } from 'vitest'
import { articleSummaryText, hasSummaryLength } from './article-summary-text'

it('keeps the existing text rules for empty articles, links, images and formatting', () => {
  for (const html of [
    null,
    '',
    '<p>正文 <a href="https://example.com">原文</a> &amp; 说明</p>',
    '<img src="https://example.com/image" alt="preview">',
    '<h2>Title</h2><ul><li>One</li><li>Two</li></ul>'
  ]) {
    const original = convert(html ?? '', {
      wordwrap: false,
      selectors: [
        { selector: 'a', options: { ignoreHref: true } },
        { selector: 'img', format: 'skip' }
      ]
    }).trim()
    expect(articleSummaryText(html)).toBe(original)
  }
})

it('counts non-whitespace code points at the summary threshold', () => {
  const short = '🚀 '.repeat(199)
  expect(hasSummaryLength(`${short}\t\n\u00a0　`)).toBe(false)
  expect(hasSummaryLength(`${short}字`)).toBe(true)
  expect(hasSummaryLength('x'.repeat(500_000))).toBe(true)
})
