package pages

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/ljh12138164/rss-site/apps/api-go/internal/api"
	"github.com/ljh12138164/rss-site/apps/api-go/internal/cache"
	"github.com/ljh12138164/rss-site/apps/api-go/internal/config"
	"github.com/ljh12138164/rss-site/apps/api-go/internal/content"
	"github.com/ljh12138164/rss-site/apps/api-go/internal/httpx"
	"github.com/ljh12138164/rss-site/apps/api-go/internal/imgproxy"
	"github.com/ljh12138164/rss-site/apps/api-go/internal/shared"
	"github.com/ljh12138164/rss-site/apps/api-go/internal/signals"
)

type Service struct {
	pool    *pgxpool.Pool
	cache   *cache.Store
	cfg     config.Config
	apiSvc  *api.Service
	httpCli *http.Client
}

func NewService(pool *pgxpool.Pool, store *cache.Store, cfg config.Config, apiSvc *api.Service) *Service {
	return &Service{
		pool:    pool,
		cache:   store,
		cfg:     cfg,
		apiSvc:  apiSvc,
		httpCli: &http.Client{Timeout: 8 * time.Second},
	}
}

func (s *Service) attachThumb(rawImg *string) *string {
	if rawImg == nil || *rawImg == "" {
		return nil
	}
	u := imgproxy.CreateThumbnailURL(s.cfg.ImgproxyURL, s.cfg.ImgproxySigningSecret, *rawImg, 320, 200)
	if u == "" {
		return nil
	}
	return &u
}

// HandleHome serves GET /internal/pages/home (hot ranking + 6 section previews + latest daily report).
func (s *Service) HandleHome(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	ranking := s.getHotRanking(ctx)
	secMeta := []struct {
		path, name, tagline string
	}{
		{"/ai", "AI", "模型发布与产品动态"},
		{"/technology", "科技", "技术讨论与开源趋势"},
		{"/news", "国内新闻", "要闻与即时消息"},
		{"/social", "社交热点", "社区与视频热议"},
		{"/finance", "财经", "市场快讯与宏观"},
		{"/games", "游戏", "新作与行业动态"},
	}
	sections := make([]map[string]any, 0, len(secMeta))
	for _, sm := range secMeta {
		secID := strings.TrimPrefix(sm.path, "/")
		var ids []string
		for _, src := range signals.SourcesBySection(secID) {
			if src.IsArticle && src.ID != "github" {
				ids = append(ids, src.ID)
			}
		}
		items := make([]map[string]any, 0, 3)
		if len(ids) > 0 {
			rows, err := s.pool.Query(ctx, `select id::text, source, source_key, title, url, image_url, published_at
				from signal_articles where section=$1 and source=any($2)
				order by published_at desc nulls last, id limit 3`, secID, ids)
			if err == nil {
				for rows.Next() {
					var id, sid, sk, tit, u string
					var img *string
					var pub *time.Time
					if rows.Scan(&id, &sid, &sk, &tit, &u, &img, &pub) == nil {
						src, _ := signals.FindSource(sid)
						var pubStr *string
						if pub != nil {
							ps := pub.UTC().Format(time.RFC3339Nano)
							pubStr = &ps
						}
						item := map[string]any{
							"articleId": id, "sourceKey": sk, "title": tit, "url": u,
							"imageUrl": img, "summary": nil, "author": nil, "publishedAt": pubStr,
							"position": len(items) + 1, "platform": src, "section": sm.path,
						}
						if th := s.attachThumb(img); th != nil {
							item["thumbnailUrl"] = *th
						}
						items = append(items, item)
					}
				}
				rows.Close()
			}
		}
		sections = append(sections, map[string]any{"path": sm.path, "name": sm.name, "tagline": sm.tagline, "items": items})
	}
	daily, _ := s.getDailyReport(ctx, "")
	w.Header().Set("Cache-Control", "no-store")
	httpx.WriteJSON(w, http.StatusOK, map[string]any{
		"ranking":     ranking,
		"sections":    sections,
		"latestDaily": daily,
	})
}

func (s *Service) getHotRanking(ctx context.Context) map[string]any {
	var raw json.RawMessage
	var lastErr *string
	if err := s.pool.QueryRow(ctx, `select snapshot, last_error from hot_ranking_state where singleton`).Scan(&raw, &lastErr); err != nil || len(raw) == 0 {
		return map[string]any{"state": "unavailable"}
	}
	var snap map[string]any
	if json.Unmarshal(raw, &snap) != nil {
		return map[string]any{"state": "unavailable"}
	}
	computedAt, _ := snap["computedAt"].(string)
	t, err := time.Parse(time.RFC3339Nano, computedAt)
	if err != nil {
		return map[string]any{"state": "unavailable"}
	}
	age := time.Since(t)
	if age < -time.Minute || age > 48*time.Hour {
		return map[string]any{"state": "unavailable"}
	}
	entries, _ := snap["entries"].([]any)
	var refIDs []string
	for _, ev := range entries {
		em, ok := ev.(map[string]any)
		if !ok {
			continue
		}
		if img, ok := em["imageUrl"].(string); ok && img != "" {
			if th := imgproxy.CreateThumbnailURL(s.cfg.ImgproxyURL, s.cfg.ImgproxySigningSecret, img, 320, 200); th != "" {
				em["thumbnailUrl"] = th
			}
		}
		if refs, ok := em["references"].([]any); ok {
			for _, rv := range refs {
				if rm, ok := rv.(map[string]any); ok {
					if id, ok := rm["id"].(string); ok && httpx.IsUUID(id) {
						refIDs = append(refIDs, id)
					}
				}
			}
		}
	}
	avail := map[string]bool{}
	if len(refIDs) > 0 {
		if rows, err := s.pool.Query(ctx, `select id::text from signal_articles where id=any($1::uuid[])`, refIDs); err == nil {
			for rows.Next() {
				var id string
				if rows.Scan(&id) == nil {
					avail[id] = true
				}
			}
			rows.Close()
		}
	}
	for _, ev := range entries {
		if em, ok := ev.(map[string]any); ok {
			if refs, ok := em["references"].([]any); ok {
				for _, rv := range refs {
					if rm, ok := rv.(map[string]any); ok {
						id, _ := rm["id"].(string)
						rm["available"] = avail[id]
					}
				}
			}
		}
	}
	snap["state"] = "ready"
	snap["delayed"] = (lastErr != nil && *lastErr != "") || age > 30*time.Minute
	return snap
}

