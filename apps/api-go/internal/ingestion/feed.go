package ingestion

import (
	"bytes"
	"encoding/json"
	"encoding/xml"
	"fmt"
	"html"
	"io"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/ljh12138164/rss-site/apps/api-go/internal/content"
	"github.com/ljh12138164/rss-site/apps/api-go/internal/shared"
)

type ParseOptions struct {
	UseUpdatedDate       bool
	TitleFromFirstStrong bool
	URLFromFirstAnchor   bool
	SkillMetadata        bool
}

var (
	imgSrcRe      = regexp.MustCompile(`(?i)<img\b[^>]*\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))`)
	strongRe      = regexp.MustCompile(`(?is)<strong\b[^>]*>([\s\S]*?)</strong>`)
	anchorHrefRe  = regexp.MustCompile(`(?i)<a\b[^>]*\bhref\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))`)
	paragraphRe   = regexp.MustCompile(`(?is)<p\b[^>]*>([\s\S]*?)</p>`)
	skillMetaRe   = regexp.MustCompile(`(?i)^(?:Installs|Source|Source type|Hourly change|Same hour yesterday):`)
	timeLayouts   = []string{
		time.RFC1123Z,
		time.RFC1123,
		time.RFC822Z,
		time.RFC822,
		time.RFC3339Nano,
		time.RFC3339,
		"Mon, 2 Jan 2006 15:04:05 -0700",
		"Mon, 2 Jan 2006 15:04:05 MST",
		"2006-01-02 15:04:05",
		"2006-01-02T15:04:05",
		"2006-01-02",
	}
)

func canonicalWebURL(raw string) string {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return ""
	}
	u, err := url.Parse(raw)
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Host == "" {
		return ""
	}
	u.Fragment = ""
	q := u.Query()
	for k := range q {
		if strings.HasPrefix(strings.ToLower(k), "utm_") {
			q.Del(k)
		}
	}
	u.RawQuery = q.Encode()
	return strings.TrimRight(u.String(), "/")
}

func canonicalSourceKey(rawGUID, itemURL string) string {
	rawGUID = strings.TrimSpace(rawGUID)
	if rawGUID == "" {
		return itemURL
	}
	u, err := url.Parse(rawGUID)
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") {
		return rawGUID
	}
	q := u.Query()
	for k := range q {
		if strings.HasPrefix(strings.ToLower(k), "utm_") {
			q.Del(k)
		}
	}
	u.RawQuery = q.Encode()
	if u.Fragment == "" {
		return strings.TrimRight(u.String(), "/")
	}
	return u.String()
}

func parseTimeValue(raw string) *time.Time {
	s := strings.TrimSpace(raw)
	if s == "" {
		return nil
	}
	for _, layout := range timeLayouts {
		if t, err := time.Parse(layout, s); err == nil {
			u := t.UTC()
			return &u
		}
	}
	return nil
}

func collectImages(baseURL string, htmls ...string) []string {
	bu, err := url.Parse(baseURL)
	if err != nil {
		return nil
	}
	var out []string
	for _, h := range htmls {
		if h == "" {
			continue
		}
		for _, m := range imgSrcRe.FindAllStringSubmatch(h, -1) {
			raw := m[1]
			if raw == "" {
				raw = m[2]
			}
			if raw == "" {
				raw = m[3]
			}
			raw = html.UnescapeString(strings.TrimSpace(raw))
			if raw == "" {
				continue
			}
			if resolved, err := bu.Parse(raw); err == nil {
				if cu := canonicalWebURL(resolved.String()); cu != "" {
					out = append(out, cu)
				}
			}
		}
	}
	return out
}

func firstStrongText(raw string) string {
	if m := strongRe.FindStringSubmatch(raw); len(m) > 1 {
		return content.PlainText(m[1])
	}
	return ""
}

func firstAnchorURL(raw, base string) string {
	if raw == "" || base == "" {
		return ""
	}
	m := anchorHrefRe.FindStringSubmatch(raw)
	if len(m) < 4 {
		return ""
	}
	href := m[1]
	if href == "" {
		href = m[2]
	}
	if href == "" {
		href = m[3]
	}
	href = html.UnescapeString(strings.TrimSpace(href))
	bu, err := url.Parse(base)
	if err != nil {
		return ""
	}
	if u, err := bu.Parse(href); err == nil {
		return canonicalWebURL(u.String())
	}
	return ""
}

