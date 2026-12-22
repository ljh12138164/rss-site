package ingestion

import (
	"bytes"
	"context"
	"encoding/json"
	"log/slog"
	"net/http"
	"sort"
	"sync"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/ljh12138164/rss-site/apps/api-go/internal/httpx"
	"github.com/ljh12138164/rss-site/apps/api-go/internal/signals"
)

var secondaryRSSHubPaths = []string{
	"/github/trending/weekly/any/zh",
	"/hackernews",
	"/juejin/trending/all/weekly",
	"/ithome/ranking/24h",
	"/36kr/hot-list/24",
	"/cloudflare/blog",
	"/nvidia/developer/zh-CN?limit=20",
	"/the-decoder/news?limit=60&filter_description=%5E%5Cs*%3C",
	"/arm/blog?limit=20",
	"/chrome/blog",
	"/news/xhsxw?limit=30",
	"/thepaper/sidebar/hotNews",
	"/jiemian/lists/71",
	"/openai/news?limit=20",
	"/openai/developers/blog?limit=20",
	"/anthropic/news?limit=20",
	"/deepseek/news",
	"/qwen/blog/zh-CN",
	"/google/antigravity/blog/zh-CN",
	"/groq/blog",
	"/cohere/blog?limit=20",
	"/elevenlabs/blog",
	"/together/blog",
	"/bilibili/popular/all",
	"/coolapk/hot",
	"/wallstreetcn/hot/day",
	"/jin10/topic/343",
	"/gcores/news?limit=20",
	"/indienova/article",
}

var secondaryRSSHubURLs = func() map[string]string {
	m := make(map[string]string, len(secondaryRSSHubPaths))
	for _, p := range secondaryRSSHubPaths {
		m["https://rss.ljhboard.cn"+p] = "https://rss1.ljhboard.cn" + p
	}
	return m
}()

type PipelineOptions struct {
	Pool             *pgxpool.Pool
	RSSHubBaseURL    string
	WebAppURL        string
	RevalidateSecret string
	HTTPClient       *http.Client
	OnRevalidate     func(ctx context.Context, section, source string, events, skills []string, batchID string) (bool, error)
}

type PipelineResult struct {
	Source      string   `json:"source"`
	BatchID     string   `json:"batchId"`
	ItemCount   int      `json:"itemCount"`
	Changed     bool     `json:"changed"`
	Events      []string `json:"events"`
	Publication string   `json:"publication"`
}