func (s *Service) HandleSection(w http.ResponseWriter, r *http.Request) {
	secID := chi.URLParam(r, "section")
	sec, ok := signals.FindSection(secID)
	if !ok {
		httpx.WriteError(w, http.StatusNotFound, "Section not found")
		return
	}
	sources := signals.SourcesBySection(secID)
	if secID == "skills" {
		s.serveSkillsFeed(w, r.Context())
		return
	}
	feeds := s.querySectionFeeds(r.Context(), secID, sources)
	articles, _ := s.apiSvc.QueryArticles(r.Context(), nil, sec.Path, "", nil)
	httpx.WriteJSON(w, http.StatusOK, map[string]any{
		"section":  sec,
		"sources":  sources,
		"feeds":    feeds,
		"articles": articles,
	})
}

func (s *Service) HandleSource(w http.ResponseWriter, r *http.Request) {
	secID := chi.URLParam(r, "section")
	srcID := chi.URLParam(r, "source")
	src, ok := signals.FindSource(srcID)
	if !ok || src.Section != secID {
		httpx.WriteError(w, http.StatusNotFound, "Source not found")
		return
	}
	sec, _ := signals.FindSection(secID)
	feeds := s.querySectionFeeds(r.Context(), secID, []signals.Source{src})
	articles, _ := s.apiSvc.QueryArticles(r.Context(), nil, sec.Path, srcID, nil)
	httpx.WriteJSON(w, http.StatusOK, map[string]any{
		"section":  sec,
		"source":   src,
		"feed":     feeds[srcID],
		"articles": articles,
	})
}

func (s *Service) querySectionFeeds(ctx context.Context, secID string, sources []signals.Source) map[string]any {
	ids := make([]string, len(sources))
	for i, src := range sources {
		ids[i] = src.ID
	}
	itemsBySrc := map[string][]map[string]any{}
	if rows, err := s.pool.Query(ctx, `select article_id::text, source, source_key, title, url, image_url, summary, author, published_at, position
		from hot_items where section=$1 and source=any($2) order by position`, secID, ids); err == nil {
		for rows.Next() {
			var aid, img, sum, auth *string
			var src, sk, tit, u string
			var pub *time.Time
			var pos int
			if rows.Scan(&aid, &src, &sk, &tit, &u, &img, &sum, &auth, &pub, &pos) == nil {
				var pubStr *string
				if pub != nil {
					ps := pub.UTC().Format(time.RFC3339Nano)
					pubStr = &ps
				}
				it := map[string]any{
					"articleId": aid, "sourceKey": sk, "title": tit, "url": u, "imageUrl": img,
					"summary": sum, "author": auth, "publishedAt": pubStr, "position": pos,
				}
				if th := s.attachThumb(img); th != nil {
					it["thumbnailUrl"] = *th
				}
				itemsBySrc[src] = append(itemsBySrc[src], it)
			}
		}
		rows.Close()
	}
	statusBySrc := map[string]map[string]any{}
	if rows, err := s.pool.Query(ctx, `select source, item_count, last_success_at from source_status where source=any($1)`, ids); err == nil {
		for rows.Next() {
			var src string
			var cnt int
			var last time.Time
			if rows.Scan(&src, &cnt, &last) == nil {
				statusBySrc[src] = map[string]any{"itemCount": cnt, "lastSuccessAt": last.UTC().Format(time.RFC3339Nano)}
			}
		}
		rows.Close()
	}
	out := make(map[string]any, len(sources))
	for _, src := range sources {
		items := itemsBySrc[src.ID]
		if len(items) == 0 {
			out[src.ID] = map[string]any{"state": "empty"}
			continue
		}
		if src.ID != "github" && src.ID != "skills-all-time" && src.ID != "skills-trending" {
			sort.SliceStable(items, func(i, j int) bool {
				pi, _ := items[i]["publishedAt"].(*string)
				pj, _ := items[j]["publishedAt"].(*string)
				if pi != nil && pj != nil {
					return *pi > *pj
				}
				return pi != nil
			})
		}
		st, ok := statusBySrc[src.ID]
		if !ok {
			out[src.ID] = map[string]any{"state": "error"}
			continue
		}
		out[src.ID] = map[string]any{"state": "ready", "items": items, "status": st}
	}
	return out
}

