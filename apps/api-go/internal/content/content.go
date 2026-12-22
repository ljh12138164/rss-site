package content

import (
	"bytes"
	"net/url"
	"regexp"
	"strings"

	"github.com/PuerkitoBio/goquery"
	"github.com/ljh12138164/rss-site/apps/api-go/internal/shared"
	"github.com/microcosm-cc/bluemonday"
	"golang.org/x/net/html"
)

var (
	cctvVideoRe     = regexp.MustCompile(`(?is)(?:<p\b[^>]*>\s*)?\[!--begin:htmlVideoCode--\]([a-f0-9]{32})(?:,(\d+))?.*?\[!--end:htmlVideoCode--\](?:\s*</p>)?`)
	cmsBlockRe      = regexp.MustCompile(`(?is)\[!--begin:\w+--\][\s\S]*?\[!--end:\w+--\]`)
	cmsCommentRe    = regexp.MustCompile(`(?s)\[!--[\s\S]*?--\]`)
	astroIslandRe   = regexp.MustCompile(`(?i)</?astro-island\b(?:[^>"']|"[^"]*"|'[^']*')*>`)
	preBlockRe      = regexp.MustCompile(`(?is)<pre\b([^>]*)>([\s\S]*?)</pre>`)
	spanTagRe       = regexp.MustCompile(`(?i)</?span\b[^>]*>`)
	codeTagRe       = regexp.MustCompile(`(?i)<code\b([^>]*)>`)
	dataLangRe      = regexp.MustCompile(`(?i)\bdata-language\s*=\s*["']([\w-]+)["']`)
	classLangRe     = regexp.MustCompile(`(?i)\bclass\s*=\s*["'][^"']*\blanguage-([\w-]+)\b[^"']*["']`)
	emptyDivRe      = regexp.MustCompile(`(?i)<div\b[^>]*>\s*</div>`)
	scriptStyleRe   = regexp.MustCompile(`(?is)<(script|style|annotation-xml|annotation)\b[^>]*>[\s\S]*?</(?:script|style|annotation-xml|annotation)>`)
	anyTagRe        = regexp.MustCompile(`<[^>]+>`)
	spaceRunRe      = regexp.MustCompile(`\s+`)
	liquidAIRe      = regexp.MustCompile(`(?i)^https://(?:www\.)?liquid\.ai/blog/`)
	metaAIRe        = regexp.MustCompile(`(?i)^https://ai\.meta\.com/blog/`)
	vgcRe           = regexp.MustCompile(`(?i)^https://www\.videogameschronicle\.com/(?:news|guide|review|features)/`)
	hupuRe          = regexp.MustCompile(`(?i)^https://(?:m|bbs)\.hupu\.com/`)
	hunyuanRe       = regexp.MustCompile(`(?i)^https://hunyuan\.tencent\.com/research/`)
	fnIDRe          = regexp.MustCompile(`^fn(?:ref)?\d+(?::\d+)?$`)
	fnHashRe        = regexp.MustCompile(`^#fn(?:ref)?\d+(?::\d+)?$`)
	youtubeEmbedRe  = regexp.MustCompile(`^https://www\.youtube-nocookie\.com/embed/([\w-]{11})(?:\?|$)`)
	awsAuthorHeadRe = regexp.MustCompile(`(?i)^(?:about(?:\s+(?:the|our))?\s+authors?|authors?\s+bio(?:\(s\)|s)?):?$`)
	mdEscapeRe      = regexp.MustCompile(`[\\*_` + "`" + `\[\]<>]`)
)

type blogDomainRule struct {
	re      *regexp.Regexp
	domains []string
}

var blogImageRules = []blogDomainRule{
	{regexp.MustCompile(`(?i)^https://huggingface\.co/blog/`), []string{"huggingface.co"}},
	{regexp.MustCompile(`(?i)^https://(?:www\.)?lmsys\.org/blog/`), []string{"lmsys.org"}},
	{regexp.MustCompile(`(?i)^https://miles\.radixark\.com/blogs/`), []string{"miles.radixark.com"}},
	{regexp.MustCompile(`(?i)^https://allenai\.org/blog/`), []string{"allenai.org", "www.datocms-assets.com"}},
	{liquidAIRe, []string{"liquid.ai", "aypchzzf9pftwuto.public.blob.vercel-storage.com"}},
	{metaAIRe, []string{"ai.meta.com", "fbcdn.net", "fbsbx.com"}},
	{vgcRe, []string{"videogameschronicle.com"}},
	{hunyuanRe, []string{"cdn-front.hy.tencent.com", "hy-model-ap-prod-1258344703.cos.ap-guangzhou.myqcloud.com"}},
}