func skillSummary(raw string) string {
	if raw == "" {
		return ""
	}
	var paragraphs []string
	for _, m := range paragraphRe.FindAllStringSubmatch(raw, -1) {
		if t := content.PlainText(m[1]); t != "" {
			paragraphs = append(paragraphs, t)
		}
	}
	if len(paragraphs) == 0 {
		t := content.PlainText(raw)
		return truncateRunes(t, 500)
	}
	desc := paragraphs[0]
	var meta []string
	for _, p := range paragraphs[1:] {
		if skillMetaRe.MatchString(p) {
			meta = append(meta, p)
		}
	}
	suffix := ""
	if len(meta) > 0 {
		suffix = " · " + strings.Join(meta, " · ")
	}
	limit := 500 - len([]rune(suffix))
	if limit < 0 {
		limit = 0
	}
	return truncateRunes(desc, limit) + suffix
}

func truncateRunes(s string, max int) string {
	r := []rune(s)
	if len(r) <= max {
		return s
	}
	return string(r[:max])
}

func parseSkillJSONFeed(raw string) ([]FeedItem, error) {
	var feed struct {
		Items []map[string]any `json:"items"`
	}
	if err := json.Unmarshal([]byte(raw), &feed); err != nil || feed.Items == nil {
		return nil, fmt.Errorf("invalid Skills JSON Feed")
	}
	items := make([]FeedItem, 0, len(feed.Items))
	leadRankRe := regexp.MustCompile(`^#\d+\s+`)
	for idx, item := range feed.Items {
		id, _ := item["id"].(string)
		title, _ := item["title"].(string)
		rawURL, _ := item["url"].(string)
		extra, _ := item["_extra"].(map[string]any)
		meta, _ := extra["skills"].(map[string]any)
		if meta == nil || !shared.ValidSkillID(id) || title == "" || !shared.SafeWebURL(rawURL) {
			return nil, fmt.Errorf("invalid Skills entry")
		}
		verOK := false
		if v, ok := meta["version"].(float64); ok && v == 1 {
			verOK = true
		}
		src, _ := meta["source"].(string)
		srcType, _ := meta["sourceType"].(string)
		parts := strings.Split(id, "/")
		if !verOK || (srcType != "github" && srcType != "well-known") || src == "" || id != src+"/"+parts[len(parts)-1] {
			return nil, fmt.Errorf("invalid Skills metadata")
		}
		parseCount := func(v any) *int64 {
			if f, ok := v.(float64); ok && f >= 0 && f == float64(int64(f)) {
				n := int64(f)
				return &n
			}
			return nil
		}
		var installPtr *string
		if iu, ok := meta["installUrl"].(string); ok && shared.SafeWebURL(iu) {
			installPtr = &iu
		}
		var descPtr *string
		if s, ok := item["summary"].(string); ok {
			descPtr = &s
		}
		state, _ := meta["state"].(string)
		var mdPtr, htmlPtr, hashPtr *string
		if state == "ready" {
			if t, ok := item["content_text"].(string); ok && len(t) <= 131072 {
				mdPtr = &t
			}
		}
		if mdPtr != nil {
			if h, ok := item["content_html"].(string); ok && len(h) <= 524288 {
				htmlPtr = &h
			}
		}
		if h, ok := meta["hash"].(string); ok {
			hashPtr = &h
		}
		detailState := "missing"
		if mdPtr != nil {
			detailState = "ready"
		} else if state == "missing" || state == "error" || state == "oversize" {
			detailState = state
		}
		name := leadRankRe.ReplaceAllString(title, "")
		detail := &SkillDetail{
			SkillID:       id,
			Name:          name,
			Source:        src,
			SourceType:    srcType,
			UpstreamURL:   rawURL,
			InstallURL:    installPtr,
			Description:   descPtr,
			SkillMarkdown: mdPtr,
			ContentHtml:   htmlPtr,
			TotalInstalls: parseCount(meta["totalInstalls"]),
			ContentHash:   hashPtr,
			DetailState:   detailState,
		}
		installs := parseCount(meta["installs"])
		desc := ""
		if descPtr != nil {
			desc = *descPtr
		}
		instStr := ""
		if installs != nil {
			instStr = strconv.FormatInt(*installs, 10)
		}
		summary := fmt.Sprintf("%s · Installs: %s · Source: %s · Source type: %s", desc, instStr, src, srcType)
		author := strings.Split(src, "/")[0]
		items = append(items, FeedItem{
			SourceKey:   id,
			Title:       name,
			URL:         rawURL,
			Summary:     &summary,
			ContentHTML: htmlPtr,
			Author:      &author,
			Position:    idx + 1,
			SkillDetail: detail,
		})
	}
	if len(items) == 0 {
		return nil, fmt.Errorf("skills feed is empty")
	}
	return items, nil
}

type rawEnclosure struct {
	Type string
	URL  string
}

type rawFeedEntry struct {
	title       string
	links       []struct{ rel, href, text string }
	guid        string
	description string
	content     string
	enclosures  []rawEnclosure
	authors     []string
	pubDate     string
	updated     string
}

