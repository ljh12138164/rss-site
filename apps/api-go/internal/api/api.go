package api

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"time"
	"unicode"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/ljh12138164/rss-site/apps/api-go/internal/cache"
	"github.com/ljh12138164/rss-site/apps/api-go/internal/config"
	"github.com/ljh12138164/rss-site/apps/api-go/internal/content"
	"github.com/ljh12138164/rss-site/apps/api-go/internal/cron"
	"github.com/ljh12138164/rss-site/apps/api-go/internal/httpx"
	"github.com/ljh12138164/rss-site/apps/api-go/internal/imgproxy"
	"github.com/ljh12138164/rss-site/apps/api-go/internal/shared"
	"github.com/ljh12138164/rss-site/apps/api-go/internal/signals"
)

const (
	articlePageSize = 30
	searchPageSize  = 20
)

var (
	likeEscapeRe = regexp.MustCompile(`[\\%_]`)
	isoDateRe    = regexp.MustCompile(`^\d{4}-\d{2}-\d{2}T[\d:.]+(?:Z|[+-]\d{2}:\d{2})$`)
)

type Service struct {
	pool    *pgxpool.Pool
	cache   *cache.Store
	cfg     config.Config
	cron    *cron.Service
	httpCli *http.Client
}

func NewService(pool *pgxpool.Pool, store *cache.Store, cfg config.Config, cronSvc *cron.Service) *Service {
	return &Service{
		pool:    pool,
		cache:   store,
		cfg:     cfg,
		cron:    cronSvc,
		httpCli: &http.Client{Timeout: 130 * time.Second},
	}
}

func isValidLocale(loc string) bool {
	return loc == "zh-CN" || loc == "en"
}

func parseArticleFilter(sectionParam, sourceParam, sourcesParam string) (secPath, srcID string, srcList []string, err error) {
	if sectionParam != "" {
		sec, ok := signals.FindSection(strings.TrimPrefix(sectionParam, "/"))
		if !ok || !sec.HasArticles {
			return "", "", nil, errors.New("invalid section")
		}
		secPath = sec.Path
	}
	if sourceParam != "" {
		src, ok := signals.FindSource(sourceParam)
		if !ok || src.Section == "skills" {
			return "", "", nil, errors.New("invalid source")
		}
		if secPath != "" && "/"+src.Section != secPath {
			return "", "", nil, errors.New("source section mismatch")
		}
		srcID = src.ID
	}
	if sourcesParam != "" {
		seen := map[string]bool{}
		for _, p := range strings.Split(sourcesParam, ",") {
			id := strings.TrimSpace(p)
			if id == "" || seen[id] {
				continue
			}
			src, ok := signals.FindSource(id)
			if !ok || !src.IsArticle {
				return "", "", nil, errors.New("invalid sources")
			}
			seen[id] = true
			srcList = append(srcList, id)
		}
		if len(srcList) == 0 || len(srcList) > 30 {
			return "", "", nil, errors.New("invalid sources count")
		}
	}
	return secPath, srcID, srcList, nil
}

func ParseArticleFilter(sectionParam, sourceParam, sourcesParam string) (secPath, srcID string, srcList []string, err error) {
	return parseArticleFilter(sectionParam, sourceParam, sourcesParam)
}

func ParseHomeCursor(raw string) (*HomeCursor, error) {
	return parseHomeCursor(raw)
}

type HomeCursor struct {
	ID          string  `json:"id"`
	PublishedAt *string `json:"publishedAt"`
	Snapshot    string  `json:"snapshot"`
	Position    *int    `json:"position,omitempty"`
	BatchID     *string `json:"batchId,omitempty"`
}

type homeCursor = HomeCursor

func parseHomeCursor(raw string) (*homeCursor, error) {
	if len(raw) > 512 {
		return nil, errors.New("cursor too long")
	}
	var c homeCursor
	if err := json.Unmarshal([]byte(raw), &c); err != nil {
		return nil, err
	}
	if !httpx.IsUUID(c.ID) || !isoDateRe.MatchString(c.Snapshot) {
		return nil, errors.New("invalid cursor")
	}
	if c.PublishedAt != nil && !isoDateRe.MatchString(*c.PublishedAt) {
		return nil, errors.New("invalid cursor date")
	}
	if c.Position != nil {
		if *c.Position < 1 || c.BatchID == nil || !httpx.IsUUID(*c.BatchID) {
			return nil, errors.New("invalid ranking cursor")
		}
	}
	return &c, nil
}

func (s *Service) HandleArticles(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	var cursor *homeCursor
	if raw := q.Get("cursor"); q.Has("cursor") && raw != "" {
		c, err := parseHomeCursor(raw)
		if err != nil {
			httpx.WriteError(w, http.StatusBadRequest, "分页位置无效，请刷新页面。")
			return
		}
		cursor = c
	}
	secPath, srcID, srcList, err := parseArticleFilter(q.Get("section"), q.Get("source"), q.Get("sources"))
	if err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "分页位置无效，请刷新页面。")
		return
	}
	page, err := s.QueryArticles(r.Context(), cursor, secPath, srcID, srcList)
	if err != nil {
		httpx.WriteError(w, http.StatusServiceUnavailable, "暂时无法加载，请稍后重试。")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httpx.WriteJSON(w, http.StatusOK, page)
}

func (s *Service) QueryArticles(ctx context.Context, cursor *homeCursor, secPath, srcID string, srcList []string) (map[string]any, error) {
	scope := ""
	if cursor == nil && len(srcList) == 0 {
		if srcID != "" {
			scope = "source:" + srcID
		} else if secPath != "" {
			scope = "section:" + strings.TrimPrefix(secPath, "/")
		} else {
			scope = "home"
		}
	}
	if scope != "" {
		gen, raw, ok := s.cache.ReadListRaw(ctx, scope)
		if ok && raw != "" {
			var wrapped struct {
				Generation string         `json:"generation"`
				Value      map[string]any `json:"value"`
			}
			if json.Unmarshal([]byte(raw), &wrapped) == nil && wrapped.Generation == gen && wrapped.Value != nil {
				return s.attachThumbnails(wrapped.Value), nil
			}
		}
		page, err := s.queryArticlesDB(ctx, nil, secPath, srcID, srcList)
		if err != nil {
			return nil, err
		}
		if ok {
			b, _ := httpx.MarshalNoEscape(map[string]any{"generation": gen, "value": page})
			s.cache.WriteListRaw(ctx, scope, gen, string(b))
		}
		return s.attachThumbnails(page), nil
	}
	page, err := s.queryArticlesDB(ctx, cursor, secPath, srcID, srcList)
	if err != nil {
		return nil, err
	}
	return s.attachThumbnails(page), nil
}

