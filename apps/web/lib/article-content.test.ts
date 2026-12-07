import { describe, expect, it } from 'vitest'
import { MAX_ARTICLE_HTML_BYTES } from '../../../shared/article-limits'
import { renderArticleContent } from './article-content'

describe('article HTML', () => {
  const openAiToc =
    '<ul><li><a href="#first">First section</a></li><li><a href="https://openai.com/index/example#second">Second section</a></li></ul>'
  const openAiBody = '<h2>First section</h2><p>Article text.</p><h2>Second section</h2>'

  it('removes duplicate OpenAI same-article TOCs while keeping the body', () => {
    expect(
      renderArticleContent(openAiToc + openAiToc + openAiBody, 'https://openai.com/index/example')
    ).toBe(openAiBody)
  })
  it('strips OpenAI Share action controls from demo shells and normal articles', () => {
    const shareAction =
      '<div class="@container"><div data-article-hero-actions="true"><div class="spacer" /><button type="button"><svg><path d="M0 0"/></svg>Share</button></div></div>'
    expect(
      renderArticleContent(
        `${shareAction}<p>Intro paragraph.</p>`,
        'https://openai.com/index/example'
      )
    ).toBe('<p>Intro paragraph.</p>')
    expect(
      renderArticleContent(shareAction, 'https://openai.com/business/learn/pr-scans-demo/')
    ).toBe('')
  })
  it('removes AWS blog author bio footer chrome while preserving article content', () => {
    const html =
      '<p>Main article body.</p><hr /><h2><strong>About the authors</strong></h2><footer><div class="blog-author-box"><div class="blog-author-image"><img src="https://d2908q01vomqb2.cloudfront.net/author.jpg" alt="Alex" /></div><h3 class="lb-h4">Alex</h3><p>Bio text.</p></div></footer>'
    expect(
      renderArticleContent(
        html,
        'https://aws.amazon.com/blogs/machine-learning/use-kimi-code-cli-with-models-on-amazon-bedrock/'
      )
    ).toBe('<p>Main article body.</p>')
  })
  it('removes orphaned trailing AWS author headings even without a footer box', () => {
    const html =
      '<p>Main article body.</p><p>&nbsp;</p><hr style="width: 100%"><h2>About the authors</h2>'
    expect(
      renderArticleContent(
        html,
        'https://aws.amazon.com/blogs/storage/how-ignyte-runs-candidate-search-with-amazon-s3-vectors/'
      )
    ).toBe('<p>Main article body.</p>')
  })
  it('converts CCTV video codes into playable mount divs while stripping other template tags', () => {
    const html =
      '<p>[!--begin:htmlVideoCode--]fdec9a65d6a34784bec390395b9431f2,0,1,16:9,newPlayer[!--end:htmlVideoCode--]</p><p>央视快讯：秋粮喜获丰收。[!--page--]</p>'
    expect(
      renderArticleContent(html, 'https://news.cctv.com/2026/09/25/ARTIfdec9a65d6a3.shtml', 'news')
    ).toBe(
      '<div data-cctv-video="fdec9a65d6a34784bec390395b9431f2" data-cctv-type="0" class="cctv-video-mount"></div><p>央视快讯：秋粮喜获丰收。</p>'
    )
  })
  const render = (html: string) => renderArticleContent(html, 'https://example.com/posts/one', 'ai')
  it('preserves readable blocks and normalizes headings', () => {
    const html = render(
      '<h1>标题</h1><p>正文 <strong>重点</strong></p><ul><li>事项</li></ul><pre><code>&lt;div&gt;</code></pre><table><tr><td>数据</td></tr></table>'
    )
    expect(html).toContain('<h2>标题</h2>')
    expect(html).toContain('<strong>重点</strong>')
    expect(html).toContain('<code>&lt;div&gt;</code>')
    expect(html).toContain('<td>数据</td>')
  })
  it('removes executable HTML, CSS, media and dangerous URLs', () => {
    const html = render(
      '<script>alert(1)</script><style>body{display:none}</style><p onclick="evil()" style="position:fixed">safe</p><img src=x onerror=evil()><iframe srcdoc="evil"></iframe><svg><script>evil()</script></svg><a href="java&#x73;cript:evil()">bad</a><form><input name=x></form>'
    )
    expect(html).toBe('<p>safe</p><span>bad</span>')
  })
  it('resolves relative source links and preserves outbound attributes', () => {
    const html = render(
      '<a href="../two?q=1&amp;x=2" target="_top" ping="https://tracker.test">read</a>'
    )
    expect(html).toContain('href="https://example.com/two?q=1&amp;x=2"')
    expect(html).toContain('target="_blank"')
    expect(html).toContain('data-outbound="true"')
    expect(html).not.toContain('ping=')
    expect(render(html)).toBe(html)
  })
  it('preserves MathML equations while stripping KaTeX duplicate markup and unsafe payloads', () => {
    const html = render(
      '<p>We use <span class="katex"><span class="katex-mathml"><math xmlns="http://www.w3.org/1998/Math/MathML"><semantics><mrow><msub><mi>h</mi><mi>l</mi></msub></mrow><annotation encoding="application/x-tex">h_l</annotation></semantics></math></span><span class="katex-html" aria-hidden="true"><span class="base">h_l</span></span></span> in training.</p><span class="katex-display"><span class="katex"><span class="katex-mathml"><math xmlns="http://www.w3.org/1998/Math/MathML" display="block"><semantics><mrow><mi>O</mi><mo stretchy="false">(</mo><mfrac><mn>1</mn><mi>ε</mi></mfrac><mo stretchy="false">)</mo></mrow><annotation encoding="application/x-tex">O(1/\\varepsilon)</annotation></semantics></math></span></span></span><math><mtext><table><mglyph><style><!--</style><img src=x onerror=alert(1)></table></mtext><script>alert(1)</script><mi href="javascript:alert(1)" onclick="evil()">z</mi></math>'
    )
    expect(html).toContain('<math><mrow><msub><mi>h</mi><mi>l</mi></msub></mrow></math>')
    expect(html).toContain(
      '<math display="block"><mrow><mi>O</mi><mo stretchy="false">(</mo><mfrac><mn>1</mn><mi>ε</mi></mfrac><mo stretchy="false">)</mo></mrow></math>'
    )
    expect(html).not.toContain('katex')
    expect(html).not.toContain('x-tex')
    expect(html).not.toContain('h_l')
    expect(html).not.toContain('<img')
    expect(html).not.toContain('<script')
    expect(html).not.toContain('onerror')
    expect(html).not.toContain('onclick')
    expect(html).not.toContain('javascript:')
  })
  it('renders a body at the byte limit and rejects a body above it', () => {
    const padding = 'a'.repeat(MAX_ARTICLE_HTML_BYTES - Buffer.byteLength('<p>中</p>'))
    const body = `<p>中${padding}</p>`
    expect(Buffer.byteLength(body, 'utf8')).toBe(MAX_ARTICLE_HTML_BYTES)
    expect(render(body)).toBe(body)
    expect(render(`${body}a`)).toBe('')
  })
})