func readInnerXML(dec *xml.Decoder, start xml.StartElement) (string, error) {
	depth := 1
	var buf bytes.Buffer
	for depth > 0 {
		tok, err := dec.RawToken()
		if err != nil {
			return "", err
		}
		switch t := tok.(type) {
		case xml.StartElement:
			depth++
			buf.WriteByte('<')
			buf.WriteString(t.Name.Local)
			for _, a := range t.Attr {
				buf.WriteByte(' ')
				buf.WriteString(a.Name.Local)
				buf.WriteString(`="`)
				buf.WriteString(html.EscapeString(a.Value))
				buf.WriteByte('"')
			}
			buf.WriteByte('>')
		case xml.EndElement:
			depth--
			if depth > 0 {
				buf.WriteString("</" + t.Name.Local + ">")
			}
		case xml.CharData:
			buf.Write(t)
		}
	}
	return strings.TrimSpace(buf.String()), nil
}

func parseXMLFeedEntries(raw string) ([]rawFeedEntry, error) {
	dec := xml.NewDecoder(strings.NewReader(raw))
	dec.Strict = false
	var entries []rawFeedEntry
	var cur *rawFeedEntry
	var inAuthor bool
	for {
		tok, err := dec.Token()
		if err == io.EOF {
			break
		}
		if err != nil {
			return nil, fmt.Errorf("signal feed returned invalid XML: %w", err)
		}
		switch t := tok.(type) {
		case xml.StartElement:
			local := strings.ToLower(t.Name.Local)
			if cur == nil && (local == "item" || local == "entry") {
				cur = &rawFeedEntry{}
				continue
			}
			if cur == nil {
				continue
			}
			switch local {
			case "title":
				s, _ := readTextOrSkip(dec)
				if cur.title == "" {
					cur.title = s
				}
			case "guid", "id":
				s, _ := readTextOrSkip(dec)
				if cur.guid == "" {
					cur.guid = s
				}
			case "link":
				var rel, href string
				for _, a := range t.Attr {
					switch strings.ToLower(a.Name.Local) {
					case "rel":
						rel = a.Value
					case "href":
						href = a.Value
					}
				}
				txt, _ := readTextOrSkip(dec)
				cur.links = append(cur.links, struct{ rel, href, text string }{rel, href, txt})
			case "description", "summary":
				s := readFeedField(dec, t)
				if cur.description == "" {
					cur.description = s
				}
			case "content", "encoded":
				s := readFeedField(dec, t)
				if t.Name.Local == "encoded" || cur.content == "" {
					cur.content = s
				}
			case "enclosure":
				var typ, u string
				for _, a := range t.Attr {
					switch strings.ToLower(a.Name.Local) {
					case "type":
						typ = a.Value
					case "url":
						u = a.Value
					}
				}
				if typ != "" && u != "" {
					cur.enclosures = append(cur.enclosures, rawEnclosure{Type: typ, URL: u})
				}
				_, _ = readTextOrSkip(dec)
			case "author":
				inAuthor = true
			case "name":
				if inAuthor {
					if s, _ := readTextOrSkip(dec); s != "" {
						cur.authors = append(cur.authors, s)
					}
				}
			case "creator":
				if s, _ := readTextOrSkip(dec); s != "" {
					cur.authors = append(cur.authors, s)
				}
			case "pubdate", "published":
				if s, _ := readTextOrSkip(dec); s != "" && cur.pubDate == "" {
					cur.pubDate = s
				}
			case "updated":
				if s, _ := readTextOrSkip(dec); s != "" && cur.updated == "" {
					cur.updated = s
				}
			}
		case xml.CharData:
			if cur != nil && inAuthor {
				if s := strings.TrimSpace(string(t)); s != "" {
					cur.authors = append(cur.authors, s)
				}
			}
		case xml.EndElement:
			local := strings.ToLower(t.Name.Local)
			if local == "author" {
				inAuthor = false
			} else if cur != nil && (local == "item" || local == "entry") {
				entries = append(entries, *cur)
				cur = nil
				inAuthor = false
			}
		}
	}
	return entries, nil
}

func readTextOrSkip(dec *xml.Decoder) (string, error) {
	depth := 1
	var b strings.Builder
	for depth > 0 {
		tok, err := dec.Token()
		if err != nil {
			return strings.TrimSpace(b.String()), err
		}
		switch t := tok.(type) {
		case xml.StartElement:
			depth++
		case xml.EndElement:
			depth--
		case xml.CharData:
			b.Write(t)
		}
	}
	return strings.TrimSpace(b.String()), nil
}

func readFeedField(dec *xml.Decoder, start xml.StartElement) string {
	isXHTML := false
	for _, a := range start.Attr {
		if strings.ToLower(a.Name.Local) == "type" && strings.EqualFold(a.Value, "xhtml") {
			isXHTML = true
		}
	}
	if isXHTML {
		s, _ := readInnerXML(dec, start)
		return s
	}
	s, _ := readTextOrSkip(dec)
	return s
}