var mathTags = []string{
	"math", "mrow", "mi", "mo", "mn", "ms", "mtext", "mspace", "msup", "msub", "msubsup",
	"mover", "munder", "munderover", "mfrac", "msqrt", "mroot", "mfenced", "mstyle", "mpadded",
	"mphantom", "menclose", "mtable", "mtr", "mtd", "mmultiscripts", "mprescripts", "none", "merror",
}

func CleanCmsTemplateTags(text string) string {
	if !strings.Contains(text, "[!--") {
		return text
	}
	withVideos := cctvVideoRe.ReplaceAllStringFunc(text, func(m string) string {
		sub := cctvVideoRe.FindStringSubmatch(m)
		vtype := "0"
		if len(sub) > 2 && sub[2] != "" {
			vtype = sub[2]
		}
		return `<div data-cctv-video="` + sub[1] + `" data-cctv-type="` + vtype + `" class="cctv-video-mount"></div>`
	})
	return cmsCommentRe.ReplaceAllString(cmsBlockRe.ReplaceAllString(withVideos, ""), "")
}

func extractLang(attrs string) string {
	if m := dataLangRe.FindStringSubmatch(attrs); len(m) > 1 {
		return m[1]
	}
	if m := classLangRe.FindStringSubmatch(attrs); len(m) > 1 {
		return m[1]
	}
	return ""
}

func CleanFeedArticleHTML(rawHTML, rawURL string) string {
	cleaned := CleanCmsTemplateTags(rawHTML)
	if rawURL == "" {
		return cleaned
	}
	u, err := url.Parse(rawURL)
	if err != nil {
		return cleaned
	}
	host := strings.ToLower(u.Hostname())
	if host == "developers.openai.com" {
		cleaned = astroIslandRe.ReplaceAllString(cleaned, "")
		cleaned = preBlockRe.ReplaceAllStringFunc(cleaned, func(blk string) string {
			m := preBlockRe.FindStringSubmatch(blk)
			preLang := extractLang(m[1])
			inner := spanTagRe.ReplaceAllString(m[2], "")
			inner = codeTagRe.ReplaceAllStringFunc(inner, func(ct string) string {
				cm := codeTagRe.FindStringSubmatch(ct)
				lang := extractLang(cm[1])
				if lang == "" {
					lang = preLang
				}
				if lang != "" {
					return `<code class="language-` + lang + `">`
				}
				return `<code>`
			})
			return "<pre>" + inner + "</pre>"
		})
		return cleaned
	}
	if host == "openai.com" {
		if doc, err := goquery.NewDocumentFromReader(strings.NewReader("<body>" + cleaned + "</body>")); err == nil {
			doc.Find("div[data-read-aloud-ui], div[data-article-hero-actions]").Remove()
			if body, err := doc.Find("body").Html(); err == nil {
				for {
					next := strings.TrimSpace(emptyDivRe.ReplaceAllString(body, ""))
					if next == body {
						cleaned = next
						break
					}
					body = next
				}
			}
		}
		return cleaned
	}
	if host == "aws.amazon.com" && strings.Contains(u.Path, "/blogs/") {
		if doc, err := goquery.NewDocumentFromReader(strings.NewReader("<body>" + cleaned + "</body>")); err == nil {
			doc.Find("footer.blog-author-box, footer").Each(func(_ int, s *goquery.Selection) {
				if cls, _ := s.Attr("class"); strings.Contains(strings.ToLower(cls), "blog-author-box") {
					prev := s.Prev()
					for prev.Length() > 0 {
						tag := goquery.NodeName(prev)
						txt := strings.TrimSpace(prev.Text())
						if tag == "hr" || (tag == "p" && txt == "") || awsAuthorHeadRe.MatchString(txt) {
							drop := prev
							prev = prev.Prev()
							drop.Remove()
							continue
						}
						break
					}
					s.Remove()
				}
			})
			if body, err := doc.Find("body").Html(); err == nil {
				return strings.TrimSpace(body)
			}
		}
	}
	return cleaned
}

