package cron

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/ljh12138164/rss-site/apps/api-go/internal/cache"
	"github.com/ljh12138164/rss-site/apps/api-go/internal/config"
	"github.com/ljh12138164/rss-site/apps/api-go/internal/httpx"
	"github.com/ljh12138164/rss-site/apps/api-go/internal/ingestion"
	"github.com/ljh12138164/rss-site/apps/api-go/internal/shared"
	"github.com/ljh12138164/rss-site/apps/api-go/internal/signals"
)

type Service struct {
	pool    *pgxpool.Pool
	cache   *cache.Store
	cfg     config.Config
	httpCli *http.Client
	news    *newsEventRunner
}

func NewService(pool *pgxpool.Pool, store *cache.Store, cfg config.Config) *Service {
	cli := &http.Client{Timeout: 120 * time.Second}
	return &Service{
		pool:    pool,
		cache:   store,
		cfg:     cfg,
		httpCli: cli,
		news:    newNewsEventRunner(cfg.NewsVectorDir, cfg.MacEmbeddingURL, cli),
	}
}

func (s *Service) UpdateContent(ctx context.Context, sc cache.RevalidationScope, publicationID string, extraPaths []string, durable bool) (paths []string, cacheInvalidated bool, pubAccepted bool, err error) {
	if publicationID == "" {
		publicationID = httpx.NewUUID()
	}
	scopes := cache.AffectedListScopes(sc)
	listsOK := s.cache.InvalidateListCaches(ctx, scopes)
	dailyOK := true
	if sc.DailyReportDate != "" {
		dailyOK = s.cache.InvalidateDailyCache(ctx)
	}
	cacheInvalidated = listsOK && dailyOK
	paths, err = cache.ResolveRevalidationPaths(sc)
	if err != nil {
		return nil, cacheInvalidated, false, err
	}
	if !dailyOK {
		return paths, cacheInvalidated, false, nil
	}
	seen := make(map[string]bool, len(paths))
	for _, p := range paths {
		seen[p] = true
	}
	for _, ep := range extraPaths {
		if ep != "" && !seen[ep] {
			seen[ep] = true
			paths = append(paths, ep)
		}
	}
	s.cache.InvalidateSitemapCache(ctx)
	if durable {
		res := s.cache.PublishContent(ctx, paths, publicationID)
		accepted := res.Cloudflare.Status != "failed" && res.Prewarm.Status != "failed" && res.IndexNow.Status != "failed" && res.Baidu.Status != "failed"
		return paths, cacheInvalidated, accepted, nil
	}
	go func(p []string, pid string) {
		bgCtx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
		defer cancel()
		s.cache.PublishContent(bgCtx, p, pid)
	}(paths, publicationID)
	return paths, cacheInvalidated, true, nil
}

func (s *Service) authorize(w http.ResponseWriter, r *http.Request) bool {
	if !httpx.MatchesBearerToken(r, s.cfg.CronSecret) {
		httpx.WriteError(w, http.StatusUnauthorized, "Unauthorized")
		return false
	}
	return true
}

func (s *Service) HandleVerify(w http.ResponseWriter, r *http.Request) {
	if !s.authorize(w, r) {
		return
	}
	srcID := chi.URLParam(r, "source")
	src, ok := signals.FindSource(srcID)
	if !ok {
		httpx.WriteError(w, http.StatusBadRequest, "invalid_input")
		return
	}
	var body struct {
		BatchID   string `json:"batchId"`
		ItemCount int    `json:"itemCount"`
	}
	if err := httpx.ReadJSON(w, r, 16*1024, &body); err != nil || !httpx.IsUUID(body.BatchID) || body.ItemCount < 1 {
		httpx.WriteError(w, http.StatusBadRequest, "invalid_input")
		return
	}
	var verNum string
	if err := s.pool.QueryRow(r.Context(), `show server_version_num`).Scan(&verNum); err != nil || len(verNum) < 6 || !strings.HasPrefix(verNum, "18") {
		httpx.WriteError(w, http.StatusServiceUnavailable, "target_verification_failed")
		return
	}
	var runStatus, statusBatch, statusSec *string
	var runCount, statusCount *int
	var storedCount, rankedCount, persistedCount, publishedCount int
	err := s.pool.QueryRow(r.Context(), `
		select
			max(run.status), max(run.item_count)::integer,
			max(ss.last_batch_id::text), max(ss.section), max(ss.item_count)::integer,
			count(item.id)::integer,
			count(item.id) filter (where item.section=$1 and item.position>0 and length(btrim(item.title))>0 and item.url ~ '^https?://')::integer,
			count(a.id) filter (where a.section=$1 and a.source=$2 and a.source_key=item.source_key and length(btrim(a.title))>0 and a.url ~ '^https?://')::integer,
			count(item.id) filter (where item.published_at is not null)::integer
		from public.ingestion_runs run
		left join public.source_status ss on ss.source=run.source
		left join public.hot_items item on item.source=run.source and item.batch_id=run.id
		left join public.signal_articles a on a.id=item.article_id
		where run.id=$3::uuid and run.source=$2`,
		src.Section, src.ID, body.BatchID).Scan(&runStatus, &runCount, &statusBatch, &statusSec, &statusCount,
		&storedCount, &rankedCount, &persistedCount, &publishedCount)
	if err != nil {
		httpx.WriteError(w, http.StatusServiceUnavailable, "target_verification_failed")
		return
	}
	matches := runStatus != nil && *runStatus == "succeeded" &&
		runCount != nil && *runCount == body.ItemCount &&
		statusBatch != nil && *statusBatch == body.BatchID &&
		statusSec != nil && *statusSec == src.Section &&
		statusCount != nil && *statusCount == body.ItemCount &&
		storedCount == body.ItemCount && rankedCount == body.ItemCount && persistedCount == body.ItemCount
	needsPub := src.Section == "social" || src.Section == "finance" || src.Section == "games"
	if !matches || (needsPub && publishedCount == 0) {
		httpx.WriteError(w, http.StatusServiceUnavailable, "target_verification_failed")
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"verified": true, "databaseMajor": 18})
}