func (s *Service) attachThumbnails(page map[string]any) map[string]any {
	items, ok := page["items"].([]any)
	if !ok {
		return page
	}
	for _, iv := range items {
		m, ok := iv.(map[string]any)
		if !ok {
			continue
		}
		if img, ok := m["imageUrl"].(string); ok && img != "" {
			if thumb := imgproxy.CreateThumbnailURL(s.cfg.ImgproxyURL, s.cfg.ImgproxySigningSecret, img, 320, 200); thumb != "" {
				m["thumbnailUrl"] = thumb
			}
		}
	}
	return page
}

func (s *Service) queryArticlesDB(ctx context.Context, cursor *homeCursor, secPath, srcID string, srcList []string) (map[string]any, error) {
	snapshot := time.Now().UTC().Format(time.RFC3339Nano)
	if cursor != nil {
		snapshot = cursor.Snapshot
	}
	if srcID == "github" {
		var rows pgx.Rows
		var err error
		if cursor != nil {
			if cursor.Position == nil || cursor.BatchID == nil {
				return nil, errors.New("invalid ranking cursor")
			}
			rows, err = s.pool.Query(ctx, `select article_id::text, source_key, title, url, summary, position, batch_id::text
				from hot_items where source='github' and batch_id=$1::uuid and position>$2 order by position limit $3`,
				*cursor.BatchID, *cursor.Position, articlePageSize+1)
		} else {
			rows, err = s.pool.Query(ctx, `select article_id::text, source_key, title, url, summary, position, batch_id::text
				from hot_items where source='github' order by position limit $1`, articlePageSize+1)
		}
		if err != nil {
			return nil, err
		}
		defer rows.Close()
		ghSrc, _ := signals.FindSource("github")
		items := make([]any, 0, articlePageSize)
		var lastPos int
		var lastBatch string
		count := 0
		for rows.Next() {
			var aid *string
			var sk, tit, u, bid string
			var sum *string
			var pos int
			if err := rows.Scan(&aid, &sk, &tit, &u, &sum, &pos, &bid); err != nil {
				return nil, err
			}
			count++
			if len(items) < articlePageSize {
				idVal := sk
				if aid != nil {
					idVal = *aid
				}
				var sumVal any
				if sum != nil && strings.TrimSpace(*sum) != "" {
					sumVal = strings.TrimSpace(*sum)
				}
				items = append(items, map[string]any{
					"articleId": idVal, "sourceKey": sk, "title": tit, "url": u, "summary": sumVal,
					"author": nil, "publishedAt": nil, "position": pos, "platform": ghSrc, "section": "/technology",
				})
				lastPos = pos
				lastBatch = bid
			}
		}
		var nextCursor any
		if count > articlePageSize {
			b, _ := httpx.MarshalNoEscape(map[string]any{"id": lastBatch, "publishedAt": nil, "snapshot": snapshot, "position": lastPos, "batchId": lastBatch})
			nextCursor = string(b)
		}
		return map[string]any{"items": items, "nextCursor": nextCursor}, nil
	}

	allow := map[string]bool{}
	for _, id := range srcList {
		allow[id] = true
	}
	var ids []string
	for _, src := range signals.Sources() {
		if !src.IsArticle || src.ID == "github" || src.Section == "skills" {
			continue
		}
		if secPath != "" && "/"+src.Section != secPath {
			continue
		}
		if srcID != "" && src.ID != srcID {
			continue
		}
		if len(allow) > 0 && !allow[src.ID] {
			continue
		}
		ids = append(ids, src.ID)
	}
	if len(ids) == 0 {
		return map[string]any{"items": []any{}, "nextCursor": nil}, nil
	}
	args := []any{ids, snapshot}
	where := "where source = any($1) and first_seen_at <= $2::timestamptz"
	if secPath != "" {
		args = append(args, strings.TrimPrefix(secPath, "/"))
		where += fmt.Sprintf(" and section = $%d", len(args))
	}
	if cursor != nil {
		if cursor.PublishedAt == nil {
			args = append(args, cursor.ID)
			where += fmt.Sprintf(" and published_at is null and id > $%d::uuid", len(args))
		} else {
			args = append(args, *cursor.PublishedAt, cursor.ID)
			where += fmt.Sprintf(" and (published_at < $%d::timestamptz or (published_at = $%d::timestamptz and id > $%d::uuid) or published_at is null)", len(args)-1, len(args)-1, len(args))
		}
	}
	args = append(args, articlePageSize+1)
	query := fmt.Sprintf(`select id::text, source, source_key, title, url, image_url, summary, published_at
		from signal_articles %s order by published_at desc nulls last, id limit $%d`, where, len(args))
	rows, err := s.pool.Query(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	items := make([]any, 0, articlePageSize)
	var lastID string
	var lastPub *string
	count := 0
	for rows.Next() {
		var id, sid, sk, tit, u string
		var img, sum *string
		var pubAt *time.Time
		if err := rows.Scan(&id, &sid, &sk, &tit, &u, &img, &sum, &pubAt); err != nil {
			return nil, err
		}
		count++
		if len(items) < articlePageSize {
			src, _ := signals.FindSource(sid)
			var pubStr *string
			if pubAt != nil {
				s := pubAt.UTC().Format(time.RFC3339Nano)
				pubStr = &s
			}
			var sumVal any
			if sum != nil {
				trimmed := strings.TrimSpace(*sum)
				if trimmed != "" {
					r := []rune(trimmed)
					if len(r) > 240 {
						trimmed = string(r[:240])
					}
					sumVal = trimmed
				}
			}
			items = append(items, map[string]any{
				"articleId": id, "sourceKey": sk, "title": tit, "url": u, "imageUrl": img,
				"summary": sumVal, "author": nil, "publishedAt": pubStr,
				"position": len(items) + 1, "platform": src, "section": "/" + src.Section,
			})
			lastID = id
			lastPub = pubStr
		}
	}
	var nextCursor any
	if count > articlePageSize {
		b, _ := httpx.MarshalNoEscape(map[string]any{"id": lastID, "publishedAt": lastPub, "snapshot": snapshot})
		nextCursor = string(b)
	}
	return map[string]any{"items": items, "nextCursor": nextCursor}, nil
}

func ParseEventCursor(rawCursor string) (afterID, afterDate, snapshot string, err error) {
	if len(rawCursor) > 500 {
		return "", "", "", errors.New("Invalid cursor")
	}
	dec, err := base64.RawURLEncoding.DecodeString(rawCursor)
	if err != nil {
		return "", "", "", errors.New("Invalid cursor")
	}
	var c struct {
		ID       string `json:"id"`
		Date     string `json:"date"`
		Snapshot string `json:"snapshot"`
	}
	if json.Unmarshal(dec, &c) != nil || !httpx.IsUUID(c.ID) || !isoDateRe.MatchString(c.Date) || !isoDateRe.MatchString(c.Snapshot) {
		return "", "", "", errors.New("Invalid cursor")
	}
	return c.ID, c.Date, c.Snapshot, nil
}

func (s *Service) HandleEvents(w http.ResponseWriter, r *http.Request) {
	rawCursor := r.URL.Query().Get("cursor")
	var afterID, afterDate string
	snapshot := time.Now().UTC().Format(time.RFC3339Nano)
	if rawCursor != "" {
		var err error
		afterID, afterDate, snapshot, err = ParseEventCursor(rawCursor)
		if err != nil {
			httpx.WriteError(w, http.StatusBadRequest, "Invalid cursor")
			return
		}
	}
	page, err := s.QueryEvents(r.Context(), afterID, afterDate, snapshot)
	if err != nil {
		httpx.WriteError(w, http.StatusServiceUnavailable, "Events unavailable")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httpx.WriteJSON(w, http.StatusOK, page)
}

func (s *Service) QueryEvents(ctx context.Context, afterID, afterDate, snapshot string) (map[string]any, error) {
	var rows pgx.Rows
	var err error
	if afterID != "" {
		rows, err = s.pool.Query(ctx, `select id::text, slug, title, summary, occurred_at, first_published_at, updated_at
			from ai_events where status='published' and first_published_at<=$1::timestamptz
			and (occurred_at<$2::timestamptz or (occurred_at=$2::timestamptz and id>$3::uuid))
			order by occurred_at desc, id limit 21`, snapshot, afterDate, afterID)
	} else {
		rows, err = s.pool.Query(ctx, `select id::text, slug, title, summary, occurred_at, first_published_at, updated_at
			from ai_events where status='published' and first_published_at<=$1::timestamptz
			order by occurred_at desc, id limit 21`, snapshot)
	}
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	type evt struct {
		ID               string   `json:"id"`
		Slug             string   `json:"slug"`
		Title            string   `json:"title"`
		Summary          string   `json:"summary"`
		OccurredAt       string   `json:"occurred_at"`
		FirstPublishedAt string   `json:"first_published_at"`
		UpdatedAt        string   `json:"updated_at"`
		Sources          []string `json:"sources"`
	}
	var list []evt
	for rows.Next() {
		var e evt
		var occ, fp, upd time.Time
		if err := rows.Scan(&e.ID, &e.Slug, &e.Title, &e.Summary, &occ, &fp, &upd); err != nil {
			return nil, err
		}
		e.OccurredAt = occ.UTC().Format(time.RFC3339Nano)
		e.FirstPublishedAt = fp.UTC().Format(time.RFC3339Nano)
		e.UpdatedAt = upd.UTC().Format(time.RFC3339Nano)
		e.Sources = []string{}
		list = append(list, e)
	}
	hasMore := len(list) > 20
	if hasMore {
		list = list[:20]
	}
	if len(list) > 0 {
		ids := make([]string, len(list))
		byID := make(map[string]*evt, len(list))
		for i := range list {
			ids[i] = list[i].ID
			byID[list[i].ID] = &list[i]
		}
		if lr, err := s.pool.Query(ctx, `select l.event_id::text, a.source from ai_event_articles l
			join signal_articles a on a.id=l.article_id where l.event_id=any($1::uuid[]) order by l.position`, ids); err == nil {
			seen := map[string]map[string]bool{}
			for lr.Next() {
				var eid, src string
				if lr.Scan(&eid, &src) == nil {
					if seen[eid] == nil {
						seen[eid] = map[string]bool{}
					}
					if !seen[eid][src] {
						seen[eid][src] = true
						byID[eid].Sources = append(byID[eid].Sources, src)
					}
				}
			}
			lr.Close()
		}
	}
	var nextCursor any
	if hasMore {
		last := list[len(list)-1]
		b, _ := httpx.MarshalNoEscape(map[string]string{"id": last.ID, "date": last.OccurredAt, "snapshot": snapshot})
		nextCursor = base64.RawURLEncoding.EncodeToString(b)
	}
	return map[string]any{"items": list, "nextCursor": nextCursor}, nil
}

// needsChineseTokenizer mirrors PR #187's Han/literal guard so non-Chinese and literal queries skip SSR.
func needsChineseTokenizer(query string) bool {
	hasHan := false
	for _, r := range query {
		if unicode.Is(unicode.Han, r) {
			hasHan = true
		} else if !unicode.IsLetter(r) && !unicode.IsNumber(r) && !unicode.IsSpace(r) {
			return false
		}
	}
	return hasHan
}

// searchTerms falls back to whitespace splitting when SSR Intl.Segmenter is unreachable.
func searchTerms(query string) []string {
	if !needsChineseTokenizer(query) {
		return []string{query}
	}
	parts := strings.Fields(query)
	seen := map[string]bool{}
	var out []string
	for _, p := range parts {
		if !seen[p] {
			seen[p] = true
			out = append(out, p)
		}
		if len(out) > 4 {
			return []string{query}
		}
	}
	if len(out) < 2 {
		return []string{query}
	}
	hasMulti := false
	for _, t := range out {
		if len([]rune(t)) > 1 {
			hasMulti = true
		}
	}
	if !hasMulti {
		return []string{query}
	}
	sort.SliceStable(out, func(i, j int) bool { return len(out[i]) > len(out[j]) })
	return out
}

func (s *Service) resolveSearchTerms(ctx context.Context, query string) []string {
	if !needsChineseTokenizer(query) {
		return []string{query}
	}
	if s.cfg.SSRUpstreamURL != "" {
		reqCtx, cancel := context.WithTimeout(ctx, 300*time.Millisecond)
		defer cancel()
		payload, _ := httpx.MarshalNoEscape(map[string]string{"q": query})
		req, err := http.NewRequestWithContext(reqCtx, http.MethodPost,
			s.cfg.SSRUpstreamURL+"/internal/search/tokenize", bytes.NewReader(payload))
		if err == nil {
			req.Header.Set("Content-Type", "application/json")
			if resp, err := s.httpCli.Do(req); err == nil {
				defer resp.Body.Close()
				if resp.StatusCode == http.StatusOK {
					var out struct {
						Terms []string `json:"terms"`
					}
					if json.NewDecoder(io.LimitReader(resp.Body, 4096)).Decode(&out) == nil &&
						len(out.Terms) >= 1 && len(out.Terms) <= 4 {
						valid := true
						for _, t := range out.Terms {
							if t == "" || !strings.Contains(query, t) {
								valid = false
								break
							}
						}
						if valid {
							return out.Terms
						}
					}
				}
			}
		}
	}
	return searchTerms(query)
}

func searchExcerpt(text, query string, terms []string) string {
	lower := strings.ToLower(text)
	pos := strings.Index(lower, strings.ToLower(query))
	if pos < 0 && len(terms) > 1 {
		for _, t := range terms {
			if idx := strings.Index(lower, strings.ToLower(t)); idx >= 0 && (pos < 0 || idx < pos) {
				pos = idx
			}
		}
	}
	runes := []rune(text)
	charPos := 0
	if pos > 0 {
		charPos = len([]rune(text[:pos]))
	}
	start := charPos - 30
	if start < 0 {
		start = 0
	}
	span := len([]rune(query)) + 60
	if span < 120 {
		span = 120
	}
	end := start + span
	if end > len(runes) {
		end = len(runes)
	}
	prefix, suffix := "", ""
	if start > 0 {
		prefix = "…"
	}
	if end < len(runes) {
		suffix = "…"
	}
	return prefix + string(runes[start:end]) + suffix
}

func (s *Service) HandleSearch(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	query := strings.TrimSpace(q.Get("q"))
	qLen := len([]rune(query))
	if qLen < 2 {
		httpx.WriteError(w, http.StatusBadRequest, "请输入至少 2 个字或字符")
		return
	}
	if len(query) > 80 {
		httpx.WriteError(w, http.StatusBadRequest, "关键词请控制在 80 个字符以内")
		return
	}
	if strings.Contains(query, "*") {
		httpx.WriteError(w, http.StatusBadRequest, "请去掉星号后再搜索")
		return
	}
	page := 0
	if rawPage := q.Get("page"); rawPage != "" {
		p, err := strconv.Atoi(rawPage)
		if err != nil || p < 0 || p > 49 {
			httpx.WriteError(w, http.StatusBadRequest, "页码无效")
			return
		}
		page = p
	}
	secPath, srcID, _, err := parseArticleFilter(q.Get("section"), q.Get("source"), "")
	if err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "搜索筛选条件无效")
		return
	}
	if srcID != "" {
		if src, ok := signals.FindSource(srcID); !ok || !src.IsArticle {
			httpx.WriteError(w, http.StatusBadRequest, "搜索筛选条件无效")
			return
		}
	}
	rng := q.Get("range")
	if rng == "" {
		rng = "all"
	}
	if rng != "all" && rng != "day" && rng != "week" {
		httpx.WriteError(w, http.StatusBadRequest, "搜索筛选条件无效")
		return
	}
	now := time.Now().UTC()
	at := now
	hasAt := q.Get("at") != ""
	if hasAt {
		t, err := time.Parse(time.RFC3339Nano, q.Get("at"))
		if err != nil || t.After(now.Add(time.Minute)) {
			httpx.WriteError(w, http.StatusBadRequest, "搜索筛选条件无效")
			return
		}
		at = t.UTC()
	}
	srcs := signals.ArticleSources()
	sourceIDs := make([]string, len(srcs))
	for i, src := range srcs {
		sourceIDs[i] = src.ID
	}
	terms := s.resolveSearchTerms(r.Context(), query)
	args := []any{sourceIDs}
	var conds []string
	conds = append(conds, "source = any($1)")
	for _, t := range terms {
		pat := "%" + likeEscapeRe.ReplaceAllString(t, `\$0`) + "%"
		args = append(args, pat)
		conds = append(conds, fmt.Sprintf("(title ilike $%d or summary ilike $%d)", len(args), len(args)))
	}
	if secPath != "" {
		args = append(args, strings.TrimPrefix(secPath, "/"))
		conds = append(conds, fmt.Sprintf("section = $%d", len(args)))
	}
	if srcID != "" {
		args = append(args, srcID)
		conds = append(conds, fmt.Sprintf("source = $%d", len(args)))
	}
	if hasAt {
		args = append(args, at)
		conds = append(conds, fmt.Sprintf("first_seen_at <= $%d", len(args)))
	}
	if rng != "all" {
		days := 7
		if rng == "day" {
			days = 1
		}
		args = append(args, at.AddDate(0, 0, -days), at)
		conds = append(conds, fmt.Sprintf("published_at between $%d and $%d", len(args)-1, len(args)))
	}
	args = append(args, searchPageSize+1, page*searchPageSize)
	sqlText := fmt.Sprintf(`select id::text, title, summary, source, section, url, published_at
		from signal_articles where %s order by published_at desc nulls last, id limit $%d offset $%d`,
		strings.Join(conds, " and "), len(args)-1, len(args))
	rows, err := s.pool.Query(r.Context(), sqlText, args...)
	if err != nil {
		httpx.WriteError(w, http.StatusServiceUnavailable, "暂时无法搜索，请稍后重试")
		return
	}
	defer rows.Close()
	items := make([]map[string]any, 0, searchPageSize)
	cnt := 0
	for rows.Next() {
		var id, tit, src, sec, u string
		var sum *string
		var pub *time.Time
		if err := rows.Scan(&id, &tit, &sum, &src, &sec, &u, &pub); err != nil {
			continue
		}
		cnt++
		if len(items) < searchPageSize {
			var sumVal any
			if sum != nil {
				sumVal = searchExcerpt(*sum, query, terms)
			}
			var pubStr any
			if pub != nil {
				pubStr = pub.UTC().Format(time.RFC3339Nano)
			}
			items = append(items, map[string]any{
				"id": id, "title": tit, "summary": sumVal, "source": src, "section": sec, "url": u, "published_at": pubStr,
			})
		}
	}
	w.Header().Set("Cache-Control", "public, max-age=30, s-maxage=30")
	resp := map[string]any{"items": items, "hasMore": cnt > searchPageSize && page < 49}
	if len(terms) > 1 {
		resp["terms"] = terms
	}
	httpx.WriteJSON(w, http.StatusOK, resp)
}