func trustedMediaURL(raw, base string, domains []string) string {
	if raw == "" || len(domains) == 0 {
		return ""
	}
	bu, err := url.Parse(base)
	if err != nil {
		return ""
	}
	u, err := bu.Parse(raw)
	if err != nil || u.Scheme != "https" || u.User != nil {
		return ""
	}
	host := strings.ToLower(u.Hostname())
	for _, d := range domains {
		if host == d || strings.HasSuffix(host, "."+d) {
			return u.String()
		}
	}
	return ""
}

func basePolicy() *bluemonday.Policy {
	p := bluemonday.NewPolicy()
	p.AllowElements(
		"p", "div", "span", "h2", "h3", "h4", "h5", "h6", "br", "hr",
		"strong", "b", "em", "i", "s", "del", "sub", "sup",
		"ul", "ol", "li", "blockquote", "pre", "code",
		"table", "caption", "thead", "tbody", "tfoot", "tr", "th", "td", "a",
	)
	p.AllowElements(mathTags...)
	p.AllowAttrs("href", "rel", "target", "data-outbound").OnElements("a")
	p.AllowAttrs("id").Matching(fnIDRe).OnElements("a")
	p.AllowAttrs("class").Matching(regexp.MustCompile(`^(?:language-mermaid|lang-mermaid)$`)).OnElements("code")
	p.AllowAttrs("data-cctv-video", "data-cctv-type", "class").OnElements("div")
	p.AllowAttrs("colspan", "rowspan", "scope").OnElements("th")
	p.AllowAttrs("colspan", "rowspan").OnElements("td")
	p.AllowAttrs("start").OnElements("ol")
	p.AllowAttrs("display").Matching(regexp.MustCompile(`^(?:block|inline)$`)).OnElements("math")
	p.AllowAttrs("mathvariant").OnElements("mi", "mn", "ms", "mtext", "mo", "mstyle")
	p.AllowAttrs("stretchy", "fence", "separator", "lspace", "rspace", "accent", "symmetric").OnElements("mo")
	p.AllowAttrs("linethickness").OnElements("mfrac")
	p.AllowAttrs("width", "height", "depth").OnElements("mspace")
	p.AllowAttrs("columnspan", "rowspan").OnElements("mtd")
	p.AllowURLSchemes("https", "http")
	p.SkipElementsContent("script", "style", "textarea", "option", "iframe", "object", "svg", "form", "button", "select", "annotation", "annotation-xml", "title", "noscript", "xmp", "noembed", "noframes", "plaintext")
	return p
}