func (s *Service) HandleArticle(w http.ResponseWriter, r *http.Request) {
	secID := chi.URLParam(r, "section")
	srcID := chi.URLParam(r, "source")
	slug := chi.URLParam(r, "slug")
	src, ok := signals.FindSource(srcID)
	if !ok || src.Section != secID {
		httpx.WriteError(w, http.StatusNotFound, "Not found")
		return
	}
	norm := shared.NormalizeArticleSlugSegment(slug)
	if norm.Kind == "invalid" {
		httpx.WriteError(w, http.StatusNotFound, "Not found")
		return
	}
	if norm.Kind == "redirect" {
		httpx.WriteJSON(w, http.StatusOK, map[string]any{
			"status":   301,
			"redirect": "/" + secID + "/" + srcID + "/" + norm.CanonicalEncoded,
		})
		return
	}
	ctx := r.Context()
	var removed, visible bool
	if err := s.pool.QueryRow(ctx, `select exists(select 1 from content_tombstones where kind='news' and key=$1),
		exists(select 1 from signal_articles where id=$2::uuid and section=$3 and source=$4)`,
		srcID+"/"+norm.ID, norm.ID, secID, srcID).Scan(&removed, &visible); err != nil {
		httpx.WriteError(w, http.StatusServiceUnavailable, "Unavailable")
		return
	}
	if removed {
		httpx.WriteJSON(w, http.StatusGone, map[string]any{"status": 410})
		return
	}
	if !visible {
		httpx.WriteJSON(w, http.StatusNotFound, map[string]any{"status": 404})
		return
	}
	var id, title, rawURL, sk string
	var img, sum, htmlBody, auth *string
	var pubAt *time.Time
	var firstSeen, lastSeen, contentUpdated time.Time
	var isIndexable bool
	err := s.pool.QueryRow(ctx, `select id::text, source_key, title, url, image_url, summary, content_html, author, published_at, first_seen_at, last_seen_at, content_updated_at, is_indexable
		from signal_articles where id=$1::uuid and section=$2 and source=$3 limit 1`, norm.ID, secID, srcID).
		Scan(&id, &sk, &title, &rawURL, &img, &sum, &htmlBody, &auth, &pubAt, &firstSeen, &lastSeen, &contentUpdated, &isIndexable)
	if err != nil {
		httpx.WriteJSON(w, http.StatusNotFound, map[string]any{"status": 404})
		return
	}
	sanitized := ""
	if htmlBody != nil && *htmlBody != "" {
		sanitized = content.SanitizeArticleHTML(*htmlBody, rawURL)
	}
	sumStr := ""
	if sum != nil {
		sumStr = *sum
	}
	hashInput, _ := json.Marshal([]any{title, sanitized, sumStr})
	sumHash := sha256.Sum256(hashInput)
	summaryKey := "cloudflare-qwen3-30b-a3b-fp8-zh-v2:" + srcID + ":" + id + ":" + hex.EncodeToString(sumHash[:])
	canonPath, _ := shared.CreateArticlePath(srcID, title, id)
	var sameSource []map[string]any
	if rows, err := s.pool.Query(ctx, `select id::text, title, source from signal_articles
		where source=$1 and id<>$2::uuid and is_indexable=true order by published_at desc nulls last, id limit 5`, srcID, id); err == nil {
		for rows.Next() {
			var rid, rtit, rsrc string
			if rows.Scan(&rid, &rtit, &rsrc) == nil {
				rp, _ := shared.CreateArticlePath(rsrc, rtit, rid)
				sameSource = append(sameSource, map[string]any{"id": rid, "title": rtit, "source": rsrc, "path": rp})
			}
		}
		rows.Close()
	}
	var pubStr *string
	if pubAt != nil {
		ps := pubAt.UTC().Format(time.RFC3339Nano)
		pubStr = &ps
	}
	sec, _ := signals.FindSection(secID)
	httpx.WriteJSON(w, http.StatusOK, map[string]any{
		"status":        200,
		"canonicalPath": canonPath,
		"summaryKey":    summaryKey,
		"section":       sec,
		"source":        src,
		"article": map[string]any{
			"id": id, "sourceKey": sk, "title": title, "url": rawURL, "imageUrl": img,
			"thumbnailUrl": s.attachThumb(img), "summary": sum, "contentHtml": sanitized,
			"author": auth, "publishedAt": pubStr, "firstSeenAt": firstSeen.UTC().Format(time.RFC3339Nano),
			"lastSeenAt": lastSeen.UTC().Format(time.RFC3339Nano), "contentUpdatedAt": contentUpdated.UTC().Format(time.RFC3339Nano),
			"isIndexable": isIndexable && signals.CanIndexArticleSource(srcID),
		},
		"sameSource": sameSource,
	})
}

func (s *Service) HandleDaily(w http.ResponseWriter, r *http.Request) {
	date := r.URL.Query().Get("date")
	if date == "" {
		date = chi.URLParam(r, "date")
	}
	if date != "" && !shared.IsReportDate(date) {
		httpx.WriteError(w, http.StatusNotFound, "Not found")
		return
	}
	report, err := s.getDailyReport(r.Context(), date)
	if err != nil {
		httpx.WriteError(w, http.StatusServiceUnavailable, "Unavailable")
		return
	}
	if report == nil {
		httpx.WriteJSON(w, http.StatusNotFound, map[string]any{"report": nil})
		return
	}
	refDate, _ := report["reportDate"].(string)
	archive := s.getDailyArchive(r.Context(), refDate)
	articleLinks := map[string]string{}
	if srcs, ok := report["sources"].([]any); ok && len(srcs) > 0 {
		ids := make([]string, 0, len(srcs))
		meta := map[string]struct{ src, title string }{}
		for _, sv := range srcs {
			if sm, ok := sv.(map[string]any); ok {
				id, _ := sm["id"].(string)
				src, _ := sm["source"].(string)
				tit, _ := sm["title"].(string)
				if httpx.IsUUID(id) {
					ids = append(ids, id)
					meta[id] = struct{ src, title string }{src, tit}
				}
			}
		}
		if len(ids) > 0 {
			if rows, err := s.pool.Query(r.Context(), `select id::text from signal_articles where id=any($1::uuid[])`, ids); err == nil {
				for rows.Next() {
					var id string
					if rows.Scan(&id) == nil {
						m := meta[id]
						if src, ok := signals.FindSource(m.src); ok && src.IsArticle {
							if p, ok := shared.CreateArticlePath(m.src, m.title, id); ok {
								articleLinks[id] = p
							}
						}
					}
				}
				rows.Close()
			}
		}
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{
		"report":       report,
		"archive":      archive,
		"articleLinks": articleLinks,
	})
}