func (s *Service) HandleNewsSummary(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	id := chi.URLParam(r, "id")
	if !httpx.IsUUID(id) {
		httpx.WriteError(w, http.StatusBadRequest, "invalid_article")
		return
	}
	loc := r.URL.Query().Get("locale")
	if loc == "" {
		loc = "zh-CN"
	} else if !isValidLocale(loc) {
		httpx.WriteError(w, http.StatusBadRequest, "invalid_locale")
		return
	}
	var rev string
	if err := s.pool.QueryRow(r.Context(), `select revision::text from private.news_article_summaries where article_id=$1::uuid and result is not null`, id).Scan(&rev); err != nil {
		httpx.WriteJSON(w, http.StatusOK, map[string]any{"summary": nil})
		return
	}
	key := fmt.Sprintf("rss-site:news-summary:%s:%s", id, rev)
	if loc != "zh-CN" {
		key = fmt.Sprintf("rss-site:news-summary:%s:%s:%s", loc, id, rev)
	}
	var cached any
	if s.cache.GetJSON(r.Context(), key, &cached) && cached != nil {
		httpx.WriteJSON(w, http.StatusOK, map[string]any{"summary": cached})
		return
	}
	var raw json.RawMessage
	if err := s.pool.QueryRow(r.Context(), `select result from private.news_article_summaries where article_id=$1::uuid and revision=$2::uuid`, id, rev).Scan(&raw); err != nil {
		httpx.WriteJSON(w, http.StatusOK, map[string]any{"summary": nil})
		return
	}
	var obj map[string]any
	if json.Unmarshal(raw, &obj) != nil {
		httpx.WriteJSON(w, http.StatusOK, map[string]any{"summary": nil})
		return
	}
	var chosen any
	if v, ok := obj[loc]; ok && v != nil {
		chosen = v
	} else if loc == "zh-CN" && obj["overview"] != nil {
		chosen = obj
	}
	if chosen != nil {
		s.cache.SetJSON(r.Context(), key, chosen, 7*24*time.Hour)
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"summary": chosen})
}