func ParseSignalFeed(raw, sourceName string, opts ParseOptions) ([]FeedItem, error) {
	if opts.SkillMetadata && strings.HasPrefix(strings.TrimSpace(raw), "{") {
		return parseSkillJSONFeed(raw)
	}
	entries, err := parseXMLFeedEntries(raw)
	if err != nil {
		return nil, err
	}
	if len(entries) == 0 {
		return nil, fmt.Errorf("feed parser returned an empty %s feed", sourceName)
	}
	out := make([]FeedItem, 0, len(entries))
	for _, e := range entries {
		baseLink := ""
		for _, l := range e.links {
			if l.href != "" && (l.rel == "" || l.rel == "alternate") {
				baseLink = l.href
				break
			}
		}
		if baseLink == "" {
			for _, l := range e.links {
				if l.href != "" {
					baseLink = l.href
					break
				}
				if l.text != "" {
					baseLink = l.text
					break
				}
			}
		}
		title := e.title
		if opts.TitleFromFirstStrong && e.content != "" {
			if t := firstStrongText(e.content); t != "" {
				title = t
			}
		}
		title = strings.TrimSpace(html.UnescapeString(title))
		itemURL := canonicalWebURL(baseLink)
		if opts.URLFromFirstAnchor && e.content != "" {
			if u := firstAnchorURL(e.content, baseLink); u != "" {
				itemURL = u
			}
		}
		if title == "" || itemURL == "" {
			continue
		}
		rawHTML := e.content
		if rawHTML == "" {
			rawHTML = e.description
		}
		var cleanedHTML, cleanedDesc, cleanedContent string
		if rawHTML != "" {
			cleanedHTML = content.CleanFeedArticleHTML(rawHTML, itemURL)
		}
		if e.description == rawHTML {
			cleanedDesc = cleanedHTML
		} else if e.description != "" {
			cleanedDesc = content.CleanFeedArticleHTML(e.description, itemURL)
		}
		if e.content == rawHTML {
			cleanedContent = cleanedHTML
		} else if e.content != "" {
			cleanedContent = content.CleanFeedArticleHTML(e.content, itemURL)
		}
		cleanedImgs := collectImages(itemURL, cleanedDesc, cleanedContent)
		cleanedSet := make(map[string]bool, len(cleanedImgs))
		for _, img := range cleanedImgs {
			cleanedSet[img] = true
		}
		removed := map[string]bool{}
		for _, img := range collectImages(itemURL, e.description, e.content) {
			if !cleanedSet[img] {
				removed[img] = true
			}
		}
		var imageURL string
		bu, _ := url.Parse(itemURL)
		for _, enc := range e.enclosures {
			if !strings.HasPrefix(strings.ToLower(enc.Type), "image/") {
				continue
			}
			if bu != nil {
				if resolved, err := bu.Parse(enc.URL); err == nil {
					if cu := canonicalWebURL(resolved.String()); cu != "" && !removed[cu] {
						imageURL = cu
						break
					}
				}
			}
		}
		if imageURL == "" && len(cleanedImgs) > 0 {
			imageURL = cleanedImgs[0]
		}
		var summary string
		if opts.SkillMetadata {
			summary = skillSummary(e.description)
		} else {
			txt := content.PlainText(cleanedDesc)
			if txt == "" {
				txt = content.PlainText(cleanedHTML)
			}
			summary = truncateRunes(txt, 500)
		}
		var imgPtr, sumPtr, htmlPtr, authPtr *string
		if imageURL != "" {
			imgPtr = &imageURL
		}
		if summary != "" {
			sumPtr = &summary
		}
		if cleanedHTML != "" && len(cleanedHTML) <= shared.MaxArticleHTMLBytes {
			htmlPtr = &cleanedHTML
		}
		if len(e.authors) > 0 {
			a := strings.Join(e.authors, ", ")
			authPtr = &a
		}
		dateRaw := e.pubDate
		if dateRaw == "" && opts.UseUpdatedDate {
			dateRaw = e.updated
		}
		out = append(out, FeedItem{
			SourceKey:   canonicalSourceKey(e.guid, itemURL),
			Title:       title,
			URL:         itemURL,
			ImageURL:    imgPtr,
			Summary:     sumPtr,
			ContentHTML: htmlPtr,
			Author:      authPtr,
			PublishedAt: parseTimeValue(dateRaw),
			Position:    len(out) + 1,
		})
	}
	if len(out) == 0 {
		return nil, fmt.Errorf("%s feed contains no usable items", sourceName)
	}
	return out, nil
}