// SanitizeArticleHTML mirrors apps/web/lib/article-content.ts renderArticleContent.
func SanitizeArticleHTML(rawHTML, originalURL string) string {
	if len(rawHTML) > shared.MaxArticleHTMLBytes || strings.TrimSpace(rawHTML) == "" {
		return ""
	}
	cleaned := CleanFeedArticleHTML(rawHTML, originalURL)
	isHupu := hupuRe.MatchString(originalURL)
	isHunyuan := hunyuanRe.MatchString(originalURL)
	isLiquid := liquidAIRe.MatchString(originalURL)
	isMeta := metaAIRe.MatchString(originalURL)
	isVgc := vgcRe.MatchString(originalURL)
	supportsHosted := isHunyuan || isLiquid || isMeta
	var domains []string
	if isHupu {
		domains = []string{"hupu.com", "hoopchina.com.cn"}
	} else {
		for _, rule := range blogImageRules {
			if rule.re.MatchString(originalURL) {
				domains = rule.domains
				break
			}
		}
	}

	doc, err := goquery.NewDocumentFromReader(strings.NewReader("<body>" + cleaned + "</body>"))
	if err != nil {
		return ""
	}
	// Drop katex-html visual dupes and unwrap katex wrappers.
	doc.Find("span.katex-html").Remove()
	doc.Find("span.katex, span.katex-mathml, span.katex-display").Each(func(_ int, s *goquery.Selection) {
		s.ReplaceWithSelection(s.Contents())
	})
	doc.Find("h1").Each(func(_ int, s *goquery.Selection) {
		s.Nodes[0].Data = "h2"
	})
	if isVgc {
		doc.Find("iframe").Each(func(_ int, s *goquery.Selection) {
			src, _ := s.Attr("src")
			if m := youtubeEmbedRe.FindStringSubmatch(src); len(m) > 1 {
				title, _ := s.Attr("title")
				if title == "" {
					title = "YouTube"
				}
				s.ReplaceWithHtml(`<a href="https://www.youtube.com/watch?v=` + m[1] + `" target="_blank" rel="nofollow noopener noreferrer" data-outbound="true">` + html.EscapeString(title) + `</a>`)
			} else {
				s.Remove()
			}
		})
	}
	doc.Find("a").Each(func(_ int, s *goquery.Selection) {
		href, _ := s.Attr("href")
		if strings.HasPrefix(href, "/out?") {
			if lu, err := url.Parse("https://local.invalid" + href); err == nil {
				if target := lu.Query().Get("url"); target != "" {
					href = target
				}
			}
		}
		bu, err1 := url.Parse(originalURL)
		if err1 != nil || href == "" {
			s.ReplaceWithSelection(s.Contents())
			return
		}
		u, err2 := bu.Parse(href)
		if err2 != nil || (u.Scheme != "https" && u.Scheme != "http") || u.User != nil {
			s.ReplaceWithSelection(s.Contents())
			return
		}
		if isHunyuan && fnHashRe.MatchString("#"+u.Fragment) && u.Scheme == bu.Scheme && u.Host == bu.Host && u.Path == bu.Path {
			s.SetAttr("href", "#"+u.Fragment)
			s.RemoveAttr("target")
			s.RemoveAttr("rel")
			s.RemoveAttr("data-outbound")
			return
		}
		s.SetAttr("href", u.String())
		s.SetAttr("target", "_blank")
		s.SetAttr("rel", "nofollow noopener noreferrer")
		s.SetAttr("data-outbound", "true")
	})

	p := basePolicy()
	if isHupu || len(domains) > 0 {
		p.AllowElements("img")
		p.AllowAttrs("src", "alt", "loading", "referrerpolicy").OnElements("img")
		doc.Find("img").Each(func(_ int, s *goquery.Selection) {
			rawSrc, _ := s.Attr("src")
			if trusted := trustedMediaURL(rawSrc, originalURL, domains); trusted != "" {
				s.SetAttr("src", trusted)
				s.SetAttr("loading", "lazy")
				s.SetAttr("referrerpolicy", "no-referrer")
			} else {
				s.Remove()
			}
		})
	}
	if len(domains) > 0 && !isHupu {
		p.AllowElements("figure", "figcaption")
	}
	if isHupu || supportsHosted {
		p.AllowElements("video", "source")
		p.AllowAttrs("src", "poster", "controls", "preload", "playsinline").OnElements("video")
		p.AllowAttrs("src", "type").OnElements("source")
		doc.Find("video").Each(func(_ int, s *goquery.Selection) {
			if rawSrc, ok := s.Attr("src"); ok {
				if t := trustedMediaURL(rawSrc, originalURL, domains); t != "" {
					s.SetAttr("src", t)
				} else {
					s.RemoveAttr("src")
				}
			}
			if rawPoster, ok := s.Attr("poster"); ok {
				if t := trustedMediaURL(rawPoster, originalURL, domains); t != "" {
					s.SetAttr("poster", t)
				} else {
					s.RemoveAttr("poster")
				}
			}
			s.SetAttr("controls", "")
			s.SetAttr("preload", "none")
			s.SetAttr("playsinline", "")
		})
		doc.Find("source").Each(func(_ int, s *goquery.Selection) {
			rawSrc, _ := s.Attr("src")
			if t := trustedMediaURL(rawSrc, originalURL, domains); t != "" {
				s.SetAttr("src", t)
			} else {
				s.Remove()
			}
		})
	}
	if supportsHosted {
		p.AllowElements("audio")
		p.AllowAttrs("src", "controls", "preload").OnElements("audio")
		doc.Find("audio").Each(func(_ int, s *goquery.Selection) {
			rawSrc, _ := s.Attr("src")
			if t := trustedMediaURL(rawSrc, originalURL, domains); t != "" {
				s.SetAttr("src", t)
			} else {
				s.RemoveAttr("src")
			}
			s.SetAttr("controls", "")
			s.SetAttr("preload", "none")
		})
	}
	if isHunyuan {
		p.AllowAttrs("id").Matching(fnIDRe).Globally()
	}

	bodyHTML, err := doc.Find("body").Html()
	if err != nil {
		return ""
	}
	return strings.TrimSpace(p.Sanitize(bodyHTML))
}