func (s *Service) HandleSummarize(kind string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		var body map[string]any
		if err := httpx.ReadJSON(w, r, 16*1024, &body); err != nil {
			httpx.WriteError(w, http.StatusBadRequest, "请求参数无效")
			return
		}
		for k := range body {
			if k != "id" && k != "locale" {
				httpx.WriteError(w, http.StatusBadRequest, "请求参数无效")
				return
			}
		}
		id, _ := body["id"].(string)
		loc := "zh-CN"
		if rawLoc, exists := body["locale"]; exists {
			ls, ok := rawLoc.(string)
			if !ok || !isValidLocale(ls) {
				httpx.WriteError(w, http.StatusBadRequest, "请求参数无效")
				return
			}
			loc = ls
		}
		if kind == "article" {
			if !httpx.IsUUID(id) {
				httpx.WriteError(w, http.StatusBadRequest, "文章参数无效")
				return
			}
			id = strings.ToLower(id)
		} else {
			if !shared.ValidSkillID(id) {
				httpx.WriteError(w, http.StatusBadRequest, "Skill 参数无效")
				return
			}
		}
		if s.cfg.AgentServiceURL == "" || s.cfg.AgentServiceToken == "" {
			httpx.WriteError(w, http.StatusServiceUnavailable, "总结服务暂不可用，请检查 ai-base 配置或稍后重试")
			return
		}
		streaming := strings.Contains(r.Header.Get("Accept"), "application/x-ndjson")
		payload := map[string]string{"id": id}
		if loc != "zh-CN" {
			payload["locale"] = loc
		}
		raw, _ := httpx.MarshalNoEscape(payload)
		reqCtx, cancel := context.WithTimeout(r.Context(), 125*time.Second)
		defer cancel()
		req, err := http.NewRequestWithContext(reqCtx, http.MethodPost,
			s.cfg.AgentServiceURL+"/v1/agents/"+kind+"-summary/invoke", bytes.NewReader(raw))
		if err != nil {
			httpx.WriteError(w, http.StatusServiceUnavailable, "暂时无法生成总结，请稍后重试")
			return
		}
		req.Header.Set("Authorization", "Bearer "+s.cfg.AgentServiceToken)
		req.Header.Set("Content-Type", "application/json")
		if streaming {
			req.Header.Set("Accept", "application/x-ndjson")
		}
		resp, err := s.httpCli.Do(req)
		if err != nil {
			httpx.WriteError(w, http.StatusServiceUnavailable, "暂时无法生成总结，请稍后重试")
			return
		}
		defer resp.Body.Close()
		if resp.StatusCode < 200 || resp.StatusCode >= 300 {
			switch resp.StatusCode {
			case 404:
				if kind == "skill" {
					httpx.WriteError(w, 404, "Skill 未找到")
				} else {
					httpx.WriteError(w, 404, "文章不存在")
				}
			case 413:
				if kind == "skill" {
					httpx.WriteError(w, 413, "SKILL.md 内容过长，请阅读原文")
				} else {
					httpx.WriteError(w, 413, "文章内容超过总结长度限制，请查看原文")
				}
			case 422:
				if kind == "skill" {
					httpx.WriteError(w, 422, "暂未收录 SKILL.md，无法生成总结")
				} else {
					httpx.WriteError(w, 422, "文章内容少于 200 字，无需生成总结")
				}
			case 429:
				httpx.WriteError(w, 429, "总结任务较多，请稍后重试")
			default:
				if kind == "skill" {
					httpx.WriteError(w, 503, "总结服务暂不可用，请检查 ai-base 配置或稍后重试")
				} else {
					httpx.WriteError(w, 503, "暂时无法生成总结，请稍后重试")
				}
			}
			return
		}
		if streaming {
			w.Header().Set("Content-Type", "application/x-ndjson; charset=utf-8")
			w.Header().Set("X-Accel-Buffering", "no")
			w.WriteHeader(http.StatusOK)
			fl, _ := w.(http.Flusher)
			buf := make([]byte, 4096)
			for {
				n, rerr := resp.Body.Read(buf)
				if n > 0 {
					_, _ = w.Write(buf[:n])
					if fl != nil {
						fl.Flush()
					}
				}
				if rerr != nil {
					break
				}
			}
			return
		}
		var result any
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			httpx.WriteError(w, http.StatusServiceUnavailable, "暂时无法生成总结，请稍后重试")
			return
		}
		httpx.WriteJSON(w, http.StatusOK, map[string]any{"summary": result})
	}
}