func (s *Service) getDailyReport(ctx context.Context, date string) (map[string]any, error) {
	ck := "report:" + date
	if date == "" {
		ck = "report:latest"
	}
	gen, raw, ok := s.cache.ReadDailyRaw(ctx, ck)
	if ok && raw != "" {
		var w struct {
			Generation string         `json:"generation"`
			Value      map[string]any `json:"value"`
		}
		if json.Unmarshal([]byte(raw), &w) == nil && w.Generation == gen && w.Value != nil {
			return w.Value, nil
		}
	}
	var rd, ws, we, pub time.Time
	var title string
	var contentRaw, sourcesRaw json.RawMessage
	var storyCnt, srcCnt int
	var err error
	if date != "" {
		err = s.pool.QueryRow(ctx, `select report_date,title,content,sources,window_start,window_end,published_at,story_count,source_count
			from daily_reports where report_date=$1::date limit 1`, date).
			Scan(&rd, &title, &contentRaw, &sourcesRaw, &ws, &we, &pub, &storyCnt, &srcCnt)
	} else {
		err = s.pool.QueryRow(ctx, `select report_date,title,content,sources,window_start,window_end,published_at,story_count,source_count
			from daily_reports order by report_date desc limit 1`).
			Scan(&rd, &title, &contentRaw, &sourcesRaw, &ws, &we, &pub, &storyCnt, &srcCnt)
	}
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	var cVal, sVal any
	_ = json.Unmarshal(contentRaw, &cVal)
	_ = json.Unmarshal(sourcesRaw, &sVal)
	report := map[string]any{
		"reportDate":  rd.Format("2006-01-02"),
		"title":       title,
		"content":     cVal,
		"sources":     sVal,
		"windowStart": ws.UTC().Format(time.RFC3339Nano),
		"windowEnd":   we.UTC().Format(time.RFC3339Nano),
		"publishedAt": pub.UTC().Format(time.RFC3339Nano),
		"storyCount":  storyCnt,
		"sourceCount": srcCnt,
	}
	if ok {
		b, _ := httpx.MarshalNoEscape(map[string]any{"generation": gen, "value": report})
		s.cache.WriteDailyRaw(ctx, ck, gen, string(b), 300)
	}
	return report, nil
}

func (s *Service) getDailyArchive(ctx context.Context, date string) map[string]any {
	start := date[:7] + "-01"
	st, _ := time.Parse("2006-01-02", start)
	end := st.AddDate(0, 1, 0).Format("2006-01-02")
	readOne := func(q string, arg string) map[string]any {
		var rd, pub time.Time
		var tit string
		if s.pool.QueryRow(ctx, q, arg).Scan(&rd, &tit, &pub) != nil {
			return nil
		}
		return map[string]any{"report_date": rd.Format("2006-01-02"), "title": tit, "published_at": pub.UTC().Format(time.RFC3339Nano)}
	}
	entries := []map[string]any{}
	if rows, err := s.pool.Query(ctx, `select report_date,title,published_at from daily_reports where report_date>=$1::date and report_date<$2::date order by report_date desc limit 31`, start, end); err == nil {
		for rows.Next() {
			var rd, pub time.Time
			var tit string
			if rows.Scan(&rd, &tit, &pub) == nil {
				entries = append(entries, map[string]any{"report_date": rd.Format("2006-01-02"), "title": tit, "published_at": pub.UTC().Format(time.RFC3339Nano)})
			}
		}
		rows.Close()
	}
	return map[string]any{
		"entries":       entries,
		"previousMonth": readOne(`select report_date,title,published_at from daily_reports where report_date<$1::date order by report_date desc limit 1`, start),
		"nextMonth":     readOne(`select report_date,title,published_at from daily_reports where report_date>=$1::date order by report_date limit 1`, end),
		"previous":      readOne(`select report_date,title,published_at from daily_reports where report_date<$1::date order by report_date desc limit 1`, date),
		"next":          readOne(`select report_date,title,published_at from daily_reports where report_date>$1::date order by report_date limit 1`, date),
	}
}

func (s *Service) HandleAiEvents(w http.ResponseWriter, r *http.Request) {
	rawCursor := r.URL.Query().Get("cursor")
	var afterID, afterDate string
	snapshot := time.Now().UTC().Format(time.RFC3339Nano)
	if rawCursor != "" {
		var err error
		afterID, afterDate, snapshot, err = api.ParseEventCursor(rawCursor)
		if err != nil {
			httpx.WriteError(w, http.StatusNotFound, "Invalid cursor")
			return
		}
	}
	page, err := s.apiSvc.QueryEvents(r.Context(), afterID, afterDate, snapshot)
	if err != nil {
		httpx.WriteError(w, http.StatusServiceUnavailable, "Events unavailable")
		return
	}
	httpx.WriteJSON(w, http.StatusOK, page)
}