func (s *Service) HandleIngest(sectionFilter string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if !s.authorize(w, r) {
			return
		}
		srcID := chi.URLParam(r, "source")
		if sectionFilter == "juejin" {
			srcID = "juejin"
			sectionFilter = ""
		}
		src, ok := signals.FindSource(srcID)
		if !ok || (sectionFilter != "" && src.Section != sectionFilter) {
			httpx.WriteError(w, http.StatusNotFound, "Unknown signal source")
			return
		}
		res, err := ingestion.RunPipeline(r.Context(), src, ingestion.PipelineOptions{
			Pool:          s.pool,
			RSSHubBaseURL: s.cfg.RSSHubBaseURL,
			HTTPClient:    s.httpCli,
			OnRevalidate: func(ctx context.Context, section, source string, events, skills []string, batchID string) (bool, error) {
				_, ok, _, err := s.UpdateContent(ctx, cache.RevalidationScope{
					Section:    "/" + section,
					Source:     source,
					EventSlugs: events,
					SkillIDs:   skills,
				}, batchID, nil, false)
				return ok, err
			},
		})
		if err != nil {
			httpx.WriteError(w, http.StatusBadGateway, "Signal ingestion failed")
			return
		}
		httpx.WriteJSON(w, http.StatusOK, res)
	}
}

func (s *Service) HandleMaintenance(w http.ResponseWriter, r *http.Request) {
	if !s.authorize(w, r) {
		return
	}
	task := chi.URLParam(r, "task")
	ctx := r.Context()
	switch task {
	case "zhihu-cookie":
		res, err := ingestion.RefreshBusinessCookie(ctx, s.pool, s.cfg, s.httpCli)
		if err != nil {
			code := "request_failed"
			var re *ingestion.RefreshError
			if errors.As(err, &re) {
				code = re.Code
			}
			httpx.WriteJSON(w, http.StatusBadGateway, map[string]string{"error": "Cookie refresh failed", "code": code})
			return
		}
		status := http.StatusOK
		if res.Status == "deployment_pending" {
			status = http.StatusAccepted
		}
		httpx.WriteJSON(w, status, res)
	case "news-events":
		batch, err := s.news.runBatch(ctx, s.pool)
		if err != nil {
			httpx.WriteError(w, http.StatusServiceUnavailable, "Maintenance failed")
			return
		}
		if batch.Advanced > 0 {
			s.cache.InvalidateListCaches(ctx, []string{"section:news"})
			s.cache.InvalidateSitemapCache(ctx)
			pid := httpx.NewUUID()
			go func() {
				bgCtx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
				defer cancel()
				s.cache.PublishContent(bgCtx, []string{"/news", "/news/events", "/sitemap.xml", "/sitemap/shard-0.xml"}, pid)
			}()
		}
		status := http.StatusOK
		if batch.Retries > 0 {
			status = http.StatusServiceUnavailable
		}
		httpx.WriteJSON(w, status, batch)
	case "search-embeddings":
		res, err := s.news.processArticleEmbeddings(ctx, s.pool)
		if err != nil {
			httpx.WriteError(w, http.StatusServiceUnavailable, "Maintenance failed")
			return
		}
		status := http.StatusOK
		if res["failed"] > 0 && res["embedded"] == 0 && res["reused"] == 0 && res["touched"] == 0 {
			status = http.StatusServiceUnavailable
		}
		httpx.WriteJSON(w, status, res)
	case "retention":
		res, err := s.retainBusinessData(ctx)
		if err != nil {
			httpx.WriteError(w, http.StatusServiceUnavailable, "Maintenance failed")
			return
		}
		httpx.WriteJSON(w, http.StatusOK, res)
	case "hot-ranking-log-retention":
		if _, err := s.pool.Exec(ctx, `delete from private.hot_ranking_generations where recorded_at < now() - interval '24 hours'`); err != nil {
			httpx.WriteError(w, http.StatusServiceUnavailable, "Maintenance failed")
			return
		}
		httpx.WriteJSON(w, http.StatusOK, map[string]string{"status": "retained"})
	case "publication-outbox":
		res, err := s.drainOutbox(ctx)
		if err != nil {
			httpx.WriteError(w, http.StatusServiceUnavailable, "Maintenance failed")
			return
		}
		httpx.WriteJSON(w, http.StatusOK, res)
	default:
		httpx.WriteError(w, http.StatusNotFound, "Unknown maintenance task")
	}
}