func (s *Service) HandleTranslateArticle(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	var input struct {
		ID     string `json:"id"`
		Source string `json:"source"`
	}
	if err := httpx.ReadJSON(w, r, 16*1024, &input); err != nil || !httpx.IsUUID(input.ID) || input.Source == "" {
		httpx.WriteError(w, http.StatusBadRequest, "文章参数无效")
		return
	}
	src, ok := signals.FindSource(input.Source)
	if !ok {
		httpx.WriteError(w, http.StatusBadRequest, "文章来源无效")
		return
	}
	var id, title, rawURL string
	var summary, contentHTML, author *string
	err := s.pool.QueryRow(r.Context(), `select id::text, title, url, summary, content_html, author
		from public.signal_articles where id=$1::uuid and source=$2 limit 1`, strings.ToLower(input.ID), src.ID).
		Scan(&id, &title, &rawURL, &summary, &contentHTML, &author)
	if errors.Is(err, pgx.ErrNoRows) {
		httpx.WriteError(w, http.StatusNotFound, "文章不存在")
		return
	}
	if err != nil {
		httpx.WriteError(w, http.StatusServiceUnavailable, "暂时无法翻译，请稍后重试")
		return
	}
	streaming := strings.Contains(r.Header.Get("Accept"), "application/x-ndjson")
	htmlStr := ""
	if contentHTML != nil && *contentHTML != "" {
		htmlStr = content.SanitizeArticleHTML(*contentHTML, rawURL)
	}
	var sanitizedHTMLPtr *string
	if htmlStr != "" {
		sanitizedHTMLPtr = &htmlStr
	}
	sumStr := ""
	if summary != nil {
		sumStr = *summary
	}
	ck := cache.ResultCacheKey("translation:article", "mtran-4.0.33-en-zh-v2", []any{id, src.Section, title, sumStr, htmlStr})
	if cached, ok := s.cache.GetString(r.Context(), ck); ok && cached != "" {
		if streaming {
			w.Header().Set("Content-Type", "application/x-ndjson; charset=utf-8")
			w.Header().Set("X-Accel-Buffering", "no")
			w.WriteHeader(http.StatusOK)
			_, _ = w.Write([]byte(`{"type":"done","translation":` + cached + "}\n"))
			return
		}
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte(`{"translation":` + cached + `}`))
		return
	}
	// Delegate mtranserver execution to the thin internal SSR service.
	payload, _ := httpx.MarshalNoEscape(map[string]any{
		"article": map[string]any{
			"id": id, "source": src.ID, "title": title, "url": rawURL,
			"summary": summary, "contentHtml": sanitizedHTMLPtr, "author": author,
		},
		"section":   src.Section,
		"streaming": streaming,
	})
	req, _ := http.NewRequestWithContext(r.Context(), http.MethodPost, s.cfg.SSRUpstreamURL+"/internal/translate/article", bytes.NewReader(payload))
	req.Header.Set("Content-Type", "application/json")
	if streaming {
		req.Header.Set("Accept", "application/x-ndjson")
	}
	resp, err := s.httpCli.Do(req)
	if err != nil {
		httpx.WriteError(w, http.StatusServiceUnavailable, "暂时无法翻译，请稍后重试")
		return
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		raw, _ := io.ReadAll(io.LimitReader(resp.Body, 4096))
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		w.WriteHeader(resp.StatusCode)
		_, _ = w.Write(raw)
		return
	}
	if streaming {
		w.Header().Set("Content-Type", "application/x-ndjson; charset=utf-8")
		w.Header().Set("X-Accel-Buffering", "no")
		w.WriteHeader(http.StatusOK)
		fl, _ := w.(http.Flusher)
		var lastLine bytes.Buffer
		buf := make([]byte, 4096)
		for {
			n, rerr := resp.Body.Read(buf)
			if n > 0 {
				_, _ = w.Write(buf[:n])
				if fl != nil {
					fl.Flush()
				}
				chunk := buf[:n]
				if idx := bytes.LastIndexByte(chunk, '\n'); idx >= 0 {
					lastLine.Write(chunk[:idx])
					for _, ln := range bytes.Split(lastLine.Bytes(), []byte("\n")) {
						var ev struct {
							Type        string          `json:"type"`
							Translation json.RawMessage `json:"translation"`
						}
						if json.Unmarshal(ln, &ev) == nil && ev.Type == "done" && len(ev.Translation) > 0 {
							s.cache.SetString(context.Background(), ck, string(ev.Translation), cache.ResultCacheTTL)
						}
					}
					lastLine.Reset()
					lastLine.Write(chunk[idx+1:])
				} else {
					lastLine.Write(chunk)
				}
			}
			if rerr != nil {
				if lastLine.Len() > 0 {
					var ev struct {
						Type        string          `json:"type"`
						Translation json.RawMessage `json:"translation"`
					}
					if json.Unmarshal(bytes.TrimSpace(lastLine.Bytes()), &ev) == nil && ev.Type == "done" && len(ev.Translation) > 0 {
						s.cache.SetString(context.Background(), ck, string(ev.Translation), cache.ResultCacheTTL)
					}
				}
				break
			}
		}
		return
	}
	raw, err := io.ReadAll(io.LimitReader(resp.Body, 8<<20))
	if err != nil {
		httpx.WriteError(w, http.StatusServiceUnavailable, "暂时无法翻译，请稍后重试")
		return
	}
	var done struct {
		Translation json.RawMessage `json:"translation"`
	}
	if json.Unmarshal(raw, &done) == nil && len(done.Translation) > 0 {
		s.cache.SetString(r.Context(), ck, string(done.Translation), cache.ResultCacheTTL)
	}
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(raw)
}

