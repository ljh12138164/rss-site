package main

import (
	"context"
	"flag"
	"fmt"
	"log/slog"
	"net/http"
	"net/http/httputil"
	"net/url"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"github.com/ljh12138164/rss-site/apps/api-go/internal/agent"
	"github.com/ljh12138164/rss-site/apps/api-go/internal/api"
	"github.com/ljh12138164/rss-site/apps/api-go/internal/cache"
	"github.com/ljh12138164/rss-site/apps/api-go/internal/config"
	"github.com/ljh12138164/rss-site/apps/api-go/internal/cron"
	"github.com/ljh12138164/rss-site/apps/api-go/internal/db"
	"github.com/ljh12138164/rss-site/apps/api-go/internal/feeds"
	"github.com/ljh12138164/rss-site/apps/api-go/internal/httpx"
	"github.com/ljh12138164/rss-site/apps/api-go/internal/imgproxy"
	"github.com/ljh12138164/rss-site/apps/api-go/internal/mcp"
	"github.com/ljh12138164/rss-site/apps/api-go/internal/pages"
	"github.com/ljh12138164/rss-site/apps/api-go/internal/signals"
)

func main() {
	healthcheck := flag.Bool("healthcheck", false, "probe local /healthz and exit")
	prewarm := flag.Bool("prewarm", false, "warm Redis list caches and exit")
	renderCronSQL := flag.Bool("render-cron-sql", false, "print PostgreSQL cron sync SQL and exit")
	verifyCronSources := flag.String("verify-cron-sources", "", "comma-separated business cron job sources to verify on loopback")
	flag.Parse()

	if *healthcheck {
		port := strings.TrimSpace(os.Getenv("PORT"))
		if port == "" {
			port = "3000"
		}
		cli := &http.Client{Timeout: 3 * time.Second}
		resp, err := cli.Get("http://127.0.0.1:" + port + "/healthz")
		if err != nil || resp.StatusCode != http.StatusOK {
			os.Exit(1)
		}
		_ = resp.Body.Close()
		return
	}

	if *renderCronSQL {
		if err := printCronSQL(); err != nil {
			fmt.Fprintln(os.Stderr, "Cron SQL rendering failed; no credentials printed")
			os.Exit(1)
		}
		return
	}

	if *verifyCronSources != "" {
		if err := runVerifyCronSources(*verifyCronSources); err != nil {
			fmt.Fprintln(os.Stderr, err.Error())
			os.Exit(1)
		}
		return
	}

	cfg, err := config.Load()
	if err != nil {
		slog.Error("config error", "err", err)
		os.Exit(1)
	}
	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	pool, err := db.Open(ctx, cfg.DatabaseURL)
	if err != nil {
		slog.Error("database open failed", "err", err)
		os.Exit(1)
	}
	defer pool.Close()

	store := cache.NewStore(cfg)
	defer store.Close()

	cronSvc := cron.NewService(pool, store, cfg)
	apiSvc := api.NewService(pool, store, cfg, cronSvc)

	if *prewarm {
		warmCtx, cancel := context.WithTimeout(ctx, 30*time.Second)
		defer cancel()
		scopes := []struct{ sec, src string }{{"", ""}, {"/ai", ""}, {"/technology", ""}, {"/news", ""}, {"/social", ""}, {"/finance", ""}, {"/games", ""}, {"/technology", "github"}}
		for _, sc := range scopes {
			if _, err := apiSvc.QueryArticles(warmCtx, nil, sc.sec, sc.src, nil); err != nil {
				slog.Warn("prewarm failed", "section", sc.sec, "source", sc.src, "err", err)
				os.Exit(1)
			}
		}
		slog.Info("list caches warmed", "count", len(scopes))
		return
	}

	agentSvc := agent.NewService(pool, cfg)
	feedSvc := feeds.NewService(pool, store, cfg)
	pageSvc := pages.NewService(pool, store, cfg, apiSvc)
	imgHandler := imgproxy.Handler(cfg.ImgproxyURL, cfg.ImgproxySigningSecret)
	mcpPost := mcp.HandlePost(pool)

	ssrURL, err := url.Parse(cfg.SSRUpstreamURL)
	if err != nil {
		slog.Error("invalid SSR_UPSTREAM_URL", "err", err)
		os.Exit(1)
	}
	ssrProxy := httputil.NewSingleHostReverseProxy(ssrURL)
	ssrProxy.ErrorHandler = func(w http.ResponseWriter, r *http.Request, err error) {
		slog.Warn("ssr upstream error", "path", r.URL.Path, "err", err)
		httpx.WriteError(w, http.StatusBadGateway, "SSR upstream unavailable")
	}

	analyticsURL, _ := url.Parse("https://analytics.ljhboard.cn")
	analyticsProxy := httputil.NewSingleHostReverseProxy(analyticsURL)
	analyticsDir := analyticsProxy.Director
	analyticsProxy.Director = func(req *http.Request) {
		analyticsDir(req)
		req.Host = analyticsURL.Host
		req.URL.Path = strings.TrimPrefix(req.URL.Path, "/stats")
		if req.URL.Path == "" {
			req.URL.Path = "/"
		}
	}

	r := chi.NewRouter()
	r.Use(middleware.RealIP)
	r.Use(middleware.Recoverer)
	r.Use(httpx.SecurityHeaders)

	// Health & redirects matching apps/web/next.config.ts
	r.Get("/healthz", func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		httpx.WriteJSON(w, http.StatusOK, map[string]string{"status": "ok"})
	})
	r.Get("/health", func(w http.ResponseWriter, _ *http.Request) {
		httpx.WriteJSON(w, http.StatusOK, map[string]string{"status": "ok"})
	})
	r.Get("/rss.xml", func(w http.ResponseWriter, req *http.Request) {
		http.Redirect(w, req, "/feeds/ai.xml", http.StatusMovedPermanently)
	})
	r.Get("/latest", func(w http.ResponseWriter, req *http.Request) {
		http.Redirect(w, req, "/", http.StatusMovedPermanently)
	})

	// Analytics reverse proxy
	r.Handle("/stats/*", analyticsProxy)

	// SEO & GEO machine endpoints
	r.Get("/manifest.webmanifest", feedSvc.HandleManifest)
	r.Head("/manifest.webmanifest", feedSvc.HandleManifest)
	r.Get("/indexnow.txt", feedSvc.HandleIndexNow)
	r.Get("/robots.txt", feedSvc.HandleRobots)
	r.Get("/llms.txt", feedSvc.HandleLLMs)
	r.Get("/llms-full.txt", feedSvc.HandleLLMsFull)
	r.Get("/sitemap.xml", feedSvc.HandleSitemapIndex)
	r.Get("/sitemap/{id}", feedSvc.HandleSitemapShard)
	r.Get("/feeds/{feed}", feedSvc.HandleRSS)
	r.Get("/md/{section}/{source}/{slug}", feedSvc.HandleMarkdown)
	r.Head("/md/{section}/{source}/{slug}", feedSvc.HandleMarkdown)

	// Image proxy
	r.Get("/api/img", imgHandler)
	r.Head("/api/img", imgHandler)

	// MCP Streamable HTTP
	r.Get("/api/mcp", mcp.HandleGet)
	r.Options("/api/mcp", mcp.HandleOptions)
	r.Post("/api/mcp", mcpPost)
	r.Get("/mcp", func(w http.ResponseWriter, req *http.Request) {
		if strings.Contains(req.Header.Get("Accept"), "text/html") {
			ssrProxy.ServeHTTP(w, req)
			return
		}
		mcp.HandleGet(w, req)
	})
	r.Options("/mcp", mcp.HandleOptions)
	r.Post("/mcp", mcpPost)

	// Internal agent & public API routes
	r.Post("/api/internal/agent", agentSvc.Handle)
	r.Get("/api/articles", apiSvc.HandleArticles)
	r.Get("/api/events", apiSvc.HandleEvents)
	r.Get("/api/search", apiSvc.HandleSearch)
	r.Get("/api/news/summary/{id}", apiSvc.HandleNewsSummary)
	r.Get("/api/news/events/article/{id}", apiSvc.HandleNewsEventsByArticle)
	r.Get("/api/news/events/{id}", apiSvc.HandleNewsEventDetail)
	r.Post("/api/articles/summarize", apiSvc.HandleSummarize("article"))
	r.Post("/api/skills/summarize", apiSvc.HandleSummarize("skill"))
	r.Post("/api/articles/translate", apiSvc.HandleTranslateArticle)
	r.Post("/api/events/translate", apiSvc.HandleTranslateEvent)
	r.Post("/api/revalidate", apiSvc.HandleRevalidate)
	r.Get("/api/admin/ingestion", apiSvc.HandleAdminIngestion)
	r.Get("/api/admin/articles", apiSvc.HandleAdminArticles)
	r.Patch("/api/admin/articles/{id}", apiSvc.HandleAdminPatchArticle)

	// Cron routes
	r.Post("/cron/verify/{source}", cronSvc.HandleVerify)
	r.Post("/cron/maintenance/{task}", cronSvc.HandleMaintenance)
	r.Post("/cron/signals/{source}", cronSvc.HandleIngest(""))
	r.Post("/cron/juejin", cronSvc.HandleIngest("juejin"))
	for _, sec := range []string{"technology", "news", "ai", "social", "finance", "games"} {
		r.Post("/cron/"+sec+"/{source}", cronSvc.HandleIngest(sec))
	}

	// Internal read-only page BFF (consumed exclusively by ssr container on docker network)
	r.Route("/internal/pages", func(pr chi.Router) {
		pr.Use(func(next http.Handler) http.Handler {
			return http.HandlerFunc(func(w http.ResponseWriter, req *http.Request) {
				if req.Header.Get("CF-Connecting-IP") != "" || req.Header.Get("X-Forwarded-For") != "" || req.Header.Get("X-Real-IP") != "" {
					httpx.WriteError(w, http.StatusForbidden, "Forbidden")
					return
				}
				next.ServeHTTP(w, req)
			})
		})
		pr.Get("/home", pageSvc.HandleHome)
		pr.Get("/section/{section}", pageSvc.HandleSection)
		pr.Get("/source/{section}/{source}", pageSvc.HandleSource)
		pr.Get("/article/{section}/{source}/{slug}", pageSvc.HandleArticle)
		pr.Get("/daily", pageSvc.HandleDaily)
		pr.Get("/daily/{date}", pageSvc.HandleDaily)
		pr.Get("/ai/events", pageSvc.HandleAiEvents)
		pr.Get("/ai/events/{slug}", pageSvc.HandleAiEventDetail)
		pr.Get("/news/events", pageSvc.HandleNewsEvents)
		pr.Get("/news/events/{id}", pageSvc.HandleNewsEventDetail)
		pr.Get("/skills", pageSvc.HandleSkills)
		pr.Get("/skills/*", pageSvc.HandleSkillDetail)
		pr.Get("/leaderboard", pageSvc.HandleLeaderboard)
		pr.Get("/leaderboard/{slug}", pageSvc.HandleLeaderboardDetail)
		pr.Get("/github", pageSvc.HandleGitHub)
		pr.Get("/archive", pageSvc.HandleArchive)
	})

	// Fallback: Markdown negotiation on article detail paths, otherwise reverse proxy to Bun/Nitro SSR.
	r.NotFound(func(w http.ResponseWriter, req *http.Request) {
		if strings.HasPrefix(req.URL.Path, "/internal/") {
			httpx.WriteError(w, http.StatusForbidden, "Forbidden")
			return
		}
		if req.Method == http.MethodGet || req.Method == http.MethodHead {
			parts := strings.Split(strings.TrimPrefix(req.URL.Path, "/"), "/")
			if len(parts) == 3 && feeds.PrefersMarkdown(req.Header.Get("Accept")) {
				if src, ok := signals.FindSource(parts[1]); ok && src.Section == parts[0] && src.IsArticle {
					feedSvc.ServeNegotiatedMarkdown(w, req, parts[0], parts[1], parts[2])
					return
				}
			}
		}
		ssrProxy.ServeHTTP(w, req)
	})

	srv := &http.Server{
		Addr:              fmt.Sprintf(":%d", cfg.Port),
		Handler:           r,
		ReadHeaderTimeout: 10 * time.Second,
		WriteTimeout:      185 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	cronSvc.StartHotRankingMaintenance(ctx)

	go func() {
		slog.Info("rss-api-go listening", "port", cfg.Port, "ssr", cfg.SSRUpstreamURL)
		if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			slog.Error("server failed", "err", err)
			os.Exit(1)
		}
	}()

	<-ctx.Done()
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	_ = srv.Shutdown(shutdownCtx)
}