func (s *Service) HandleAiEventDetail(w http.ResponseWriter, r *http.Request) {
	slug := chi.URLParam(r, "slug")
	if !shared.ValidEventSlug(slug) {
		httpx.WriteError(w, http.StatusNotFound, "Not found")
		return
	}
	var removed, visible bool
	if err := s.pool.QueryRow(r.Context(), `select exists(select 1 from content_tombstones where kind='event' and key=$1),
		exists(select 1 from ai_events where slug=$1 and status='published')`, slug).Scan(&removed, &visible); err != nil {
		httpx.WriteError(w, http.StatusServiceUnavailable, "Unavailable")
		return
	}
	if removed {
		httpx.WriteJSON(w, http.StatusGone, map[string]any{"status": 410})
		return
	}
	if !visible {
		httpx.WriteJSON(w, http.StatusNotFound, map[string]any{"status": 404})
		return
	}
	var id, title, summary string
	var occ, fp, upd time.Time
	if err := s.pool.QueryRow(r.Context(), `select id::text, title, summary, occurred_at, first_published_at, updated_at
		from ai_events where slug=$1 and status='published' limit 1`, slug).Scan(&id, &title, &summary, &occ, &fp, &upd); err != nil {
		httpx.WriteJSON(w, http.StatusNotFound, map[string]any{"status": 404})
		return
	}
	var sources []map[string]any
	var artIDs []string
	if rows, err := s.pool.Query(r.Context(), `select l.position, a.id::text, a.title, a.url, a.source, a.published_at
		from ai_event_articles l join signal_articles a on a.id=l.article_id where l.event_id=$1::uuid order by l.position`, id); err == nil {
		for rows.Next() {
			var pos int
			var aid, atit, aurl, asrc string
			var apub *time.Time
			if rows.Scan(&pos, &aid, &atit, &aurl, &asrc, &apub) == nil {
				artIDs = append(artIDs, aid)
				var ps *string
				if apub != nil {
					v := apub.UTC().Format(time.RFC3339Nano)
					ps = &v
				}
				ap, _ := shared.CreateArticlePath(asrc, atit, aid)
				sources = append(sources, map[string]any{
					"position": pos, "id": aid, "title": atit, "url": aurl, "source": asrc, "publishedAt": ps, "path": ap,
				})
			}
		}
		rows.Close()
	}
	var related []map[string]any
	if len(artIDs) > 0 {
		if rows, err := s.pool.Query(r.Context(), `select distinct e.id::text, e.slug, e.title, e.occurred_at
			from ai_event_articles l join ai_events e on e.id=l.event_id
			where l.article_id=any($1::uuid[]) and l.event_id<>$2::uuid and e.status='published'
			order by e.occurred_at desc limit 5`, artIDs, id); err == nil {
			for rows.Next() {
				var rid, rslug, rtit string
				var rocc time.Time
				if rows.Scan(&rid, &rslug, &rtit, &rocc) == nil {
					related = append(related, map[string]any{"id": rid, "slug": rslug, "title": rtit, "occurred_at": rocc.UTC().Format(time.RFC3339Nano)})
				}
			}
			rows.Close()
		}
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{
		"status": 200,
		"event": map[string]any{
			"id": id, "slug": slug, "title": title, "summary": summary,
			"occurred_at": occ.UTC().Format(time.RFC3339Nano),
			"first_published_at": fp.UTC().Format(time.RFC3339Nano),
			"updated_at": upd.UTC().Format(time.RFC3339Nano),
		},
		"sources": sources,
		"related": related,
	})
}

var newsEventsPageRe = regexp.MustCompile(`^[1-9]\d{0,4}$`)

func (s *Service) HandleNewsEvents(w http.ResponseWriter, r *http.Request) {
	rawPage := r.URL.Query().Get("page")
	page := 1
	if rawPage != "" {
		if !newsEventsPageRe.MatchString(rawPage) {
			httpx.WriteError(w, http.StatusNotFound, "Not found")
			return
		}
		page, _ = strconv.Atoi(rawPage)
	}
	rows, err := s.pool.Query(r.Context(), `select t.id::text, t.title, max(n.reported_at) as latest, count(distinct n.id)::int as nodes
		from private.news_events t join private.news_event_nodes n on n.event_id=t.id
		join private.news_event_evidence e on e.node_id=n.id
		join private.news_event_inputs i on i.id=e.input_id and i.version=e.version and i.status<>'withdrawn'
		group by t.id having count(distinct n.id)>=2 order by latest desc, t.id limit 51 offset $1`, (page-1)*50)
	if err != nil {
		httpx.WriteError(w, http.StatusServiceUnavailable, "Unavailable")
		return
	}
	defer rows.Close()
	items := make([]map[string]any, 0)
	for rows.Next() {
		var id, tit string
		var latest time.Time
		var nodes int
		if rows.Scan(&id, &tit, &latest, &nodes) == nil {
			items = append(items, map[string]any{"id": id, "title": tit, "latest": latest.UTC().Format(time.RFC3339Nano), "nodes": nodes})
		}
	}
	hasNext := len(items) > 50
	if hasNext {
		items = items[:50]
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"items": items, "page": page, "hasNext": hasNext})
}

func (s *Service) HandleNewsEventDetail(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	if !httpx.IsUUID(id) {
		httpx.WriteError(w, http.StatusNotFound, "Not found")
		return
	}
	entries, err := s.apiSvc.QueryNewsEventEntries(r.Context(), id)
	if err != nil || len(entries) == 0 {
		httpx.WriteError(w, http.StatusNotFound, "Not found")
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"id": id, "title": entries[0]["title"], "entries": entries})
}

func (s *Service) serveSkillsFeed(w http.ResponseWriter, ctx context.Context) {
	srcs := signals.SourcesBySection("skills")
	feeds := s.querySectionFeeds(ctx, "skills", srcs)
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"feeds": feeds})
}

func (s *Service) HandleSkills(w http.ResponseWriter, r *http.Request) {
	s.serveSkillsFeed(w, r.Context())
}