func (s *Service) HandleTranslateEvent(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	var input struct {
		Slug string `json:"slug"`
	}
	if err := httpx.ReadJSON(w, r, 16*1024, &input); err != nil || !shared.ValidEventSlug(input.Slug) {
		httpx.WriteError(w, http.StatusBadRequest, "事件参数无效")
		return
	}
	var id, slug, title, summary string
	err := s.pool.QueryRow(r.Context(), `select id::text, slug, title, summary from public.ai_events where slug=$1 and status='published' limit 1`, input.Slug).
		Scan(&id, &slug, &title, &summary)
	if errors.Is(err, pgx.ErrNoRows) {
		httpx.WriteError(w, http.StatusNotFound, "事件不存在")
		return
	}
	if err != nil {
		httpx.WriteError(w, http.StatusServiceUnavailable, "暂时无法翻译，请稍后重试")
		return
	}
	ck := cache.ResultCacheKey("translation:event", "mtran-4.0.33-en-zh-v1", []string{id, title, summary})
	if cached, ok := s.cache.GetString(r.Context(), ck); ok && cached != "" {
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte(`{"translation":` + cached + `}`))
		return
	}
	payload, _ := httpx.MarshalNoEscape(map[string]any{"event": map[string]any{"id": id, "slug": slug, "title": title, "summary": summary}})
	req, _ := http.NewRequestWithContext(r.Context(), http.MethodPost, s.cfg.SSRUpstreamURL+"/internal/translate/event", bytes.NewReader(payload))
	req.Header.Set("Content-Type", "application/json")
	resp, err := s.httpCli.Do(req)
	if err != nil {
		httpx.WriteError(w, http.StatusServiceUnavailable, "暂时无法翻译，请稍后重试")
		return
	}
	defer resp.Body.Close()
	raw, _ := io.ReadAll(io.LimitReader(resp.Body, 4<<20))
	if resp.StatusCode == http.StatusOK {
		var done struct {
			Translation json.RawMessage `json:"translation"`
		}
		if json.Unmarshal(raw, &done) == nil && len(done.Translation) > 0 {
			s.cache.SetString(r.Context(), ck, string(done.Translation), cache.ResultCacheTTL)
		}
	}
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(resp.StatusCode)
	_, _ = w.Write(raw)
}

