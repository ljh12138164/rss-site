import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Highlight } from '../components/article-search-panel'
import { searchExcerpt, searchFilter, searchTerms, searchValidation } from './article-search'

describe('article search', () => {
  it('validates query bounds', () => {
    for (const query of ['', '中', 'a'.repeat(81), 'a*'])
      expect(searchValidation(query)).toBeTruthy()
    expect(searchValidation('模型')).toBeNull()
    expect(searchValidation('C++')).toBeNull()
  })
  it('quotes reserved filter characters', () => {
    expect(searchFilter('a,b"')).toBe('title.ilike."%a,b\\"%",summary.ilike."%a,b\\"%"')
    expect(searchFilter('10%')).toBe('title.ilike."%10\\\\%%",summary.ilike."%10\\\\%%"')
  })
  it('includes matches deep in a summary', () => {
    const excerpt = searchExcerpt(`${'前'.repeat(300)}模型${'后'.repeat(300)}`, '模型')
    expect(excerpt).toContain('模型')
    expect(excerpt.startsWith('…')).toBe(true)
    expect(excerpt.length).toBeLessThan(200)
  })
  it('tokenizes compact and mixed Chinese queries without changing literal searches', () => {
    expect(searchTerms('量子计算硬件')).toEqual(['量子', '计算', '硬件'])
    expect(searchTerms('苹果 AI 芯片')).toEqual(['苹果', 'AI', '芯片'])
    for (const literal of [
      'C++ 教程',
      '涨10%',
      'foo_bar 模型',
      '10%_\\模型',
      'English Phrase',
      '中文²搜索',
      '模型'
    ]) {
      expect(searchTerms(literal)).toEqual([literal])
    }
    const long = '苹果 香蕉 量子 计算 硬件'
    expect(searchTerms(long)).toEqual([long])
  })
  it('shows and highlights tokens where an exact phrase does not occur', () => {
    const query = '量子计算硬件'
    const terms = searchTerms(query)
    const excerpt = searchExcerpt(`${'前'.repeat(300)}量子模拟和计算的新硬件`, query, terms)
    const html = renderToStaticMarkup(<Highlight text={excerpt} query={query} terms={terms} />)
    expect(excerpt.startsWith('…')).toBe(true)
    expect(html.match(/<mark /g)).toHaveLength(3)
  })
  it('highlights literals and escapes HTML', () => {
    const html = renderToStaticMarkup(<Highlight text="<script>C++ C++</script>" query="C++" />)
    expect(html.match(/<mark /g)).toHaveLength(2)
    expect(html).toContain('&lt;script&gt;')
    expect(html).not.toContain('<script>')
  })
})