func (s *Service) HandleSkillDetail(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimPrefix(chi.URLParam(r, "*"), "/")
	if !shared.ValidSkillID(id) {
		httpx.WriteError(w, http.StatusNotFound, "Not found")
		return
	}
	var sd struct {
		SkillID         string     `json:"skillId"`
		Name            string     `json:"name"`
		Source          string     `json:"source"`
		SourceType      string     `json:"sourceType"`
		UpstreamURL     string     `json:"upstreamUrl"`
		InstallURL      *string    `json:"installUrl"`
		Description     *string    `json:"description"`
		SkillMarkdown   *string    `json:"skillMarkdown"`
		ContentHTML     *string    `json:"contentHtml"`
		TotalInstalls   *int64     `json:"totalInstalls"`
		ContentHash     *string    `json:"contentHash"`
		DetailState     string     `json:"detailState"`
		FirstSeenAt     time.Time  `json:"firstSeenAt"`
		LastSeenAt      time.Time  `json:"lastSeenAt"`
		ContentSyncedAt *time.Time `json:"contentSyncedAt"`
	}
	err := s.pool.QueryRow(r.Context(), `select skill_id, name, source, source_type, upstream_url, install_url, description,
		skill_markdown, content_html, total_installs, content_hash, detail_state, first_seen_at, last_seen_at, content_synced_at
		from skill_details where skill_id=$1 limit 1`, id).
		Scan(&sd.SkillID, &sd.Name, &sd.Source, &sd.SourceType, &sd.UpstreamURL, &sd.InstallURL, &sd.Description,
			&sd.SkillMarkdown, &sd.ContentHTML, &sd.TotalInstalls, &sd.ContentHash, &sd.DetailState,
			&sd.FirstSeenAt, &sd.LastSeenAt, &sd.ContentSyncedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		httpx.WriteError(w, http.StatusNotFound, "Not found")
		return
	}
	if err != nil {
		httpx.WriteError(w, http.StatusServiceUnavailable, "Unavailable")
		return
	}
	related := make([]map[string]any, 0, 4)
	if rows, err := s.pool.Query(r.Context(), `select skill_id, name from skill_details where source=$1 and skill_id<>$2 order by name limit 4`, sd.Source, id); err == nil {
		for rows.Next() {
			var rid, rname string
			if rows.Scan(&rid, &rname) == nil {
				related = append(related, map[string]any{"skillId": rid, "name": rname, "path": shared.SkillPath(rid)})
			}
		}
		rows.Close()
	}
	if sd.ContentHTML != nil && *sd.ContentHTML != "" {
		san := content.SanitizeArticleHTML(*sd.ContentHTML, sd.UpstreamURL)
		sd.ContentHTML = &san
	}
	mdVal := ""
	if sd.SkillMarkdown != nil {
		mdVal = *sd.SkillMarkdown
	}
	hashBytes, _ := json.Marshal(map[string]any{"id": id, "title": sd.Name, "content": mdVal})
	sumHash := sha256.Sum256(hashBytes)
	summaryKey := "skill:cloudflare-qwen3-30b-a3b-fp8-skill-zh-v2:" + hex.EncodeToString(sumHash[:])
	feeds := s.querySectionFeeds(r.Context(), "skills", signals.SourcesBySection("skills"))
	httpx.WriteJSON(w, http.StatusOK, map[string]any{
		"skill":      sd,
		"related":    related,
		"feeds":      feeds,
		"summaryKey": summaryKey,
	})
}

var (
	lbTitleRe    = regexp.MustCompile(`\[No\.(\d+)\s+评分:\s*([\d.]+)\]\s+([^·]+)\s*·\s*(.+)`)
	lbCoverageRe = regexp.MustCompile(`评测覆盖[：:]\s*(\d+)\s*项评测\s*·\s*覆盖率\s*(\d+)%`)
	lbScoreRe    = regexp.MustCompile(`(编程|科研|专业办公|知识问答|真人盲选)[：:]\s*([\d.]+)分(?:\s*\(([^)]+)\))?`)
	lbCachedRe   = regexp.MustCompile(`缓存:\s*[¥$]([\d.]+)`)
	lbInputRe    = regexp.MustCompile(`输入:\s*[¥$]([\d.]+)`)
	lbOutputRe   = regexp.MustCompile(`输出:\s*[¥$]([\d.]+)`)
	lbOvScoreRe  = regexp.MustCompile(`综合评分\s*([\d.]+)`)
	lbOvRankRe   = regexp.MustCompile(`\(第\s*(\d+)\s*名\)`)
	lbOvNameRe   = regexp.MustCompile(`【总览】\s*(.+?)\s*综合评分`)
	lbTagPrefix  = regexp.MustCompile(`【.*?】`)
	htmlTagRe    = regexp.MustCompile(`<[^>]+>`)
	lbRowRe      = regexp.MustCompile(`(?s)<tr style="border-bottom: 1px solid #eee;">(.*?)</tr>`)
	lbNameRe     = regexp.MustCompile(`(?s)<a href="([^"]+)"[^>]*>(.*?)</a>.*?<small[^>]*>(.*?)</small>`)
	lbTdRe       = regexp.MustCompile(`(?s)<td[^>]*>(.*?)</td>`)
	lbLiRe       = regexp.MustCompile(`(?s)<li>(.*?)</li>`)
)