func (s *Service) HandleRevalidate(w http.ResponseWriter, r *http.Request) {
	if s.cfg.RevalidateSecret == "" {
		httpx.WriteError(w, http.StatusServiceUnavailable, "Revalidation is not configured")
		return
	}
	if !httpx.MatchesBearerToken(r, s.cfg.RevalidateSecret) {
		httpx.WriteError(w, http.StatusUnauthorized, "Unauthorized")
		return
	}
	var body struct {
		Section         string   `json:"section"`
		Source          string   `json:"source"`
		Events          []string `json:"events"`
		Skills          []string `json:"skills"`
		BatchID         string   `json:"batchId"`
		DailyReportDate string   `json:"dailyReportDate"`
		Home            bool     `json:"home"`
	}
	if err := httpx.ReadJSON(w, r, 64*1024, &body); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "Invalid section or source")
		return
	}
	if body.BatchID != "" && !httpx.IsUUID(body.BatchID) {
		httpx.WriteError(w, http.StatusBadRequest, "Invalid section or source")
		return
	}
	sc := cache.RevalidationScope{
		EventSlugs:      body.Events,
		SkillIDs:        body.Skills,
		DailyReportDate: body.DailyReportDate,
		Home:            body.Home,
	}
	if body.Section != "" || body.Source != "" {
		src, ok := signals.FindSource(body.Source)
		if !ok || src.Section != body.Section {
			httpx.WriteError(w, http.StatusBadRequest, "Invalid section or source")
			return
		}
		sc.Section = "/" + src.Section
		sc.Source = src.ID
	} else if len(body.Skills) > 0 {
		sc.Section = "/skills"
	} else if len(body.Events) == 0 && body.DailyReportDate == "" && !body.Home {
		httpx.WriteError(w, http.StatusBadRequest, "Invalid section or source")
		return
	}
	if sc.DailyReportDate != "" && (!shared.IsReportDate(sc.DailyReportDate) || sc.DailyReportDate > shared.ShanghaiDate(time.Now())) {
		httpx.WriteError(w, http.StatusBadRequest, "Invalid section or source")
		return
	}
	pubID := body.BatchID
	if pubID == "" {
		pubID = httpx.NewUUID()
	}
	paths, ok, _, err := s.cron.UpdateContent(r.Context(), sc, pubID, nil, false)
	if err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "Invalid section or source")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	status := http.StatusOK
	if !ok {
		status = http.StatusServiceUnavailable
	}
	httpx.WriteJSON(w, status, map[string]any{"revalidated": ok, "paths": paths, "publicationId": pubID})
}

func (s *Service) HandleNewsEventsByArticle(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	if !httpx.IsUUID(id) {
		httpx.WriteError(w, http.StatusBadRequest, "invalid_article")
		return
	}
	rows, err := s.pool.Query(r.Context(), `
		select t.id::text, t.title from private.news_events t
		join private.news_event_nodes n on n.event_id=t.id
		join private.news_event_evidence e on e.node_id=n.id
		join private.news_event_inputs i on i.id=e.input_id and i.version=e.version and i.status<>'withdrawn'
		where t.id in (
			select member.event_id from private.news_event_inputs a
			join private.news_event_evidence link on link.input_id=a.id and link.version=a.version
			join private.news_event_nodes member on member.id=link.node_id
			where a.article_id=$1::uuid and a.status<>'withdrawn')
		group by t.id having count(distinct n.id)>=2
		order by max(n.reported_at) desc, t.id limit 50`, id)
	if err != nil {
		httpx.WriteError(w, http.StatusServiceUnavailable, "unavailable")
		return
	}
	defer rows.Close()
	type evtRef struct {
		ID    string `json:"id"`
		Title string `json:"title"`
	}
	var refs []evtRef
	for rows.Next() {
		var er evtRef
		if rows.Scan(&er.ID, &er.Title) == nil {
			refs = append(refs, er)
		}
	}
	w.Header().Set("Cache-Control", "public, max-age=60")
	if r.URL.Query().Get("timeline") == "1" {
		items := make([]map[string]any, 0, len(refs))
		for _, er := range refs {
			entries, _ := s.QueryNewsEventEntries(r.Context(), er.ID)
			if len(entries) > 0 {
				items = append(items, map[string]any{"id": er.ID, "title": er.Title, "entries": entries})
			}
		}
		httpx.WriteJSON(w, http.StatusOK, map[string]any{"items": items})
		return
	}
	if refs == nil {
		refs = []evtRef{}
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"items": refs})
}

func (s *Service) HandleNewsEventDetail(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	if !httpx.IsUUID(id) {
		httpx.WriteError(w, http.StatusBadRequest, "invalid_event")
		return
	}
	entries, err := s.QueryNewsEventEntries(r.Context(), id)
	if err != nil || len(entries) == 0 {
		httpx.WriteError(w, http.StatusNotFound, "not_found")
		return
	}
	w.Header().Set("Cache-Control", "public, max-age=60")
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"id": id, "title": entries[0]["title"], "entries": entries})
}

func (s *Service) QueryNewsEventEntries(ctx context.Context, id string) ([]map[string]any, error) {
	rows, err := s.pool.Query(ctx, `
		select t.title, n.id::text, n.fact, n.reported_at, e.input_id::text, i.article_id::text, e.source, e.title, e.url, e.quote
		from private.news_events t join private.news_event_nodes n on n.event_id=t.id
		join private.news_event_evidence e on e.node_id=n.id
		join private.news_event_inputs i on i.id=e.input_id and i.version=e.version and i.status<>'withdrawn'
		where t.id=$1::uuid order by n.reported_at, n.id, e.source, e.input_id`, id)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	nodes := map[string]bool{}
	var out []map[string]any
	for rows.Next() {
		var title, nid, fact, evID, src, article, u, quote string
		var artID *string
		var repAt time.Time
		if err := rows.Scan(&title, &nid, &fact, &repAt, &evID, &artID, &src, &article, &u, &quote); err != nil {
			continue
		}
		nodes[nid] = true
		out = append(out, map[string]any{
			"title": title, "id": nid, "fact": fact, "reported_at": repAt.UTC().Format(time.RFC3339Nano),
			"evidence_id": evID, "article_id": artID, "source": src, "article": article, "url": u, "quote": quote,
		})
	}
	if len(nodes) < 2 {
		return nil, nil
	}
	return out, nil
}

