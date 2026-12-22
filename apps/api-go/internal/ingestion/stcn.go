package ingestion

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"sync"
	"time"

	"github.com/PuerkitoBio/goquery"
	"github.com/ljh12138164/rss-site/apps/api-go/internal/httpx"
)

const (
	stcnOrigin  = "https://www.stcn.com"
	stcnListURL = stcnOrigin + "/article/list/yw.html"
)

var (
	stcnDetailPathRe = regexp.MustCompile(`^/article/detail/\d+\.html$`)
	stcnTimeRe       = regexp.MustCompile(`^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(?::\d{2})?$`)
	stcnCST          = time.FixedZone("CST", 8*3600)
)

func fetchStcnPage(ctx context.Context, client *http.Client, rawURL string) (string, error) {
	body, err := FetchSignalFeed(ctx, client, rawURL, 10*time.Second, MaxFeedBytes)
	if err == nil {
		return body, nil
	}
	if errors.Is(err, context.DeadlineExceeded) {
		return FetchSignalFeed(ctx, client, rawURL, 10*time.Second, MaxFeedBytes)
	}
	return "", err
}

func FetchStcnFeed(ctx context.Context, client *http.Client) (string, error) {
	listHTML, err := fetchStcnPage(ctx, client, stcnListURL)
	if err != nil {
		return "", err
	}
	doc, err := goquery.NewDocumentFromReader(strings.NewReader(listHTML))
	if err != nil {
		return "", err
	}
	originURL, _ := url.Parse(stcnOrigin)
	seen := map[string]struct{}{}
	links := make([]string, 0, 30)
	doc.Find("ul.infinite-list li div.tt a").Each(func(_ int, s *goquery.Selection) {
		if len(links) >= 30 {
			return
		}
		href, _ := s.Attr("href")
		u, err := originURL.Parse(href)
		if err != nil || u.Scheme+"://"+u.Host != stcnOrigin || !stcnDetailPathRe.MatchString(u.Path) {
			return
		}
		full := u.String()
		if _, dup := seen[full]; dup {
			return
		}
		seen[full] = struct{}{}
		links = append(links, full)
	})
	if len(links) == 0 {
		return "", fmt.Errorf("STCN article list is empty or has changed")
	}

	type stcnItem struct {
		title   string
		link    string
		pubDate string
		author  string
		html    string
		err     error
	}
	results := make([]stcnItem, len(links))
	// Keep concurrency at 3 to match the original fetcher's upstream pressure.
	for offset := 0; offset < len(links); offset += 3 {
		end := offset + 3
		if end > len(links) {
			end = len(links)
		}
		var wg sync.WaitGroup
		for i := offset; i < end; i++ {
			wg.Add(1)
			go func(idx int, link string) {
				defer wg.Done()
				pageHTML, err := fetchStcnPage(ctx, client, link)
				if err != nil {
					results[idx].err = err
					return
				}
				d, err := goquery.NewDocumentFromReader(strings.NewReader(pageHTML))
				if err != nil {
					results[idx].err = err
					return
				}
				title := strings.TrimSpace(d.Find("div.detail-title").Text())
				content := d.Find("div.detail-content").First()
				if title == "" || strings.TrimSpace(content.Text()) == "" {
					results[idx].err = fmt.Errorf("STCN article content is missing")
					return
				}
				content.Find("script, style").Remove()
				base, _ := url.Parse(link)
				content.Find("img").Each(func(_ int, img *goquery.Selection) {
					src, _ := img.Attr("src")
					if src == "" {
						src, _ = img.Attr("data-src")
					}
					if src != "" && base != nil {
						if resolved, err := base.Parse(src); err == nil {
							img.SetAttr("src", resolved.String())
						}
					}
				})
				var pubDate, author string
				d.Find("div.detail-info span").Each(func(_ int, span *goquery.Selection) {
					v := strings.TrimSpace(span.Text())
					if pubDate == "" && stcnTimeRe.MatchString(v) {
						layout := "2006-01-02 15:04"
						if len(v) == 19 {
							layout = "2006-01-02 15:04:05"
						}
						if t, err := time.ParseInLocation(layout, v, stcnCST); err == nil {
							pubDate = t.UTC().Format(http.TimeFormat)
						}
					}
					if author == "" && strings.HasPrefix(v, "作者：") {
						author = strings.TrimPrefix(v, "作者：")
					}
				})
				bodyHTML, _ := content.Html()
				results[idx] = stcnItem{
					title:   title,
					link:    link,
					pubDate: pubDate,
					author:  author,
					html:    bodyHTML,
				}
			}(i, links[i])
		}
		wg.Wait()
	}

	var b strings.Builder
	b.WriteString(`<?xml version="1.0" encoding="UTF-8"?>`)
	b.WriteString(`<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/"><channel>`)
	b.WriteString(`<title>证券时报要闻</title><link>` + httpx.EscapeXML(stcnListURL) + `</link>`)
	for _, it := range results {
		if it.err != nil {
			return "", it.err
		}
		b.WriteString(`<item>`)
		b.WriteString(`<title>` + httpx.EscapeXML(it.title) + `</title>`)
		b.WriteString(`<link>` + httpx.EscapeXML(it.link) + `</link>`)
		b.WriteString(`<guid>` + httpx.EscapeXML(it.link) + `</guid>`)
		if it.pubDate != "" {
			b.WriteString(`<pubDate>` + httpx.EscapeXML(it.pubDate) + `</pubDate>`)
		}
		if it.author != "" {
			b.WriteString(`<author>` + httpx.EscapeXML(it.author) + `</author>`)
		}
		cdata := strings.ReplaceAll(it.html, "]]>", "]]]]><![CDATA[>")
		b.WriteString(`<content:encoded><![CDATA[` + cdata + `]]></content:encoded>`)
		b.WriteString(`</item>`)
	}
	b.WriteString(`</channel></rss>`)
	return b.String(), nil
}