func parseLBHTML(html string) (map[string]any, map[string]any, map[string]any) {
	plain := htmlTagRe.ReplaceAllString(html, " ")
	var cov map[string]any
	if m := lbCoverageRe.FindStringSubmatch(plain); len(m) == 3 {
		cnt, _ := strconv.Atoi(m[1])
		pct, _ := strconv.Atoi(m[2])
		cov = map[string]any{"count": cnt, "percentage": pct}
	}
	scores := map[string]any{}
	for _, m := range lbScoreRe.FindAllStringSubmatch(plain, -1) {
		entry := map[string]any{"score": m[2]}
		if m[3] != "" {
			entry["rank"] = m[3]
		}
		scores[m[1]] = entry
	}
	var pricing map[string]any
	if !strings.Contains(html, "暂无官方按量") && !strings.Contains(html, "暂无官方价格") {
		cm := lbCachedRe.FindStringSubmatch(html)
		im := lbInputRe.FindStringSubmatch(html)
		om := lbOutputRe.FindStringSubmatch(html)
		if len(cm) > 1 || len(im) > 1 || len(om) > 1 {
			pricing = map[string]any{"currency": "CNY"}
			if len(cm) > 1 {
				if v, err := strconv.ParseFloat(cm[1], 64); err == nil {
					pricing["cached"] = fmt.Sprintf("%.2f", v)
				}
			}
			if len(im) > 1 {
				if v, err := strconv.ParseFloat(im[1], 64); err == nil {
					pricing["input"] = fmt.Sprintf("%.2f", v)
				}
			}
			if len(om) > 1 {
				if v, err := strconv.ParseFloat(om[1], 64); err == nil {
					pricing["output"] = fmt.Sprintf("%.2f", v)
				}
			}
		}
	}
	return cov, scores, pricing
}

func (s *Service) HandleLeaderboard(w http.ResponseWriter, r *http.Request) {
	cat := r.URL.Query().Get("category")
	if cat == "" {
		cat = "overall"
	}
	validCats := map[string]string{"overall": "", "coding": "/coding", "reasoning": "/reasoning", "professional": "/professional", "knowledge": "/knowledge"}
	sub, ok := validCats[cat]
	if !ok {
		httpx.WriteError(w, http.StatusBadRequest, "Invalid category")
		return
	}
	ck := "rss-site:leaderboard:v1:" + cat
	var cached []map[string]any
	if s.cache.GetJSON(r.Context(), ck, &cached) && cached != nil {
		httpx.WriteJSON(w, http.StatusOK, map[string]any{"category": cat, "items": cached})
		return
	}
	reqCtx, cancel := context.WithTimeout(r.Context(), 8*time.Second)
	defer cancel()
	req, _ := http.NewRequestWithContext(reqCtx, http.MethodGet, s.cfg.RSSHubBaseURL+"/aihot/leaderboard"+sub+"?format=json", nil)
	resp, err := s.httpCli.Do(req)
	if err != nil || resp.StatusCode != http.StatusOK {
		if resp != nil {
			_ = resp.Body.Close()
		}
		httpx.WriteJSON(w, http.StatusOK, map[string]any{"category": cat, "items": []any{}})
		return
	}
	defer resp.Body.Close()
	raw, _ := io.ReadAll(io.LimitReader(resp.Body, 4<<20))
	var feed struct {
		Items []struct {
			URL           string   `json:"url"`
			Title         string   `json:"title"`
			ContentHTML   string   `json:"content_html"`
			DatePublished string   `json:"date_published"`
			Tags          []string `json:"tags"`
		} `json:"items"`
	}
	if json.Unmarshal(raw, &feed) != nil {
		httpx.WriteJSON(w, http.StatusOK, map[string]any{"category": cat, "items": []any{}})
		return
	}
	items := make([]map[string]any, 0, len(feed.Items))
	for _, it := range feed.Items {
		parts := strings.Split(it.URL, "/")
		slug := parts[len(parts)-1]
		tm := lbTitleRe.FindStringSubmatch(it.Title)
		name, creator, score, rank := it.Title, "AI Lab", "0.0", 0
		if len(tm) == 5 {
			rank, _ = strconv.Atoi(tm[1])
			score = tm[2]
			name = strings.TrimSpace(tm[3])
			creator = strings.TrimSpace(tm[4])
		}
		cov, scores, pricing := parseLBHTML(it.ContentHTML)
		tags := it.Tags
		if tags == nil {
			tags = []string{}
		}
		item := map[string]any{
			"slug": slug, "name": name, "creator": creator, "overallScore": score,
			"rank": rank, "releasedAt": it.DatePublished, "scores": scores, "tags": tags, "url": "/leaderboard/" + slug,
		}
		if cov != nil {
			item["coverage"] = cov
		}
		if pricing != nil {
			item["pricing"] = pricing
		}
		items = append(items, item)
	}
	sort.SliceStable(items, func(i, j int) bool {
		ri, _ := items[i]["rank"].(int)
		rj, _ := items[j]["rank"].(int)
		if ri == 0 {
			ri = 1 << 30
		}
		if rj == 0 {
			rj = 1 << 30
		}
		return ri < rj
	})
	s.cache.SetJSON(r.Context(), ck, items, 4*time.Hour)
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"category": cat, "items": items})
}

