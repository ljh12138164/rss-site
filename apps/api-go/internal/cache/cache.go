package cache

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"sync"
	"time"

	"github.com/ljh12138164/rss-site/apps/api-go/internal/config"
	"github.com/ljh12138164/rss-site/apps/api-go/internal/httpx"
	"github.com/ljh12138164/rss-site/apps/api-go/internal/shared"
	"github.com/ljh12138164/rss-site/apps/api-go/internal/signals"
	"github.com/redis/go-redis/v9"
)

const ResultCacheTTL = 30 * 24 * time.Hour

const (
	luaReadList = `
local generation = redis.call('GET', KEYS[1])
if not generation then
  generation = ARGV[1]
  redis.call('SET', KEYS[1], generation)
  redis.call('DEL', KEYS[2])
end
redis.call('PERSIST', KEYS[1])
redis.call('PERSIST', KEYS[2])
return {generation, redis.call('GET', KEYS[2]) or ''}
`
	luaWriteList = `
if redis.call('GET', KEYS[1]) ~= ARGV[1] then return 0 end
redis.call('SET', KEYS[2], ARGV[2])
return 1
`
	luaInvalidateLists = `
for i = 1, #KEYS, 2 do
  redis.call('SET', KEYS[i], ARGV[1])
  redis.call('DEL', KEYS[i + 1])
end
return 1
`
)

var (
	hexZoneRe     = regexp.MustCompile(`(?i)^[a-f0-9]{32}$`)
	indexNowKeyRe = regexp.MustCompile(`^[a-zA-Z0-9-]{8,128}$`)
	baiduTokRe    = regexp.MustCompile(`^[a-zA-Z0-9_-]{8,128}$`)
)

type Store struct {
	redisURL string
	mu       sync.Mutex
	client   *redis.Client
	cfg      config.Config
	httpCli  *http.Client
}

func NewStore(cfg config.Config) *Store {
	return &Store{
		redisURL: strings.TrimSpace(cfg.RedisURL),
		cfg:      cfg,
		httpCli: &http.Client{
			Timeout: 10 * time.Second,
			CheckRedirect: func(*http.Request, []*http.Request) error {
				return http.ErrUseLastResponse
			},
		},
	}
}