func (s *Service) verifyAdmin(r *http.Request) bool {
	auth := r.Header.Get("Authorization")
	if !strings.HasPrefix(auth, "Bearer ") || s.cfg.SupabaseURL == "" || s.cfg.SupabasePublishableKey == "" {
		return false
	}
	reqCtx, cancel := context.WithTimeout(r.Context(), 5*time.Second)
	defer cancel()
	req, err := http.NewRequestWithContext(reqCtx, http.MethodGet, s.cfg.SupabaseURL+"/auth/v1/user", nil)
	if err != nil {
		return false
	}
	req.Header.Set("Authorization", auth)
	req.Header.Set("apikey", s.cfg.SupabasePublishableKey)
	resp, err := s.httpCli.Do(req)
	if err != nil {
		return false
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return false
	}
	var user struct {
		AppMetadata struct {
			Role string `json:"role"`
		} `json:"app_metadata"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&user); err != nil {
		return false
	}
	return user.AppMetadata.Role == "article_admin"
}

func (s *Service) HandleAdminIngestion(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	if !s.verifyAdmin(r) {
		httpx.WriteError(w, http.StatusUnauthorized, "Unauthorized")
		return
	}
	rows, err := s.pool.Query(r.Context(), `select to_jsonb(t) from get_ingestion_health() t`)
	if err != nil {
		httpx.WriteError(w, http.StatusServiceUnavailable, "采集统计读取失败，请重试")
		return
	}
	defer rows.Close()
	items := make([]json.RawMessage, 0)
	for rows.Next() {
		var raw json.RawMessage
		if rows.Scan(&raw) == nil {
			items = append(items, raw)
		}
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"items": items})
}

func (s *Service) HandleAdminArticles(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	if !s.verifyAdmin(r) {
		httpx.WriteError(w, http.StatusUnauthorized, "Unauthorized")
		return
	}
	page := 0
	if raw := r.URL.Query().Get("page"); raw != "" {
		p, err := strconv.Atoi(raw)
		if err != nil || p < 0 || p > 999 {
			httpx.WriteError(w, http.StatusBadRequest, "页码无效")
			return
		}
		page = p
	}
	search := strings.TrimSpace(r.URL.Query().Get("q"))
	if len(search) > 80 {
		httpx.WriteError(w, http.StatusBadRequest, "搜索词过长")
		return
	}
	var rows pgx.Rows
	var err error
	if search != "" {
		rows, err = s.pool.Query(r.Context(), `select to_jsonb(t) from (
			select id,section,source,title,url,image_url,summary,content_html,author,published_at,is_pinned,editorial_locked,first_seen_at
			from signal_articles where title ilike $1 order by first_seen_at desc, id desc limit 31 offset $2) t`,
			"%"+search+"%", page*30)
	} else {
		rows, err = s.pool.Query(r.Context(), `select to_jsonb(t) from (
			select id,section,source,title,url,image_url,summary,content_html,author,published_at,is_pinned,editorial_locked,first_seen_at
			from signal_articles order by first_seen_at desc, id desc limit 31 offset $1) t`, page*30)
	}
	if err != nil {
		httpx.WriteError(w, http.StatusServiceUnavailable, "文章加载失败")
		return
	}
	defer rows.Close()
	items := make([]json.RawMessage, 0, 30)
	cnt := 0
	for rows.Next() {
		var raw json.RawMessage
		if rows.Scan(&raw) == nil {
			cnt++
			if len(items) < 30 {
				items = append(items, raw)
			}
		}
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"items": items, "hasMore": cnt > 30})
}

func (s *Service) HandleAdminPatchArticle(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	if !s.verifyAdmin(r) {
		httpx.WriteError(w, http.StatusUnauthorized, "Unauthorized")
		return
	}
	id := chi.URLParam(r, "id")
	if !httpx.IsUUID(id) {
		httpx.WriteError(w, http.StatusBadRequest, "文章 ID 无效")
		return
	}
	var input struct {
		Title       string  `json:"title"`
		Summary     *string `json:"summary"`
		ContentHTML *string `json:"contentHtml"`
		ImageURL    *string `json:"imageUrl"`
		Author      *string `json:"author"`
		PublishedAt *string `json:"publishedAt"`
		IsPinned    *bool   `json:"isPinned"`
	}
	if err := httpx.ReadJSON(w, r, httpx.MaxJSONBytes, &input); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "编辑内容无效")
		return
	}
	input.Title = strings.TrimSpace(input.Title)
	if input.Title == "" || len([]rune(input.Title)) > 500 || input.IsPinned == nil ||
		(input.ContentHTML != nil && len(*input.ContentHTML) > shared.MaxArticleHTMLBytes) ||
		(input.ImageURL != nil && !shared.SafeWebURL(*input.ImageURL)) {
		httpx.WriteError(w, http.StatusBadRequest, "编辑内容无效")
		return
	}
	var pubAt *time.Time
	if input.PublishedAt != nil {
		t, err := time.Parse(time.RFC3339Nano, *input.PublishedAt)
		if err != nil {
			httpx.WriteError(w, http.StatusBadRequest, "编辑内容无效")
			return
		}
		u := t.UTC()
		pubAt = &u
	}
	tx, err := s.pool.Begin(r.Context())
	if err != nil {
		httpx.WriteError(w, http.StatusServiceUnavailable, "保存失败，请检查字段和管理员权限")
		return
	}
	defer func() { _ = tx.Rollback(r.Context()) }()
	_, _ = tx.Exec(r.Context(), `select set_config('app.article_admin','true',true)`)
	var prevTitle string
	err = tx.QueryRow(r.Context(), `select title from signal_articles where id=$1::uuid for update`, id).Scan(&prevTitle)
	if errors.Is(err, pgx.ErrNoRows) {
		httpx.WriteError(w, http.StatusNotFound, "文章不存在或无法读取")
		return
	}
	if err != nil {
		httpx.WriteError(w, http.StatusServiceUnavailable, "保存失败，请检查字段和管理员权限")
		return
	}
	var rawArticle json.RawMessage
	var sec, src string
	if err := tx.QueryRow(r.Context(), `update signal_articles set title=$1, summary=$2, content_html=$3,
		image_url=$4, author=$5, published_at=$6, is_pinned=$7, editorial_locked=true
		where id=$8::uuid
		returning section, source, jsonb_build_object(
			'id', id, 'section', section, 'source', source, 'title', title, 'url', url,
			'image_url', image_url, 'summary', summary, 'content_html', content_html,
			'author', author, 'published_at', published_at, 'is_pinned', is_pinned,
			'editorial_locked', editorial_locked, 'first_seen_at', first_seen_at)`,
		input.Title, input.Summary, input.ContentHTML, input.ImageURL, input.Author, pubAt, *input.IsPinned, id).
		Scan(&sec, &src, &rawArticle); err != nil {
		httpx.WriteError(w, http.StatusServiceUnavailable, "保存失败，请检查字段和管理员权限")
		return
	}
	if err := tx.Commit(r.Context()); err != nil {
		httpx.WriteError(w, http.StatusServiceUnavailable, "保存失败，请检查字段和管理员权限")
		return
	}
	var extraPaths []string
	for _, t := range []string{prevTitle, input.Title} {
		if p, ok := shared.CreateArticlePath(src, t, id); ok {
			extraPaths = append(extraPaths, p)
		}
	}
	go func() {
		bgCtx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
		defer cancel()
		_, _, _, _ = s.cron.UpdateContent(bgCtx, cache.RevalidationScope{Section: "/" + sec, Source: src}, "", extraPaths, false)
	}()
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"article": rawArticle})
}

// Unused import guard check
var _ = url.Values{}