it('preserves trusted Hupu images and playable video without allowing third-party media', () => {
  const html = [
    '<center class="hupu-img" data-origin="https://i3.hoopchina.com.cn/post.jpg"></center>',
    '<video autoplay><source src="https://v.hoopchina.com.cn/post.mp4"></video>',
    '<img src="https://hoopchina.com.cn.example.com/post.jpg">',
    '<h2>精选回复</h2><blockquote><p>公开回复</p></blockquote>'
  ].join('')
  const body = renderArticleContent(html, 'https://m.hupu.com/bbs/123.html')
  expect(body).toContain('src="https://i3.hoopchina.com.cn/post.jpg"')
  expect(body).toContain('src="https://v.hoopchina.com.cn/post.mp4"')
  expect(body).toContain('controls')
  expect(body).toContain('公开回复')
  expect(body).not.toContain('autoplay')
  expect(body).not.toContain('example.com')
  expect(renderArticleContent(html, 'https://example.com/post')).not.toMatch(
    /<(img|video|source)\b/
  )
})

it('preserves Hugging Face diagrams and captions with restricted image URLs', () => {
  const body = renderArticleContent(
    '<figure><img src="/assets/diagram.png" alt="Architecture" onerror="alert(1)"><figcaption>Architecture</figcaption></figure>' +
      '<img src="https://cdn-uploads.huggingface.co/chart.png">' +
      '<img src="https://huggingface.co.example.com/pixel">' +
      '<img src="http://huggingface.co/assets/insecure.png">',
    'https://huggingface.co/blog/nvidia/example'
  )

  expect(body).toContain('src="https://huggingface.co/assets/diagram.png"')
  expect(body).toContain('src="https://cdn-uploads.huggingface.co/chart.png"')
  expect(body).toContain('referrerpolicy="no-referrer"')
  expect(body).toContain('<figcaption>Architecture</figcaption>')
  expect(body).not.toMatch(/example\.com|insecure\.png|onerror/)
})