func PlainText(rawHTML string) string {
	cleaned := scriptStyleRe.ReplaceAllString(CleanCmsTemplateTags(rawHTML), " ")
	stripped := html.UnescapeString(anyTagRe.ReplaceAllString(cleaned, " "))
	return strings.TrimSpace(spaceRunRe.ReplaceAllString(stripped, " "))
}

func EscapeMarkdown(s string) string {
	return strings.TrimSpace(mdEscapeRe.ReplaceAllString(spaceRunRe.ReplaceAllString(s, " "), `\$0`))
}

// HTMLToMarkdown converts sanitized article HTML into clean readable Markdown for /md/* and Accept: text/markdown.
func HTMLToMarkdown(sanitizedHTML string) string {
	node, err := html.Parse(strings.NewReader("<body>" + sanitizedHTML + "</body>"))
	if err != nil {
		return PlainText(sanitizedHTML)
	}
	var body *html.Node
	var find func(*html.Node)
	find = func(n *html.Node) {
		if n.Type == html.ElementNode && n.Data == "body" {
			body = n
			return
		}
		for c := n.FirstChild; c != nil && body == nil; c = c.NextSibling {
			find(c)
		}
	}
	find(node)
	if body == nil {
		return PlainText(sanitizedHTML)
	}
	var buf bytes.Buffer
	renderMD(&buf, body)
	out := strings.TrimSpace(regexp.MustCompile(`\n{3,}`).ReplaceAllString(buf.String(), "\n\n"))
	return out
}

func attrVal(n *html.Node, name string) string {
	for _, a := range n.Attr {
		if a.Key == name {
			return a.Val
		}
	}
	return ""
}

func renderMD(buf *bytes.Buffer, n *html.Node) {
	if n.Type == html.TextNode {
		buf.WriteString(n.Data)
		return
	}
	if n.Type != html.ElementNode {
		for c := n.FirstChild; c != nil; c = c.NextSibling {
			renderMD(buf, c)
		}
		return
	}
	switch n.Data {
	case "h2", "h3", "h4", "h5", "h6":
		lvl := int(n.Data[1] - '0')
		buf.WriteString("\n\n" + strings.Repeat("#", lvl) + " ")
		renderChildren(buf, n)
		buf.WriteString("\n\n")
	case "p", "div", "figure":
		buf.WriteString("\n\n")
		renderChildren(buf, n)
		buf.WriteString("\n\n")
	case "br":
		buf.WriteString("\n")
	case "hr":
		buf.WriteString("\n\n---\n\n")
	case "strong", "b":
		buf.WriteString("**")
		renderChildren(buf, n)
		buf.WriteString("**")
	case "em", "i":
		buf.WriteString("*")
		renderChildren(buf, n)
		buf.WriteString("*")
	case "code":
		if n.Parent != nil && n.Parent.Data == "pre" {
			renderChildren(buf, n)
		} else {
			buf.WriteByte('`')
			renderChildren(buf, n)
			buf.WriteByte('`')
		}
	case "pre":
		buf.WriteString("\n\n```\n")
		renderChildren(buf, n)
		buf.WriteString("\n```\n\n")
	case "blockquote":
		var inner bytes.Buffer
		renderChildren(&inner, n)
		buf.WriteString("\n\n")
		for _, ln := range strings.Split(strings.TrimSpace(inner.String()), "\n") {
			buf.WriteString("> " + ln + "\n")
		}
		buf.WriteByte('\n')
	case "li":
		buf.WriteString("- ")
		renderChildren(buf, n)
		buf.WriteByte('\n')
	case "ul", "ol":
		buf.WriteString("\n\n")
		renderChildren(buf, n)
		buf.WriteByte('\n')
	case "a":
		href := attrVal(n, "href")
		var inner bytes.Buffer
		renderChildren(&inner, n)
		txt := strings.TrimSpace(inner.String())
		if href != "" && txt != "" {
			buf.WriteString("[" + txt + "](" + href + ")")
		} else {
			buf.WriteString(txt)
		}
	case "img":
		src := attrVal(n, "src")
		alt := attrVal(n, "alt")
		if src != "" {
			buf.WriteString("![" + alt + "](" + src + ")")
		}
	default:
		renderChildren(buf, n)
	}
}

func renderChildren(buf *bytes.Buffer, n *html.Node) {
	for c := n.FirstChild; c != nil; c = c.NextSibling {
		renderMD(buf, c)
	}
}
