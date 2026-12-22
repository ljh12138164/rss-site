package config

import (
	"fmt"
	"net/url"
	"os"
	"strconv"
	"strings"
)

type Config struct {
	Port                   int
	DatabaseURL            string
	RedisURL               string
	SSRUpstreamURL         string
	SiteURL                string
	CronSecret             string
	RevalidateSecret       string
	AgentServiceToken      string
	AgentServiceURL        string
	ImgproxyURL            string
	ImgproxySigningSecret  string
	MaintenanceEncKey      string
	VercelAPIToken         string
	RSSHubBaseURL          string
	CloudflareAPIToken     string
	CloudflareZoneID       string
	IndexNowKey            string
	BaiduPushToken         string
	SupabaseURL            string
	SupabasePublishableKey string
	NewsVectorDir          string
	MacEmbeddingURL        string
	MacSummaryURL          string
	MacSummaryToken        string
	NodeEnv                string
}

func envTrim(keys ...string) string {
	for _, k := range keys {
		if v := strings.TrimSpace(os.Getenv(k)); v != "" {
			return v
		}
	}
	return ""
}

func Load() (Config, error) {
	port := 3000
	if raw := envTrim("PORT"); raw != "" {
		p, err := strconv.Atoi(raw)
		if err != nil || p < 1 || p > 65535 {
			return Config{}, fmt.Errorf("PORT must be between 1 and 65535")
		}
		port = p
	}
	cfg := Config{
		Port:                   port,
		DatabaseURL:            envTrim("BUSINESS_DATABASE_URL", "DATABASE_URL"),
		RedisURL:               envTrim("REDIS_URL"),
		SSRUpstreamURL:         strings.TrimRight(envTrim("SSR_UPSTREAM_URL"), "/"),
		SiteURL:                strings.TrimRight(envTrim("SITE_URL"), "/"),
		CronSecret:             envTrim("CRON_SECRET"),
		RevalidateSecret:       envTrim("REVALIDATE_SECRET"),
		AgentServiceToken:      envTrim("AGENT_SERVICE_TOKEN"),
		AgentServiceURL:        strings.TrimRight(envTrim("AGENT_SERVICE_URL"), "/"),
		ImgproxyURL:            strings.TrimRight(envTrim("IMGPROXY_URL"), "/"),
		ImgproxySigningSecret:  envTrim("IMGPROXY_SIGNING_SECRET", "REVALIDATE_SECRET", "MAINTENANCE_ENCRYPTION_KEY"),
		MaintenanceEncKey:      envTrim("MAINTENANCE_ENCRYPTION_KEY"),
		VercelAPIToken:         envTrim("VERCEL_API_TOKEN"),
		RSSHubBaseURL:          strings.TrimRight(envTrim("RSSHUB_BASE_URL"), "/"),
		CloudflareAPIToken:     envTrim("CLOUDFLARE_API_TOKEN"),
		CloudflareZoneID:       envTrim("CLOUDFLARE_ZONE_ID"),
		IndexNowKey:            envTrim("INDEXNOW_KEY"),
		BaiduPushToken:         envTrim("BAIDU_PUSH_TOKEN"),
		SupabaseURL:            strings.TrimRight(envTrim("NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_URL"), "/"),
		SupabasePublishableKey: envTrim("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "SUPABASE_ANON_KEY"),
		NewsVectorDir:          envTrim("NEWS_EVENT_VECTOR_DIR"),
		MacEmbeddingURL:        strings.TrimRight(envTrim("NEWS_EVENT_EMBEDDING_URL", "MAC_EMBEDDING_URL"), "/"),
		MacSummaryURL:          strings.TrimRight(envTrim("MAC_ARTICLE_SUMMARY_URL"), "/"),
		MacSummaryToken:        envTrim("MAC_ARTICLE_SUMMARY_TOKEN"),
		NodeEnv:                envTrim("NODE_ENV"),
	}
	if cfg.SSRUpstreamURL == "" {
		cfg.SSRUpstreamURL = "http://ssr:3000"
	}
	if cfg.RSSHubBaseURL == "" {
		cfg.RSSHubBaseURL = "https://rss.ljhboard.cn"
	}
	if cfg.SiteURL == "" {
		cfg.SiteURL = "https://news.ljhboard.cn"
	}
	if cfg.NewsVectorDir == "" {
		cfg.NewsVectorDir = "/app/data/news-event-vectors"
	}
	if cfg.DatabaseURL == "" {
		return Config{}, fmt.Errorf("BUSINESS_DATABASE_URL or DATABASE_URL is required")
	}
	return cfg, nil
}

func (c Config) SiteOrigin() string {
	u, err := url.Parse(c.SiteURL)
	if err != nil || u.Host == "" {
		return "https://news.ljhboard.cn"
	}
	return u.Scheme + "://" + u.Host
}

func (c Config) PublicSiteURL(path string) string {
	if !strings.HasPrefix(path, "/") {
		path = "/" + path
	}
	return c.SiteOrigin() + path
}

func ValidateHTTPSOrigin(raw string) error {
	u, err := url.Parse(raw)
	if err != nil || u.Host == "" || u.Scheme != "https" || u.User != nil || u.RawQuery != "" || u.Fragment != "" {
		return fmt.Errorf("invalid https origin")
	}
	if u.Path != "" && u.Path != "/" {
		return fmt.Errorf("origin must not have path")
	}
	return nil
}