it.each([
  ['https://www.lmsys.org/blog/example/', 'https://www.lmsys.org'],
  ['https://miles.radixark.com/blogs/example', 'https://miles.radixark.com']
])('keeps first-party LMSYS and syndicated diagrams for %s', (articleUrl, origin) => {
  const body = renderArticleContent(
    '<figure><img src="/diagram.svg"><figcaption>Benchmark</figcaption></figure>' +
      `<img src="${origin}.example.com/pixel" onerror="alert(1)">`,
    articleUrl
  )

  expect(body).toContain(`src="${origin}/diagram.svg"`)
  expect(body).toContain('<figcaption>Benchmark</figcaption>')
  expect(body).not.toMatch(/example\.com|onerror/)
})

it('keeps Ai2 article diagrams and captions from its publisher CDN', () => {
  const diagram = 'https://www.datocms-assets.com/64837/diagram.png'
  const body = renderArticleContent(
    `<figure><img src="${diagram}"><figcaption>Benchmark</figcaption></figure>` +
      '<img src="https://allenai.org/images/benchmark.svg">' +
      '<img src="https://www.datocms-assets.com.example.com/pixel">',
    'https://allenai.org/blog/robotrack'
  )

  expect(body).toContain(`src="${diagram}"`)
  expect(body).toContain('src="https://allenai.org/images/benchmark.svg"')
  expect(body).toContain('<figcaption>Benchmark</figcaption>')
  expect(body).not.toContain('example.com')
})

it('keeps VGC figures and replaces YouTube embeds with watch links', () => {
  const html =
    '<figure><img src="/game.png"><figcaption>Screenshot</figcaption></figure>' +
    '<img src="https://videogameschronicle.com.example.org/pixel">' +
    '<iframe src="https://www.youtube-nocookie.com/embed/o0PrjF7u8ow?feature=oembed" title="Trailer"></iframe>' +
    '<iframe src="https://www.youtube-nocookie.com.example.org/embed/o0PrjF7u8ow"></iframe>'
  const body = renderArticleContent(html, 'https://www.videogameschronicle.com/news/example')

  expect(body).toContain('src="https://www.videogameschronicle.com/game.png"')
  expect(body).toContain('<figcaption>Screenshot</figcaption>')
  expect(body).toContain('href="https://www.youtube.com/watch?v=o0PrjF7u8ow"')
  expect(body).toContain('>Trailer</a>')
  expect(body).not.toMatch(/<iframe|example\.org/)
  expect(renderArticleContent(html, 'https://example.org/news/example')).not.toContain(
    'youtube.com/watch'
  )
})