func (s *Service) retainBusinessData(ctx context.Context) (map[string]any, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	var locked bool
	if err := tx.QueryRow(ctx, `select pg_try_advisory_xact_lock(734105982)`).Scan(&locked); err != nil {
		return nil, err
	}
	if !locked {
		return map[string]any{"status": "busy"}, nil
	}
	_, _ = tx.Exec(ctx, `select set_config('app.retention_cleanup', 'on', true)`)
	deleted := map[string]int{}
	var affected []string
	seenSec := map[string]bool{}
	if rows, err := tx.Query(ctx, `delete from public.hot_items where last_seen_at < now() - $1::int * interval '1 day' returning section`, shared.RetentionDays); err == nil {
		for rows.Next() {
			var sec string
			if rows.Scan(&sec) == nil {
				deleted["staleHotItems"]++
				if !seenSec[sec] {
					seenSec[sec] = true
					affected = append(affected, sec)
				}
			}
		}
		rows.Close()
	}
	execCount := func(key, q string, args ...any) {
		if tag, err := tx.Exec(ctx, q, args...); err == nil {
			deleted[key] = int(tag.RowsAffected())
		}
	}
	execCount("articles", `with exp as (
		select id from public.signal_articles a where a.is_pinned=false and a.last_seen_at < now() - $1::int * interval '1 day'
			and not exists(select 1 from public.hot_items h where h.article_id=a.id)
			and not exists(select 1 from public.ai_event_articles ea where ea.article_id=a.id)
			and not exists(select 1 from public.ai_events e where e.auto_article_id=a.id)
		order by a.last_seen_at limit 1000)
		delete from public.signal_articles a using exp where a.id=exp.id`, shared.RetentionDays)
	execCount("ingestionRuns", `delete from public.ingestion_runs r where r.started_at < now() - $1::int * interval '1 day'
		and not exists(select 1 from public.hot_items h where h.batch_id=r.id)
		and not exists(select 1 from public.source_status ss where ss.last_batch_id=r.id)`, shared.IngestionRunRetentionDays)
	execCount("aiModels", `delete from public.ai_models m where m.last_seen_at < now() - $1::int * interval '1 day'
		and exists(select 1 from public.ai_models r where r.last_seen_at >= now() - $1::int * interval '1 day')`, shared.RetentionDays)
	execCount("skillDetails", `delete from public.skill_details s where s.last_seen_at < now() - $1::int * interval '1 day'
		and not exists(select 1 from public.hot_items h where h.section='skills' and h.source_key=s.skill_id)`, shared.RetentionDays)
	execCount("tombstones", `with exp as (select kind, key from public.content_tombstones where kind='news' and removed_at < now() - $1::int * interval '1 day' order by removed_at limit 2000)
		delete from public.content_tombstones t using exp where t.kind=exp.kind and t.key=exp.key`, shared.TombstoneRetentionDays)
	execCount("deadOutbox", `delete from private.publication_outbox where attempts>=20 and next_attempt_at < now() - interval '7 days'`)
	execCount("articleEmbeddings", `with exp as (select e.article_id from private.article_embeddings e join public.signal_articles a on a.id=e.article_id
		where coalesce(a.published_at,a.first_seen_at) < now() - $1::int * interval '1 day'
		order by coalesce(a.published_at,a.first_seen_at), e.article_id limit 500)
		delete from private.article_embeddings e using exp where e.article_id=exp.article_id`, shared.ArticleEmbeddingRetentDays)

	var evicted []string
	if rows, err := tx.Query(ctx, `with stale as (select id from private.news_event_inputs where status in ('pending','running')
		and (article_id is null or reported_at < now() - $1::int * interval '1 day' or failures >= $2) order by reported_at limit 2000)
		update private.news_event_inputs i set status='withdrawn', token=null, lease_until=null from stale where i.id=stale.id returning i.id::text`, shared.RetentionDays, maxNewsFailures); err == nil {
		for rows.Next() {
			deleted["withdrawnNewsInputs"]++
		}
		rows.Close()
	}
	if rows, err := tx.Query(ctx, `with exp as (select v.input_id from private.news_event_vectors v join private.news_event_inputs i on i.id=v.input_id
		where i.reported_at < now() - $1::int * interval '1 day' limit 2000)
		delete from private.news_event_vectors v using exp where v.input_id=exp.input_id returning v.input_id::text`, shared.RetentionDays); err == nil {
		for rows.Next() {
			var id string
			if rows.Scan(&id) == nil {
				deleted["newsEventVectors"]++
				evicted = append(evicted, id)
			}
		}
		rows.Close()
	}
	if rows, err := tx.Query(ctx, `with exp as (select i.id from private.news_event_inputs i where i.article_id is null and i.status in ('single','dismissed','withdrawn')
		and not exists(select 1 from private.news_event_evidence e where e.input_id=i.id)
		and not exists(select 1 from private.news_event_inputs r where r.status='review' and (r.suggestion->'candidates') @> jsonb_build_array(jsonb_build_object('id',i.id)))
		order by i.reported_at limit 2000)
		delete from private.news_event_inputs i using exp where i.id=exp.id returning i.id::text`); err == nil {
		for rows.Next() {
			var id string
			if rows.Scan(&id) == nil {
				deleted["newsEventInputs"]++
				evicted = append(evicted, id)
			}
		}
		rows.Close()
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	deleted["vectorFiles"] = s.news.pruneDisk(ctx, s.pool, evicted)
	if deleted["staleHotItems"] > 0 && len(affected) > 0 {
		scopes := make([]string, len(affected))
		for i, sec := range affected {
			if sec == "skills" {
				scopes[i] = "skills"
			} else {
				scopes[i] = "section:" + sec
			}
		}
		s.cache.InvalidateListCaches(ctx, scopes)
	}
	if deleted["articles"] > 0 || deleted["skillDetails"] > 0 {
		s.cache.InvalidateSitemapCache(ctx)
		paths := []string{"/sitemap.xml"}
		if deleted["skillDetails"] > 0 {
			paths = append(paths, "/sitemap/shard-0.xml")
		}
		pid := httpx.NewUUID()
		go func() {
			bgCtx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
			defer cancel()
			s.cache.PublishContent(bgCtx, paths, pid)
		}()
	}
	return map[string]any{"status": "retained", "deleted": deleted, "affectedSections": affected}, nil
}

func (s *Service) drainOutbox(ctx context.Context) (map[string]int, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	rows, err := tx.Query(ctx, `with claimed as (
		select id from private.publication_outbox where next_attempt_at<=now() order by next_attempt_at limit 20 for update skip locked
	) update private.publication_outbox o set attempts=o.attempts+1, next_attempt_at=now()+interval '5 minutes'
		from claimed where o.id=claimed.id returning o.id::text, o.payload`)
	if err != nil {
		_ = tx.Rollback(ctx)
		return nil, err
	}
	type obRow struct {
		id      string
		payload json.RawMessage
	}
	var list []obRow
	for rows.Next() {
		var r obRow
		if rows.Scan(&r.id, &r.payload) == nil {
			list = append(list, r)
		}
	}
	rows.Close()
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	accepted := 0
	for _, r := range list {
		var p struct {
			Section string `json:"section"`
			Source  string `json:"source"`
			ID      string `json:"id"`
			Title   string `json:"title"`
		}
		if json.Unmarshal(r.payload, &p) != nil {
			continue
		}
		sc := cache.RevalidationScope{Section: "/" + p.Section, Source: p.Source}
		paths, cacheOK, pubOK, err := s.UpdateContent(ctx, sc, r.id, nil, true)
		_ = paths
		if err == nil && cacheOK && pubOK {
			_, _ = s.pool.Exec(ctx, `delete from private.publication_outbox where id=$1::uuid`, r.id)
			accepted++
		}
	}
	return map[string]int{"processed": len(list), "accepted": accepted}, nil
}