func (s *Store) getClient() *redis.Client {
	if s.redisURL == "" {
		return nil
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.client != nil {
		return s.client
	}
	opts, err := redis.ParseURL(s.redisURL)
	if err != nil {
		return nil
	}
	opts.DialTimeout = 500 * time.Millisecond
	opts.ReadTimeout = 500 * time.Millisecond
	opts.WriteTimeout = 500 * time.Millisecond
	opts.MaxRetries = 0
	opts.DisableIndentity = true
	s.client = redis.NewClient(opts)
	return s.client
}

func (s *Store) discard(broken *redis.Client) {
	s.mu.Lock()
	if s.client == broken {
		s.client = nil
	}
	s.mu.Unlock()
	if broken != nil {
		_ = broken.Close()
	}
}

func (s *Store) Ping(ctx context.Context) error {
	c := s.getClient()
	if c == nil {
		return nil
	}
	opCtx, cancel := context.WithTimeout(ctx, 500*time.Millisecond)
	defer cancel()
	return c.Ping(opCtx).Err()
}

func (s *Store) Close() {
	s.mu.Lock()
	c := s.client
	s.client = nil
	s.mu.Unlock()
	if c != nil {
		_ = c.Close()
	}
}

func ResultCacheKey(namespace, version string, input any) string {
	raw, _ := httpx.MarshalNoEscape(input)
	return "rss-site:" + namespace + ":" + version + ":" + shared.SHA256Hex(raw)
}

func (s *Store) GetString(ctx context.Context, key string) (string, bool) {
	c := s.getClient()
	if c == nil {
		return "", false
	}
	opCtx, cancel := context.WithTimeout(ctx, 500*time.Millisecond)
	defer cancel()
	val, err := c.Get(opCtx, key).Result()
	if err != nil {
		if err != redis.Nil {
			s.discard(c)
		}
		return "", false
	}
	return val, true
}

func (s *Store) SetString(ctx context.Context, key, val string, ttl time.Duration) {
	c := s.getClient()
	if c == nil {
		return
	}
	opCtx, cancel := context.WithTimeout(ctx, 500*time.Millisecond)
	defer cancel()
	if err := c.Set(opCtx, key, val, ttl).Err(); err != nil {
		s.discard(c)
	}
}

func (s *Store) GetJSON(ctx context.Context, key string, dst any) bool {
	raw, ok := s.GetString(ctx, key)
	if !ok {
		return false
	}
	return json.Unmarshal([]byte(raw), dst) == nil
}

func (s *Store) SetJSON(ctx context.Context, key string, val any, ttl time.Duration) {
	raw, err := httpx.MarshalNoEscape(val)
	if err != nil {
		return
	}
	s.SetString(ctx, key, string(raw), ttl)
}

func (s *Store) Del(ctx context.Context, keys ...string) bool {
	if len(keys) == 0 || s.redisURL == "" {
		return true
	}
	c := s.getClient()
	if c == nil {
		return false
	}
	opCtx, cancel := context.WithTimeout(ctx, 500*time.Millisecond)
	defer cancel()
	if err := c.Del(opCtx, keys...).Err(); err != nil {
		s.discard(c)
		return false
	}
	return true
}

func ListCacheKeys(scope string) (genKey, dataKey string) {
	base := "rss-site:lists:v1:" + scope
	return base + ":generation", base + ":data"
}

func (s *Store) ReadListRaw(ctx context.Context, scope string) (generation string, raw string, ok bool) {
	c := s.getClient()
	if c == nil {
		return "", "", false
	}
	genKey, dataKey := ListCacheKeys(scope)
	opCtx, cancel := context.WithTimeout(ctx, 500*time.Millisecond)
	defer cancel()
	res, err := c.Eval(opCtx, luaReadList, []string{genKey, dataKey}, httpx.NewUUID()).Slice()
	if err != nil || len(res) != 2 {
		s.discard(c)
		return "", "", false
	}
	g, _ := res[0].(string)
	d, _ := res[1].(string)
	return g, d, true
}

func (s *Store) WriteListRaw(ctx context.Context, scope, generation, raw string) (int64, bool) {
	c := s.getClient()
	if c == nil {
		return 0, false
	}
	genKey, dataKey := ListCacheKeys(scope)
	opCtx, cancel := context.WithTimeout(ctx, 500*time.Millisecond)
	defer cancel()
	n, err := c.Eval(opCtx, luaWriteList, []string{genKey, dataKey}, generation, raw).Int64()
	if err != nil {
		s.discard(c)
		return 0, false
	}
	return n, true
}

func (s *Store) InvalidateListCaches(ctx context.Context, scopes []string) bool {
	if len(scopes) == 0 || s.redisURL == "" {
		return true
	}
	seen := map[string]struct{}{}
	keys := make([]string, 0, len(scopes)*2)
	for _, sc := range scopes {
		if _, dup := seen[sc]; dup {
			continue
		}
		seen[sc] = struct{}{}
		g, d := ListCacheKeys(sc)
		keys = append(keys, g, d)
	}
	c := s.getClient()
	if c == nil {
		return false
	}
	opCtx, cancel := context.WithTimeout(ctx, 500*time.Millisecond)
	defer cancel()
	res, err := c.Eval(opCtx, luaInvalidateLists, keys, httpx.NewUUID()).Int64()
	if err != nil {
		s.discard(c)
		return false
	}
	return res == 1
}

func (s *Store) InvalidateDailyCache(ctx context.Context) bool {
	if s.redisURL == "" {
		return true
	}
	c := s.getClient()
	if c == nil {
		return false
	}
	opCtx, cancel := context.WithTimeout(ctx, 500*time.Millisecond)
	defer cancel()
	if err := c.Set(opCtx, "rss-site:daily:v1:generation", httpx.NewUUID(), 0).Err(); err != nil {
		s.discard(c)
		return false
	}
	return true
}

func (s *Store) ReadDailyRaw(ctx context.Context, key string) (generation string, raw string, ok bool) {
	c := s.getClient()
	if c == nil {
		return "", "", false
	}
	dataKey := "rss-site:daily:v1:" + key
	opCtx, cancel := context.WithTimeout(ctx, 500*time.Millisecond)
	defer cancel()
	res, err := c.Eval(opCtx, `
local generation = redis.call('GET', KEYS[1])
if not generation then
  generation = ARGV[1]
  redis.call('SET', KEYS[1], generation)
end
return {generation, redis.call('GET', KEYS[2]) or ''}
`, []string{"rss-site:daily:v1:generation", dataKey}, httpx.NewUUID()).Slice()
	if err != nil || len(res) != 2 {
		s.discard(c)
		return "", "", false
	}
	g, _ := res[0].(string)
	d, _ := res[1].(string)
	return g, d, true
}

func (s *Store) WriteDailyRaw(ctx context.Context, key, generation, raw string, ttlSeconds int) (int64, bool) {
	c := s.getClient()
	if c == nil {
		return 0, false
	}
	dataKey := "rss-site:daily:v1:" + key
	opCtx, cancel := context.WithTimeout(ctx, 500*time.Millisecond)
	defer cancel()
	n, err := c.Eval(opCtx, `
if redis.call('GET', KEYS[1]) ~= ARGV[1] then return 0 end
redis.call('SET', KEYS[2], ARGV[2], 'EX', ARGV[3])
return 1
`, []string{"rss-site:daily:v1:generation", dataKey}, generation, raw, ttlSeconds).Int64()
	if err != nil {
		s.discard(c)
		return 0, false
	}
	return n, true
}

func (s *Store) InvalidateSitemapCache(ctx context.Context) bool {
	c := s.getClient()
	if c == nil {
		return true
	}
	opCtx, cancel := context.WithTimeout(ctx, 2*time.Second)
	defer cancel()
	var keys []string
	iter := c.Scan(opCtx, 0, "rss-site:sitemap:v1:*", 100).Iterator()
	for iter.Next(opCtx) {
		keys = append(keys, iter.Val())
	}
	if len(keys) == 0 {
		return true
	}
	return c.Del(opCtx, keys...).Err() == nil
}

type RevalidationScope struct {
	Section         string
	Source          string
	EventSlugs      []string
	SkillIDs        []string
	DailyReportDate string
	Home            bool
}

func AffectedListScopes(sc RevalidationScope) []string {
	if sc.Section == "/skills" {
		return []string{"skills"}
	}
	if sc.Source == "" {
		return nil
	}
	src, ok := signals.FindSource(sc.Source)
	if !ok || sc.Section != "/"+src.Section {
		return nil
	}
	if sc.Source == "github" {
		return []string{"source:github"}
	}
	return []string{"source:" + sc.Source, "section:" + src.Section}
}

func ResolveRevalidationPaths(sc RevalidationScope) ([]string, error) {
	if sc.Home {
		return []string{"/"}, nil
	}
	if sc.DailyReportDate != "" {
		if !shared.IsReportDate(sc.DailyReportDate) {
			return nil, fmt.Errorf("invalid daily report date")
		}
		return []string{"/", "/daily", "/daily/" + sc.DailyReportDate, "/feeds/daily.xml", "/sitemap.xml", "/sitemap/shard-0.xml"}, nil
	}
	paths := []string{"/", "/latest", "/sitemap.xml", "/sitemap/shard-0.xml"}
	if sc.Source == "github" {
		paths = append(paths, "/github")
	} else if sc.Section == "/skills" {
		paths = append(paths, "/skills")
	} else if sc.Section != "" {
		paths = append(paths, sc.Section)
		if sc.Source != "" {
			paths = append(paths, sc.Section+"/"+sc.Source)
		}
	}
	for _, slug := range sc.EventSlugs {
		if !shared.ValidEventSlug(slug) {
			return nil, fmt.Errorf("invalid event slug")
		}
		paths = append(paths, "/ai/events/"+slug)
	}
	for _, id := range sc.SkillIDs {
		p := shared.SkillPath(id)
		if p == "" {
			return nil, fmt.Errorf("invalid skill id")
		}
		paths = append(paths, p)
	}
	if sc.Section == "/ai" || len(sc.EventSlugs) > 0 {
		paths = append(paths, "/ai/events")
	}
	return dedupe(paths), nil
}

func dedupe(in []string) []string {
	seen := make(map[string]struct{}, len(in))
	out := make([]string, 0, len(in))
	for _, v := range in {
		if _, dup := seen[v]; dup {
			continue
		}
		seen[v] = struct{}{}
		out = append(out, v)
	}
	return out
}

type StepResult struct {
	Status     string `json:"status"`
	HTTPStatus int    `json:"httpStatus,omitempty"`
	Attempts   int    `json:"attempts,omitempty"`
}

type PublicationResult struct {
	Cloudflare StepResult `json:"cloudflare"`
	Prewarm    StepResult `json:"prewarm"`
	IndexNow   StepResult `json:"indexnow"`
	Baidu      StepResult `json:"baidu"`
}

func (s *Store) PublishContent(ctx context.Context, paths []string, publicationID string) PublicationResult {
	tok := s.cfg.CloudflareAPIToken
	zone := s.cfg.CloudflareZoneID
	res := PublicationResult{
		Cloudflare: StepResult{Status: "disabled"},
		Prewarm:    StepResult{Status: "skipped"},
		IndexNow:   StepResult{Status: "disabled"},
		Baidu:      StepResult{Status: "disabled"},
	}
	if tok != "" || zone != "" {
		res.Cloudflare.Status = "failed"
	}
	if s.cfg.IndexNowKey != "" {
		res.IndexNow.Status = "failed"
	}
	if s.cfg.BaiduPushToken != "" {
		res.Baidu.Status = "failed"
	}
	if len(paths) == 0 || (tok == "" && zone == "" && s.cfg.IndexNowKey == "" && s.cfg.BaiduPushToken == "") {
		return res
	}
	if err := config.ValidateHTTPSOrigin(s.cfg.SiteOrigin()); err != nil {
		return res
	}
	urls := make([]string, 0, len(paths))
	for _, p := range dedupe(paths) {
		urls = append(urls, s.cfg.PublicSiteURL(p))
	}

	deadlineCtx, cancel := context.WithTimeout(ctx, 25*time.Second)
	defer cancel()

	// Cloudflare Purge supports 100 URLs per batch on Free/Pro/Business (up from legacy 30).
	if tok != "" && hexZoneRe.MatchString(zone) {
		cfOK := true
		for offset := 0; offset < len(urls); offset += 100 {
			end := offset + 100
			if end > len(urls) {
				end = len(urls)
			}
			body, _ := httpx.MarshalNoEscape(map[string]any{"files": urls[offset:end]})
			reqCtx, reqCancel := context.WithTimeout(deadlineCtx, 5*time.Second)
			req, _ := http.NewRequestWithContext(reqCtx, http.MethodPost,
				"https://api.cloudflare.com/client/v4/zones/"+zone+"/purge_cache", bytes.NewReader(body))
			req.Header.Set("Authorization", "Bearer "+tok)
			req.Header.Set("Content-Type", "application/json")
			resp, err := s.httpCli.Do(req)
			if err != nil {
				reqCancel()
				cfOK = false
				break
			}
			res.Cloudflare.HTTPStatus = resp.StatusCode
			var cfResp struct {
				Success bool `json:"success"`
			}
			_ = json.NewDecoder(io.LimitReader(resp.Body, 16384)).Decode(&cfResp)
			_ = resp.Body.Close()
			reqCancel()
			if resp.StatusCode < 200 || resp.StatusCode >= 300 || !cfResp.Success {
				cfOK = false
				break
			}
		}
		if cfOK {
			res.Cloudflare.Status = "succeeded"
			res.Prewarm.Status = "succeeded"
			warmed := 0
			for _, u := range urls {
				if strings.HasSuffix(u, "/latest") {
					continue
				}
				if warmed >= 5 {
					break
				}
				warmed++
				reqCtx, reqCancel := context.WithTimeout(deadlineCtx, 3*time.Second)
				req, _ := http.NewRequestWithContext(reqCtx, http.MethodGet, u, nil)
				req.Header.Set("Accept", "text/html, application/xml")
				resp, err := s.httpCli.Do(req)
				if err != nil {
					res.Prewarm.Status = "failed"
					reqCancel()
					continue
				}
				_, _ = io.Copy(io.Discard, io.LimitReader(resp.Body, 4096))
				_ = resp.Body.Close()
				reqCancel()
				if resp.StatusCode >= 400 && resp.StatusCode != 404 && resp.StatusCode != 410 {
					res.Prewarm.Status = "failed"
				}
			}
		}
	}

	if res.Cloudflare.Status == "failed" {
		if s.cfg.IndexNowKey != "" {
			res.IndexNow.Status = "skipped"
		}
		if s.cfg.BaiduPushToken != "" {
			res.Baidu.Status = "skipped"
		}
	} else {
		if indexNowKeyRe.MatchString(s.cfg.IndexNowKey) {
			indexable := make([]string, 0, len(urls))
			for _, rawURL := range urls {
				pu, err := url.Parse(rawURL)
				if err != nil {
					continue
				}
				p := pu.Path
				if p == "/feeds/daily.xml" || p == "/sitemap.xml" || p == "/sitemap/shard-0.xml" || p == "/latest" {
					continue
				}
				parts := strings.Split(p, "/")
				if len(parts) == 4 && !signals.CanIndexArticleSource(parts[2]) {
					continue
				}
				indexable = append(indexable, rawURL)
			}
			if len(indexable) > 0 {
				origin := s.cfg.SiteOrigin()
				ou, _ := url.Parse(origin)
				payload, _ := httpx.MarshalNoEscape(map[string]any{
					"host":        ou.Host,
					"key":         s.cfg.IndexNowKey,
					"keyLocation": origin + "/indexnow.txt",
					"urlList":     indexable,
				})
				for attempt := 1; attempt <= 3; attempt++ {
					res.IndexNow.Attempts = attempt
					reqCtx, reqCancel := context.WithTimeout(deadlineCtx, 4*time.Second)
					req, _ := http.NewRequestWithContext(reqCtx, http.MethodPost, "https://api.indexnow.org/indexnow", bytes.NewReader(payload))
					req.Header.Set("Content-Type", "application/json; charset=utf-8")
					resp, err := s.httpCli.Do(req)
					retry := false
					if err != nil {
						retry = true
					} else {
						res.IndexNow.HTTPStatus = resp.StatusCode
						_, _ = io.Copy(io.Discard, io.LimitReader(resp.Body, 4096))
						_ = resp.Body.Close()
						if resp.StatusCode == 200 || resp.StatusCode == 202 {
							res.IndexNow.Status = "succeeded"
							reqCancel()
							break
						}
						retry = resp.StatusCode == 429 || resp.StatusCode >= 500
					}
					reqCancel()
					if !retry || attempt == 3 || deadlineCtx.Err() != nil {
						break
					}
					time.Sleep(time.Duration(attempt*250) * time.Millisecond)
				}
			}
		}

		if baiduTokRe.MatchString(s.cfg.BaiduPushToken) {
			var baiduURLs []string
			for _, rawURL := range urls {
				pu, err := url.Parse(rawURL)
				if err != nil {
					continue
				}
				p := pu.Path
				if p == "/leaderboard" || (strings.HasPrefix(p, "/leaderboard/") && shared.IsLeaderboardSlug(p[13:])) || (strings.HasPrefix(p, "/daily/") && shared.IsReportDate(p[7:])) {
					baiduURLs = append(baiduURLs, rawURL)
				}
			}
			if len(baiduURLs) == 0 {
				res.Baidu.Status = "skipped"
			} else {
				endpoint := "http://data.zz.baidu.com/urls?site=" + s.cfg.SiteOrigin() + "&token=" + url.QueryEscape(s.cfg.BaiduPushToken)
				body := []byte(strings.Join(baiduURLs, "\n"))
				for attempt := 1; attempt <= 2; attempt++ {
					res.Baidu.Attempts = attempt
					reqCtx, reqCancel := context.WithTimeout(deadlineCtx, 4*time.Second)
					req, _ := http.NewRequestWithContext(reqCtx, http.MethodPost, endpoint, bytes.NewReader(body))
					req.Header.Set("Content-Type", "text/plain; charset=utf-8")
					resp, err := s.httpCli.Do(req)
					retry := false
					if err != nil {
						retry = true
					} else {
						res.Baidu.HTTPStatus = resp.StatusCode
						raw, _ := io.ReadAll(io.LimitReader(resp.Body, 4096))
						_ = resp.Body.Close()
						if resp.StatusCode == 200 {
							res.Baidu.Status = "succeeded"
							reqCancel()
							break
						}
						if resp.StatusCode == 400 && strings.Contains(strings.ToLower(string(raw)), "over quota") {
							res.Baidu.Status = "skipped"
							reqCancel()
							break
						}
						retry = resp.StatusCode == 429 || resp.StatusCode >= 500
					}
					reqCancel()
					if !retry || attempt == 2 || deadlineCtx.Err() != nil {
						break
					}
					time.Sleep(time.Duration(attempt*250) * time.Millisecond)
				}
			}
		}
	}

	slog.Info("content published", "publicationId", publicationID, "urlCount", len(urls),
		"cf", res.Cloudflare.Status, "indexnow", res.IndexNow.Status, "baidu", res.Baidu.Status)
	return res
}

func (s *Store) IndexNowKey() string {
	if indexNowKeyRe.MatchString(s.cfg.IndexNowKey) {
		return s.cfg.IndexNowKey
	}
	return ""
}