it('keeps Liquid AI figures, audio, hosted video and original chart links', () => {
  const cdn = 'https://aypchzzf9pftwuto.public.blob.vercel-storage.com'
  const original = 'https://www.liquid.ai/blog/liquidcodec'
  const html = renderArticleContent(
    '<figure><button aria-label="Open image: Diagram" onclick="open()"><img src="/diagram.svg"></button><figcaption>Encoder</figcaption></figure>' +
      '<button>Unrelated control</button>' +
      `<audio autoplay src="${cdn}/reference.wav"></audio>` +
      `<video autoplay><source src="${cdn}/demo.mp4"></video>` +
      `<a href="${original}#architecture">View interactive chart</a>` +
      '<iframe srcdoc="<p>Embedded chart</p>"></iframe>' +
      `<audio src="${cdn}.example.com/evil.wav"></audio>`,
    original
  )

  expect(html).toContain('src="https://www.liquid.ai/diagram.svg"')
  expect(html).toContain('<figcaption>Encoder</figcaption>')
  expect(html).toContain(`src="${cdn}/reference.wav"`)
  expect(html).toContain(`src="${cdn}/demo.mp4"`)
  expect(html).toContain(`href="${original}#architecture"`)
  expect(html).not.toMatch(
    /autoplay|<iframe|Embedded chart|evil\.wav|<button|Unrelated control|onclick/
  )
})

it('preserves Hunyuan research media and local footnotes with publisher-host restrictions', () => {
  const cdn = 'https://hy-model-ap-prod-1258344703.cos.ap-guangzhou.myqcloud.com'
  const body = renderArticleContent(
    `<figure><img src="${cdn}/plot.png"><figcaption>Benchmark</figcaption></figure>` +
      `<video autoplay src="${cdn}/demo.mp4" poster="${cdn}/poster.png"></video>` +
      `<audio autoplay controls><source src="${cdn}/sample.wav" type="audio/wav"></audio>` +
      '<sup><a href="https://hunyuan.tencent.com/research/hybiobench?langVersion=zh#fn1" id="fnref1">1</a></sup><ol><li id="fn1">Reference <a href="#fnref1">↩</a></li></ol>' +
      '<img src="https://myqcloud.com.example.com/pixel"><video src="https://example.com/evil.mp4"></video>' +
      '<audio src="javascript:alert(1)"></audio><p id="admin">Safe text</p>',
    'https://hunyuan.tencent.com/research/hybiobench?langVersion=zh'
  )
  expect(body).toContain(`src="${cdn}/plot.png"`)
  expect(body).toContain(`src="${cdn}/demo.mp4"`)
  expect(body).toContain(`poster="${cdn}/poster.png"`)
  expect(body).toContain(`src="${cdn}/sample.wav"`)
  expect(body).toContain('href="#fn1" id="fnref1"')
  expect(body).toContain('<li id="fn1">')
  expect(body).toContain('href="#fnref1"')
  expect(body).not.toMatch(/autoplay|example\.com|javascript:|id="admin"|data-outbound/)
  expect(renderArticleContent(body, 'https://hunyuan.tencent.com/research/hybiobench')).toBe(body)
})

it('preserves Meta AI blog images and videos on trusted Meta CDN hosts only', () => {
  const original = 'https://ai.meta.com/blog/introducing-muse-spark-meta-model-api/'
  const videoHost = 'https://video-nrt6-1.xx.fbcdn.net'
  const imgHost = 'https://scontent-nrt6-1.xx.fbcdn.net'
  const posterHost = 'https://lookaside.fbsbx.com'
  const html = renderArticleContent(
    `<figure><img src="${imgHost}/v/hero.png" alt="Hero"><figcaption>Muse</figcaption></figure>` +
      `<video autoplay src="${videoHost}/o1/v/demo.mp4" poster="${posterHost}/elementpath/media/?id=1"></video>` +
      `<img src="https://fbcdn.net.example.com/pixel.png">` +
      `<video src="https://example.com/evil.mp4"></video>`,
    original
  )

  expect(html).toContain(`src="${imgHost}/v/hero.png"`)
  expect(html).toContain('<figcaption>Muse</figcaption>')
  expect(html).toContain(`src="${videoHost}/o1/v/demo.mp4"`)
  expect(html).toContain(`poster="${posterHost}/elementpath/media/?id=1"`)
  expect(html).toContain('<video controls')
  expect(html).not.toMatch(/autoplay|fbcdn\.net\.example\.com|example\.com/)
})