func RunPipeline(ctx context.Context, src signals.Source, opts PipelineOptions) (PipelineResult, error) {
	now := time.Now().UTC()
	batchID := httpx.NewUUID()
	cli := opts.HTTPClient
	if cli == nil {
		cli = http.DefaultClient
	}
	timeout := 30 * time.Second
	if src.Section == "skills" {
		timeout = 90 * time.Second
	}
	parseOpts := ParseOptions{
		UseUpdatedDate:       src.Section != "news",
		TitleFromFirstStrong: src.TitleFromFirstStrong,
		URLFromFirstAnchor:   src.URLFromFirstAnchor,
		SkillMetadata:        src.SkillMetadata,
	}

	var candidates []FeedItem
	var fetchErr error

	if src.ID == "stcn" {
		raw, err := FetchStcnFeed(ctx, cli)
		if err != nil {
			fetchErr = err
		} else {
			candidates, fetchErr = ParseSignalFeed(raw, src.Name, parseOpts)
		}
	} else {
		feedURLs := signals.ResolveFeedURLs(src, opts.RSSHubBaseURL)
		type res struct {
			items []FeedItem
			err   error
		}
		results := make([]res, len(feedURLs))
		var wg sync.WaitGroup
		for i, u := range feedURLs {
			wg.Add(1)
			go func(idx int, primary string) {
				defer wg.Done()
				if secondary, ok := secondaryRSSHubURLs[primary]; ok {
					raw, err := FetchSignalFeed(ctx, cli, secondary, timeout, MaxFeedBytes)
					if err == nil {
						if items, perr := ParseSignalFeed(raw, src.Name, parseOpts); perr == nil {
							results[idx] = res{items: items}
							return
						}
					}
				}
				raw, err := FetchSignalFeed(ctx, cli, primary, timeout, MaxFeedBytes)
				if err != nil {
					results[idx] = res{err: err}
					return
				}
				items, perr := ParseSignalFeed(raw, src.Name, parseOpts)
				results[idx] = res{items: items, err: perr}
			}(i, u)
		}
		wg.Wait()
		for _, r := range results {
			if r.err != nil {
				fetchErr = r.err
				break
			}
			candidates = append(candidates, r.items...)
		}
	}

	if fetchErr != nil {
		_ = RecordFailure(ctx, opts.Pool, src.ID, batchID, now, now, fetchErr.Error())
		return PipelineResult{}, fetchErr
	}

	var items []FeedItem
	if len(src.Feeds) > 0 {
		merged := make(map[string]FeedItem, len(candidates))
		for _, it := range candidates {
			existing, ok := merged[it.URL]
			newLen := 0
			if it.ContentHTML != nil {
				newLen = len(*it.ContentHTML)
			}
			oldLen := 0
			if existing.ContentHTML != nil {
				oldLen = len(*existing.ContentHTML)
			}
			if !ok || newLen > oldLen {
				it.SourceKey = it.URL
				merged[it.URL] = it
			}
		}
		items = make([]FeedItem, 0, len(merged))
		for _, it := range merged {
			items = append(items, it)
		}
		sort.SliceStable(items, func(i, j int) bool {
			var ti, tj int64
			if items[i].PublishedAt != nil {
				ti = items[i].PublishedAt.UnixMilli()
			}
			if items[j].PublishedAt != nil {
				tj = items[j].PublishedAt.UnixMilli()
			}
			return ti > tj
		})
	} else {
		items = candidates
	}

	if src.ItemLimit > 0 && len(items) > src.ItemLimit {
		items = items[:src.ItemLimit]
	}
	cst := time.FixedZone("CST", 8*3600)
	local := now.In(cst)
	midnight := time.Date(local.Year(), local.Month(), local.Day(), 0, 0, 0, 0, cst).UTC()
	for i := range items {
		items[i].Position = i + 1
		if src.Section == "news" && items[i].PublishedAt == nil {
			t := midnight
			items[i].PublishedAt = &t
		}
	}

	change, err := ReplaceRanking(ctx, opts.Pool, src.ID, src.Section, batchID, now, now, items)
	if err != nil {
		_ = RecordFailure(ctx, opts.Pool, src.ID, batchID, now, now, err.Error())
		return PipelineResult{}, err
	}

	pubStatus := "unchanged"
	if change.Changed {
		if opts.OnRevalidate != nil {
			ok, err := opts.OnRevalidate(ctx, src.Section, src.ID, change.Events, change.Skills, batchID)
			if err != nil || !ok {
				pubStatus = "failed"
			} else {
				pubStatus = "revalidated"
			}
		} else {
			pubStatus = publishSourceUpdateHTTP(ctx, cli, src, change, batchID, opts.WebAppURL, opts.RevalidateSecret)
		}
	}

	events := change.Events
	if events == nil {
		events = []string{}
	}
	out := PipelineResult{
		Source:      src.ID,
		BatchID:     batchID,
		ItemCount:   len(items),
		Changed:     change.Changed,
		Events:      events,
		Publication: pubStatus,
	}
	slog.Info("ingestion completed", "source", out.Source, "batchId", out.BatchID, "itemCount", out.ItemCount, "changed", out.Changed, "publication", out.Publication)
	return out, nil
}

func publishSourceUpdateHTTP(ctx context.Context, cli *http.Client, src signals.Source, change StoreChange, batchID, webAppURL, secret string) string {
	if webAppURL == "" && secret == "" {
		return "disabled"
	}
	if webAppURL == "" || secret == "" {
		return "failed"
	}
	maxLen := len(change.Events)
	if len(change.Skills) > maxLen {
		maxLen = len(change.Skills)
	}
	if maxLen == 0 {
		maxLen = 1
	}
	for offset := 0; offset < maxLen; offset += 100 {
		payload := map[string]any{"batchId": batchID}
		if offset == 0 {
			payload["section"] = src.Section
			payload["source"] = src.ID
		}
		end := offset + 100
		if offset < len(change.Events) {
			e := end
			if e > len(change.Events) {
				e = len(change.Events)
			}
			payload["events"] = change.Events[offset:e]
		} else {
			payload["events"] = []string{}
		}
		if len(change.Skills) > 0 && offset < len(change.Skills) {
			e := end
			if e > len(change.Skills) {
				e = len(change.Skills)
			}
			payload["skills"] = change.Skills[offset:e]
		}
		body, _ := httpx.MarshalNoEscape(payload)
		delivered := false
		for attempt := 0; attempt < 3; attempt++ {
			reqCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
			req, err := http.NewRequestWithContext(reqCtx, http.MethodPost, webAppURL+"/api/revalidate", bytes.NewReader(body))
			if err != nil {
				cancel()
				return "failed"
			}
			req.Header.Set("Authorization", "Bearer "+secret)
			req.Header.Set("Content-Type", "application/json")
			resp, err := cli.Do(req)
			if err == nil {
				if resp.StatusCode >= 200 && resp.StatusCode < 300 {
					var res struct {
						Revalidated bool `json:"revalidated"`
					}
					_ = json.NewDecoder(resp.Body).Decode(&res)
					_ = resp.Body.Close()
					cancel()
					if res.Revalidated {
						delivered = true
						break
					}
				} else {
					code := resp.StatusCode
					_ = resp.Body.Close()
					cancel()
					if code < 500 && code != 429 {
						return "failed"
					}
				}
			} else {
				cancel()
			}
			if attempt < 2 {
				time.Sleep(time.Duration(100*(attempt+1)) * time.Millisecond)
			}
		}
		if !delivered {
			return "failed"
		}
	}
	return "revalidated"
}