func (s *Service) HandleLeaderboardDetail(w http.ResponseWriter, r *http.Request) {
	slug := chi.URLParam(r, "slug")
	if !shared.IsLeaderboardSlug(slug) {
		httpx.WriteError(w, http.StatusNotFound, "Not found")
		return
	}
	ck := "rss-site:leaderboard-detail:v1:" + slug
	var cached map[string]any
	if s.cache.GetJSON(r.Context(), ck, &cached) && cached != nil {
		httpx.WriteJSON(w, http.StatusOK, cached)
		return
	}
	reqCtx, cancel := context.WithTimeout(r.Context(), 8*time.Second)
	defer cancel()
	req, _ := http.NewRequestWithContext(reqCtx, http.MethodGet, s.cfg.RSSHubBaseURL+"/aihot/model/"+slug+"?format=json", nil)
	resp, err := s.httpCli.Do(req)
	if err != nil {
		httpx.WriteError(w, http.StatusServiceUnavailable, "Unavailable")
		return
	}
	defer resp.Body.Close()
	if resp.StatusCode == http.StatusNotFound {
		httpx.WriteError(w, http.StatusNotFound, "Not found")
		return
	}
	if resp.StatusCode != http.StatusOK {
		httpx.WriteError(w, http.StatusServiceUnavailable, "Unavailable")
		return
	}
	raw, _ := io.ReadAll(io.LimitReader(resp.Body, 4<<20))
	var feed struct {
		Items []struct {
			Title         string   `json:"title"`
			ContentHTML   string   `json:"content_html"`
			DatePublished string   `json:"date_published"`
			Tags          []string `json:"tags"`
		} `json:"items"`
	}
	if json.Unmarshal(raw, &feed) != nil || len(feed.Items) == 0 {
		httpx.WriteError(w, http.StatusServiceUnavailable, "Unavailable")
		return
	}
	ov := feed.Items[0]
	score := "—"
	if m := lbOvScoreRe.FindStringSubmatch(ov.Title); len(m) > 1 {
		score = m[1]
	}
	rank := 0
	if m := lbOvRankRe.FindStringSubmatch(ov.Title); len(m) > 1 {
		rank, _ = strconv.Atoi(m[1])
	}
	name := slug
	if m := lbOvNameRe.FindStringSubmatch(ov.Title); len(m) > 1 {
		name = strings.TrimSpace(m[1])
	}
	creator := "AI Lab"
	for _, t := range ov.Tags {
		if t != "总览" {
			creator = t
			break
		}
	}
	cov, scores, pricing := parseLBHTML(ov.ContentHTML)
	var evSections []map[string]any
	var unmeasured []string
	for _, sec := range feed.Items[1:] {
		if strings.Contains(sec.ContentHTML, "尚未取得有效成绩") || strings.Contains(sec.ContentHTML, "尚未成效") {
			for _, lm := range lbLiRe.FindAllStringSubmatch(sec.ContentHTML, -1) {
				if t := strings.TrimSpace(lm[1]); t != "" {
					unmeasured = append(unmeasured, t)
				}
			}
			continue
		}
		var bms []map[string]any
		for _, rm := range lbRowRe.FindAllStringSubmatch(sec.ContentHTML, -1) {
			row := rm[1]
			nm := lbNameRe.FindStringSubmatch(row)
			tds := lbTdRe.FindAllStringSubmatch(row, -1)
			if len(nm) == 4 && len(tds) >= 3 {
				cell := func(i int) string {
					if i >= len(tds) {
						return ""
					}
					return strings.TrimSpace(htmlTagRe.ReplaceAllString(tds[i][1], ""))
				}
				bm := map[string]any{
					"url": nm[1], "name": strings.TrimSpace(nm[2]), "evaluator": strings.TrimSpace(nm[3]),
					"rawScore": cell(1), "capabilityScore": cell(2),
				}
				if r := cell(3); r != "" {
					bm["rank"] = r
				}
				if cfg := cell(4); cfg != "" {
					bm["config"] = cfg
				}
				bms = append(bms, bm)
			}
		}
		if len(bms) > 0 {
			domain := "评测"
			if len(sec.Tags) > 0 {
				domain = sec.Tags[0]
			}
			evSections = append(evSections, map[string]any{
				"domain": domain, "title": strings.TrimSpace(lbTagPrefix.ReplaceAllString(sec.Title, "")),
				"count": len(bms), "benchmarks": bms,
			})
		}
	}
	if evSections == nil {
		evSections = []map[string]any{}
	}
	if unmeasured == nil {
		unmeasured = []string{}
	}
	detail := map[string]any{
		"slug": slug, "name": name, "creator": creator, "overallScore": score,
		"rank": rank, "releasedAt": ov.DatePublished, "scores": scores,
		"evidenceSections": evSections, "unmeasuredBenchmarks": unmeasured,
	}
	if cov != nil {
		detail["coverage"] = cov
	}
	if pricing != nil {
		detail["pricing"] = pricing
	}
	s.cache.SetJSON(r.Context(), ck, detail, 4*time.Hour)
	httpx.WriteJSON(w, http.StatusOK, detail)
}

func (s *Service) HandleGitHub(w http.ResponseWriter, r *http.Request) {
	gh, _ := signals.FindSource("github")
	feeds := s.querySectionFeeds(r.Context(), "technology", []signals.Source{gh})
	articles, _ := s.apiSvc.QueryArticles(r.Context(), nil, "/technology", "github", nil)
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"feed": feeds["github"], "articles": articles})
}

func (s *Service) HandleArchive(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	secParam := q.Get("section")
	srcParam := q.Get("source")
	rawCursor := q.Get("cursor")
	if srcParam == "github" {
		httpx.WriteError(w, http.StatusNotFound, "Not found")
		return
	}
	secPath, srcID, _, err := api.ParseArticleFilter(secParam, srcParam, "")
	if err != nil || secPath == "" {
		httpx.WriteError(w, http.StatusNotFound, "Not found")
		return
	}
	if rawCursor == "" {
		httpx.WriteError(w, http.StatusBadRequest, "Missing cursor")
		return
	}
	cursor, err := api.ParseHomeCursor(rawCursor)
	if err != nil {
		httpx.WriteError(w, http.StatusNotFound, "Invalid cursor")
		return
	}
	page, err := s.apiSvc.QueryArticles(r.Context(), cursor, secPath, srcID, nil)
	if err != nil {
		httpx.WriteError(w, http.StatusServiceUnavailable, "Unavailable")
		return
	}
	secMeta, _ := signals.FindSection(strings.TrimPrefix(secPath, "/"))
	var srcMeta any
	if srcID != "" {
		if m, ok := signals.FindSource(srcID); ok {
			srcMeta = m
		}
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{
		"section": secMeta,
		"source":  srcMeta,
		"page":    page,
	})
}
