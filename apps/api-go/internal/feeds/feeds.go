package feeds

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/ljh12138164/rss-site/apps/api-go/internal/cache"
	"github.com/ljh12138164/rss-site/apps/api-go/internal/config"
	"github.com/ljh12138164/rss-site/apps/api-go/internal/content"
	"github.com/ljh12138164/rss-site/apps/api-go/internal/httpx"
	"github.com/ljh12138164/rss-site/apps/api-go/internal/shared"
	"github.com/ljh12138164/rss-site/apps/api-go/internal/signals"
)

const (
	articleShards       = 64
	rssItemsPerSource   = 10
	sitemapCacheControl = "public, max-age=0, s-maxage=7200, stale-while-revalidate=86400"
	rssCacheControl     = "public, max-age=300, s-maxage=1800, stale-while-revalidate=300"
)

var (
	sitemapShardRe = regexp.MustCompile(`^(?:shard-)?(0|[1-9]\d*)(?:\.xml)?$`)
	qWeightRe      = regexp.MustCompile(`^q\s*=`)
	rssSectionMeta = map[string]struct{ title, desc string }{
		"ai":         {"AI", "OpenAI、ChatGPT、Anthropic、DeepSeek、GLM、Gemini 与 Qwen 的官方动态"},
		"technology": {"科技", "开发者社区、开源项目与科技媒体的当前热点"},
		"news":       {"国内新闻", "国内新闻媒体与公共热榜的当前内容"},
		"social":     {"社交热点", "视频、问答与社区平台的当前热门内容"},
		"finance":    {"财经", "市场快讯、商业新闻与财经媒体的当前热点"},
		"games":      {"游戏", "游戏媒体、编辑内容与商店榜单的当前条目"},
	}
	indexableReaderSources = func() []string {
		var out []string
		for _, sec := range []string{"ai", "games", "social", "technology"} {
			for _, s := range signals.SourcesBySection(sec) {
				if s.IsArticle && signals.CanIndexArticleSource(s.ID) {
					out = append(out, s.ID)
				}
			}
		}
		return out
	}()
)

type Service struct {
	pool  *pgxpool.Pool
	cache *cache.Store
	cfg   config.Config
}

func NewService(pool *pgxpool.Pool, store *cache.Store, cfg config.Config) *Service {
	return &Service{pool: pool, cache: store, cfg: cfg}
}

// PrefersMarkdown mirrors apps/web/lib/markdown-accept.ts.
func PrefersMarkdown(accept string) bool {
	if accept == "" || !strings.Contains(strings.ToLower(accept), "text/markdown") {
		return false
	}
	md := 0.0
	html := 0.0
	for _, rng := range strings.Split(strings.ToLower(accept), ",") {
		parts := strings.Split(rng, ";")
		mediaType := strings.TrimSpace(parts[0])
		if mediaType == "text/x-component" {
			return false
		}
		if mediaType != "text/markdown" && mediaType != "text/html" {
			continue
		}
		q := 1.0
		for _, p := range parts[1:] {
			pt := strings.TrimSpace(p)
			if qWeightRe.MatchString(pt) {
				if idx := strings.IndexByte(pt, '='); idx >= 0 {
					v, err := strconv.ParseFloat(strings.TrimSpace(pt[idx+1:]), 64)
					if err != nil || v < 0 || v > 1 {
						q = -1
						break
					}
					q = v
				}
			}
		}
		if q < 0 {
			continue
		}
		if mediaType == "text/markdown" && q > md {
			md = q
		} else if mediaType == "text/html" && q > html {
			html = q
		}
	}
	return md > html
}

func (s *Service) HandleIndexNow(w http.ResponseWriter, r *http.Request) {
	key := s.cache.IndexNowKey()
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("X-Robots-Tag", "noindex")
	if key == "" {
		httpx.WriteText(w, http.StatusNotFound, "text/plain; charset=utf-8", "Not found")
		return
	}
	httpx.WriteText(w, http.StatusOK, "text/plain; charset=utf-8", key)
}

func (s *Service) HandleManifest(w http.ResponseWriter, r *http.Request) {
	body, err := httpx.MarshalNoEscape(map[string]any{
		"name":             "今日热点 · AI 热榜",
		"short_name":       "今日热点",
		"description":      "今日热点（AI 热榜）汇集 AI 官方动态、科技开发、国内新闻、财经快讯、游戏资讯、GitHub 开源排行与每日早报摘要，按栏目与信源实时追踪并提供可核对的原文链接。",
		"start_url":        "/",
		"display":          "standalone",
		"background_color": "#0b0e14",
		"theme_color":      "#0b0e14",
		"lang":             "zh-CN",
		"icons": []map[string]string{
			{"src": "/icon.svg", "sizes": "any", "type": "image/svg+xml"},
			{"src": "/favicon.ico", "sizes": "32x32", "type": "image/x-icon"},
		},
	})
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "Manifest unavailable")
		return
	}
	w.Header().Set("Cache-Control", "public, max-age=3600, s-maxage=86400")
	w.Header().Set("Content-Type", "application/manifest+json; charset=utf-8")
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(body)
}

func (s *Service) HandleRobots(w http.ResponseWriter, r *http.Request) {
	allow := []string{"/", "/api/img$", "/api/img?"}
	disallow := []string{"/api/", "/stats/api/send", "/cron/", "/out", "/admin", "/reading-list", "/following"}
	bots := []string{"Baiduspider", "Googlebot", "Bingbot", "Applebot", "OAI-SearchBot", "ChatGPT-User", "PerplexityBot", "Perplexity-User", "Claude-SearchBot", "Claude-User"}
	var b strings.Builder
	writeRule := func(ua string) {
		b.WriteString("User-Agent: " + ua + "\n")
		for _, a := range allow {
			b.WriteString("Allow: " + a + "\n")
		}
		for _, d := range disallow {
			b.WriteString("Disallow: " + d + "\n")
		}
		b.WriteByte('\n')
	}
	writeRule("*")
	for _, bot := range bots {
		writeRule(bot)
	}
	b.WriteString("Sitemap: " + s.cfg.PublicSiteURL("/sitemap.xml") + "\n")
	w.Header().Set("Cache-Control", "public, max-age=3600, s-maxage=86400")
	httpx.WriteText(w, http.StatusOK, "text/plain; charset=utf-8", b.String())
}

func (s *Service) HandleLLMs(w http.ResponseWriter, r *http.Request) {
	link := s.cfg.PublicSiteURL
	sources := signals.Sources()
	var secLines strings.Builder
	for _, sec := range signals.Sections() {
		if !sec.HasArticles {
			continue
		}
		cnt := len(signals.SourcesBySection(sec.ID))
		fmt.Fprintf(&secLines, "- [%s](%s): %s（%d 路信源）\n", sec.Title, link(sec.Path), sec.Description, cnt)
	}
	body := fmt.Sprintf(`# 今日热点（AI 热榜）
> 面向中文开发者与 AI 从业者的公开资讯聚合、每日 AI 日报、大模型评测榜与 Skills/RSS/MCP 数据中枢。

## 关键事实 (Key Facts)
- **定位**：聚合 AI、科技、开源项目、模型评测、Agent Skills 与多频道公开资讯的免登录聚合与订阅平台。
- **信源覆盖**：动态接入 %d 路公开官方博客、技术社区与媒体源（含 OpenAI、Anthropic、DeepSeek、Google AI、GitHub Trending、Hacker News 等）。
- **更新频次**：各分区按定时任务错峰采集；模型评测榜每 4 小时更新；AI 日报每日归档生成独立日期页。
- **内容属性**：所有条目保留上游信源名称、原始发布时间与原文链接，AI 摘要与日报均标注依据站内收录自动整理，事实以原文为准。
- **接口与订阅**：提供每日日报 RSS（/feeds/daily.xml）、全分区 RSS 2.0、/mcp 端点与 /llms.txt。

## 文章 Markdown

文章详情路径 /{频道}/{信源}/{文章标识} 可读取 /md/{频道}/{信源}/{文章标识}.md，也可在原地址发送 Accept: text/markdown。仅提供本站已有的正文或摘要。

## 核心数据与功能页面
- [首页](%s): 每日热点摘要、今日日报与模型榜速览
- [今日日报](%s): 每日精选要闻汇总与历史日期归档（/daily/YYYY-MM-DD）
- [AI 模型评测榜](%s): 前沿大模型综合、编程、科研推理与办公 Agent 基准实测排名
- [AI 时间轴](%s): 按事件脉络整理的 AI 行业关键动态
- [热门 Skills](%s): skills.sh 热门与趋势 AI Agent Skills 榜单与安装指南
- [GitHub 中文开源排行](%s): GitHub Trending 中文开源项目周榜
- [MCP 接入文档](%s): Streamable HTTP MCP 服务接入配置与工具说明
%s- [关于本站](%s): 内容来源、更新方式与使用说明
- [隐私说明](%s): 访问、搜索与外部链接的数据说明

## RSS 订阅
- [每日日报 RSS](%s)
- [AI RSS](%s)
- [科技 RSS](%s)
- [社交 RSS](%s)
- [游戏 RSS](%s)
- [新闻 RSS](%s)
- [财经 RSS](%s)

## 完整目录与索引
- 完整信源与技术规范文档：%s
- 站点地图：%s
`, len(sources), link("/"), link("/daily"), link("/leaderboard"), link("/ai/events"), link("/skills"),
		link("/github"), link("/mcp"), secLines.String(), link("/about"), link("/privacy"),
		link("/feeds/daily.xml"), link("/feeds/ai.xml"), link("/feeds/technology.xml"),
		link("/feeds/social.xml"), link("/feeds/games.xml"), link("/feeds/news.xml"),
		link("/feeds/finance.xml"), link("/llms-full.txt"), link("/sitemap.xml"))
	w.Header().Set("Cache-Control", "public, max-age=0, s-maxage=86400, stale-while-revalidate=604800")
	httpx.WriteText(w, http.StatusOK, "text/plain; charset=utf-8", body)
}

func (s *Service) HandleLLMsFull(w http.ResponseWriter, r *http.Request) {
	link := s.cfg.PublicSiteURL
	all := signals.Sources()
	var secMD strings.Builder
	for _, sec := range signals.Sections() {
		if !sec.HasArticles {
			continue
		}
		srcs := signals.SourcesBySection(sec.ID)
		fmt.Fprintf(&secMD, "### %s专区 (%s)\n%s\n\n**收录信源 (%d 路)：**\n", sec.Title, link(sec.Path), sec.Description, len(srcs))
		for _, src := range srcs {
			fmt.Fprintf(&secMD, "  - **%s** (`%s`): %s -> [查看动态](%s)\n", src.Name, src.ID, src.Description, link("/"+sec.ID+"/"+src.ID))
		}
		secMD.WriteByte('\n')
	}
	body := fmt.Sprintf(`# 今日热点 - 完整信源与技术规范文档 (llms-full.txt)
> 动态汇总全站 %d 路公开信源、每日 AI 日报、模型评测榜、Skills 目录与机器订阅接口。

## 文章 Markdown

文章详情路径 /{频道}/{信源}/{文章标识} 可读取 /md/{频道}/{信源}/{文章标识}.md，也可在原地址发送 Accept: text/markdown。仅提供本站已有的正文或摘要。

## 核心定位与原则
- **定位**：专注 AI、科技、开源项目、模型评测与多频道热点的免登录资讯聚合与数据中枢。
- **事实与权威**：保留所有原始信源出处与发布时间，直接跳转原始来源；AI 日报与摘要明确标注自动整理，事实以原文为准。
- **实时更新**：各频道按定时任务错峰采集；模型评测榜每 4 小时刷新；日报按日固化为 /daily/YYYY-MM-DD 归档页。
- **开放与机器友好**：提供每日日报 RSS、分区 RSS 2.0、/mcp 端点与 /llms.txt。

## 核心专题与数据中枢
- [今日日报](%s)：每日精选要闻汇总与历史归档（`+"`/daily/YYYY-MM-DD`"+`）
- [AI 模型评测榜](%s)：综合、编程、逻辑科研、办公 Agent 与知识问答公开基准排名及单模型证据链（`+"`/leaderboard/[slug]`"+`）
- [AI 时间轴](%s)：按时间脉络聚合的 AI 行业事件详情与一手出处
- [热门 Skills](%s)：skills.sh 热门与趋势 AI Agent Skills 榜单与安装命令
- [GitHub 中文开源排行](%s)：GitHub Trending 中文开源项目周榜

## 完整专区与信源目录（共 %d 路）
%s## 订阅与集成接口
### RSS 2.0 订阅源
- [每日日报 RSS](%s)
- [AI 动态 RSS](%s)
- [科技热点 RSS](%s)
- [社交热点 RSS](%s)
- [游戏热点 RSS](%s)
- [新闻 RSS](%s)
- [财经热点 RSS](%s)

### 机器与智能体接口
- **简洁上下文**：[llms.txt](%s)
- **完整规格文档**：[llms-full.txt](%s)
- **Model Context Protocol (MCP)**：[MCP 接入文档](%s)
- **站点地图**：%s

## 访问与隐私
- 浏览本站无需登录或授权。
- 详细说明参见 [关于本站](%s) 与 [隐私说明](%s)。
`, len(all), link("/daily"), link("/leaderboard"), link("/ai/events"), link("/skills"), link("/github"),
		len(all), secMD.String(), link("/feeds/daily.xml"), link("/feeds/ai.xml"), link("/feeds/technology.xml"),
		link("/feeds/social.xml"), link("/feeds/games.xml"), link("/feeds/news.xml"), link("/feeds/finance.xml"),
		link("/llms.txt"), link("/llms-full.txt"), link("/mcp"), link("/sitemap.xml"), link("/about"), link("/privacy"))
	w.Header().Set("Cache-Control", "public, max-age=0, s-maxage=86400, stale-while-revalidate=604800")
	httpx.WriteText(w, http.StatusOK, "text/plain; charset=utf-8", body)
}

func (s *Service) HandleRSS(w http.ResponseWriter, r *http.Request) {
	feedName := chi.URLParam(r, "feed")
	origin := s.cfg.SiteOrigin()
	if feedName == "daily.xml" {
		xml, err := s.renderDailyRSS(r.Context(), origin)
		if err != nil {
			w.Header().Set("Cache-Control", "no-store")
			w.Header().Set("Retry-After", "300")
			httpx.WriteText(w, http.StatusServiceUnavailable, "text/plain; charset=utf-8", "RSS feed is temporarily unavailable")
			return
		}
		w.Header().Set("Cache-Control", rssCacheControl)
		w.Header().Set("X-Content-Type-Options", "nosniff")
		httpx.WriteText(w, http.StatusOK, "application/rss+xml; charset=utf-8", xml)
		return
	}

	var title, desc, pagePath, feedPath string
	var selected []signals.Source
	if feedName == "custom.xml" {
		raw := strings.TrimSpace(r.URL.Query().Get("sources"))
		if raw == "" {
			w.Header().Set("Cache-Control", "no-store")
			httpx.WriteText(w, http.StatusBadRequest, "text/plain; charset=utf-8", "Invalid RSS sources")
			return
		}
		parts := strings.Split(raw, ",")
		seen := map[string]bool{}
		ids := make([]string, 0, len(parts))
		for _, p := range parts {
			id := strings.TrimSpace(p)
			if seen[id] {
				continue
			}
			src, ok := signals.FindSource(id)
			if !ok || !src.IsArticle {
				w.Header().Set("Cache-Control", "no-store")
				httpx.WriteText(w, http.StatusBadRequest, "text/plain; charset=utf-8", "Invalid RSS sources")
				return
			}
			seen[id] = true
			selected = append(selected, src)
			ids = append(ids, id)
		}
		if len(selected) == 0 || len(selected) > 30 {
			w.Header().Set("Cache-Control", "no-store")
			httpx.WriteText(w, http.StatusBadRequest, "text/plain; charset=utf-8", "Invalid RSS sources")
			return
		}
		names := make([]string, len(selected))
		for i, src := range selected {
			names[i] = src.Name
		}
		if len(selected) == 1 {
			title = selected[0].Name
			pagePath = "/" + selected[0].Section + "/" + selected[0].ID
		} else {
			title = "自选来源"
			pagePath = "/following"
		}
		desc = strings.Join(names, "、")
		sort.Strings(ids)
		feedPath = "/feeds/custom.xml?sources=" + url.QueryEscape(strings.Join(ids, ","))
	} else if strings.HasSuffix(feedName, ".xml") {
		base := strings.TrimSuffix(feedName, ".xml")
		if meta, ok := rssSectionMeta[base]; ok {
			title = meta.title
			desc = meta.desc
			pagePath = "/" + base
			feedPath = "/feeds/" + base + ".xml"
			for _, src := range signals.SourcesBySection(base) {
				if src.ID != "github" {
					selected = append(selected, src)
				}
			}
		} else if src, ok := signals.FindSource(base); ok && src.IsArticle {
			title = src.Name
			desc = src.Name
			pagePath = "/" + src.Section + "/" + src.ID
			feedPath = "/feeds/" + src.ID + ".xml"
			selected = []signals.Source{src}
		}
	}

	if len(selected) == 0 {
		w.Header().Set("Cache-Control", "no-store")
		httpx.WriteText(w, http.StatusNotFound, "text/plain; charset=utf-8", "RSS feed not found")
		return
	}

	xml, err := s.renderSourcesRSS(r.Context(), origin, title, desc, pagePath, feedPath, selected)
	if err != nil {
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("Retry-After", "300")
		httpx.WriteText(w, http.StatusServiceUnavailable, "text/plain; charset=utf-8", "RSS feed is temporarily unavailable")
		return
	}
	w.Header().Set("Cache-Control", rssCacheControl)
	w.Header().Set("X-Content-Type-Options", "nosniff")
	httpx.WriteText(w, http.StatusOK, "application/rss+xml; charset=utf-8", xml)
}

func (s *Service) renderSourcesRSS(ctx context.Context, origin, title, desc, pagePath, feedPath string, srcs []signals.Source) (string, error) {
	ids := make([]string, len(srcs))
	byID := make(map[string]signals.Source, len(srcs))
	for i, src := range srcs {
		ids[i] = src.ID
		byID[src.ID] = src
	}
	rows, err := s.pool.Query(ctx, `
		select source, source_key, title, url, summary, published_at, position
		from (
			select source, source_key, title, url, summary, published_at, position,
				row_number() over (partition by source order by published_at desc nulls last, position asc) as rn
			from public.hot_items where source = any($1)
		) t where rn <= $2
		order by published_at desc nulls last, position asc`, ids, rssItemsPerSource)
	if err != nil {
		return "", err
	}
	defer rows.Close()
	type entry struct {
		src signals.Source
		key string
		tit string
		url string
		sum *string
		pub *time.Time
	}
	var entries []entry
	for rows.Next() {
		var sid, key, tit, u string
		var sum *string
		var pub *time.Time
		var pos int
		if err := rows.Scan(&sid, &key, &tit, &u, &sum, &pub, &pos); err != nil {
			return "", err
		}
		entries = append(entries, entry{src: byID[sid], key: key, tit: tit, url: u, sum: sum, pub: pub})
	}
	var lastBuild *time.Time
	if err := s.pool.QueryRow(ctx, `select max(last_success_at) from public.source_status where source = any($1)`, ids).Scan(&lastBuild); err != nil {
		return "", err
	}
	var b strings.Builder
	b.WriteString("<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<rss version=\"2.0\" xmlns:atom=\"http://www.w3.org/2005/Atom\">\n  <channel>\n")
	fmt.Fprintf(&b, "    <title>%s</title>\n", httpx.EscapeXML("AI 热榜 · "+title))
	fmt.Fprintf(&b, "    <link>%s</link>\n", httpx.EscapeXML(origin+pagePath))
	fmt.Fprintf(&b, "    <description>%s</description>\n", httpx.EscapeXML(desc))
	b.WriteString("    <language>zh-CN</language>\n    <generator>rss-site</generator>\n    <docs>https://www.rssboard.org/rss-specification</docs>\n    <ttl>30</ttl>\n")
	fmt.Fprintf(&b, "    <atom:link href=\"%s\" rel=\"self\" type=\"application/rss+xml\" />\n", httpx.EscapeXML(origin+feedPath))
	if lastBuild != nil {
		fmt.Fprintf(&b, "    <lastBuildDate>%s</lastBuildDate>\n", lastBuild.UTC().Format(http.TimeFormat))
	}
	for _, e := range entries {
		b.WriteString("    <item>\n")
		fmt.Fprintf(&b, "      <title>%s</title>\n", httpx.EscapeXML(e.tit))
		fmt.Fprintf(&b, "      <link>%s</link>\n", httpx.EscapeXML(e.url))
		fmt.Fprintf(&b, "      <guid isPermaLink=\"false\">%s</guid>\n", httpx.EscapeXML(e.src.Section+":"+e.src.ID+":"+e.key))
		fmt.Fprintf(&b, "      <category>%s</category>\n", httpx.EscapeXML(e.src.Name))
		if e.sum != nil && strings.TrimSpace(*e.sum) != "" {
			fmt.Fprintf(&b, "      <description>%s</description>\n", httpx.EscapeXML(strings.TrimSpace(*e.sum)))
		}
		if e.pub != nil {
			fmt.Fprintf(&b, "      <pubDate>%s</pubDate>\n", e.pub.UTC().Format(http.TimeFormat))
		}
		b.WriteString("    </item>\n")
	}
	b.WriteString("  </channel>\n</rss>\n")
	return b.String(), nil
}

func (s *Service) renderDailyRSS(ctx context.Context, origin string) (string, error) {
	rows, err := s.pool.Query(ctx, `select report_date, title, content, published_at from public.daily_reports order by report_date desc limit 30`)
	if err != nil {
		return "", err
	}
	defer rows.Close()
	type rowItem struct {
		date    string
		title   string
		content json.RawMessage
		pubAt   time.Time
	}
	var items []rowItem
	var latest time.Time
	for rows.Next() {
		var rd, pub time.Time
		var tit string
		var raw json.RawMessage
		if err := rows.Scan(&rd, &tit, &raw, &pub); err != nil {
			return "", err
		}
		if pub.After(latest) {
			latest = pub
		}
		items = append(items, rowItem{date: rd.Format("2006-01-02"), title: tit, content: raw, pubAt: pub})
	}
	var b strings.Builder
	b.WriteString("<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<rss version=\"2.0\" xmlns:atom=\"http://www.w3.org/2005/Atom\">\n  <channel>\n")
	b.WriteString("    <title>AI 热榜 · 每日日报</title>\n")
	fmt.Fprintf(&b, "    <link>%s</link>\n", httpx.EscapeXML(origin+"/daily"))
	b.WriteString("    <description>每日精选 AI、科技及重要要闻摘要与原文出处归档</description>\n")
	b.WriteString("    <language>zh-CN</language>\n    <generator>rss-site</generator>\n    <docs>https://www.rssboard.org/rss-specification</docs>\n    <ttl>60</ttl>\n")
	fmt.Fprintf(&b, "    <atom:link href=\"%s\" rel=\"self\" type=\"application/rss+xml\" />\n", httpx.EscapeXML(origin+"/feeds/daily.xml"))
	if !latest.IsZero() {
		fmt.Fprintf(&b, "    <lastBuildDate>%s</lastBuildDate>\n", latest.UTC().Format(http.TimeFormat))
	}
	for _, it := range items {
		var parsed struct {
			Overview struct {
				Text string `json:"text"`
			} `json:"overview"`
			Stories []struct {
				Title   string `json:"title"`
				Summary string `json:"summary"`
			} `json:"stories"`
		}
		_ = json.Unmarshal(it.content, &parsed)
		var descParts []string
		if parsed.Overview.Text != "" {
			descParts = append(descParts, parsed.Overview.Text)
		}
		for i, st := range parsed.Stories {
			descParts = append(descParts, fmt.Sprintf("%d. %s\n%s", i+1, st.Title, st.Summary))
		}
		issueURL := origin + "/daily/" + it.date
		b.WriteString("    <item>\n")
		fmt.Fprintf(&b, "      <title>%s</title>\n", httpx.EscapeXML(it.date+" 日报 · "+it.title))
		fmt.Fprintf(&b, "      <link>%s</link>\n", httpx.EscapeXML(issueURL))
		fmt.Fprintf(&b, "      <guid isPermaLink=\"true\">%s</guid>\n", httpx.EscapeXML(issueURL))
		b.WriteString("      <category>每日日报</category>\n")
		if len(descParts) > 0 {
			fmt.Fprintf(&b, "      <description>%s</description>\n", httpx.EscapeXML(strings.Join(descParts, "\n\n")))
		}
		fmt.Fprintf(&b, "      <pubDate>%s</pubDate>\n", it.pubAt.UTC().Format(http.TimeFormat))
		b.WriteString("    </item>\n")
	}
	b.WriteString("  </channel>\n</rss>\n")
	return b.String(), nil
}

func (s *Service) HandleSitemapIndex(w http.ResponseWriter, r *http.Request) {
	xml, err := s.getSitemapCached(r.Context(), "index", func() (string, error) {
		rows, err := s.pool.Query(r.Context(), `
			select n + 1 as shard
			from generate_series(0, $1::int) as ranges(n)
			where exists (
				select 1 from signal_articles where is_indexable=true and source = any($2)
					and id >= (lpad(to_hex(n * 4), 2, '0') || repeat('0', 30))::uuid
					and id <= (lpad(to_hex(n * 4 + 3), 2, '0') || repeat('f', 30))::uuid
			)
			order by shard`, articleShards-1, indexableReaderSources)
		if err != nil {
			return "", err
		}
		defer rows.Close()
		shards := []int{0}
		for rows.Next() {
			var n int
			if err := rows.Scan(&n); err == nil {
				shards = append(shards, n)
			}
		}
		var b strings.Builder
		b.WriteString("<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<sitemapindex xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">\n")
		for _, n := range shards {
			fmt.Fprintf(&b, "  <sitemap>\n    <loc>%s</loc>\n  </sitemap>\n", httpx.EscapeXML(s.cfg.PublicSiteURL(fmt.Sprintf("/sitemap/shard-%d.xml", n))))
		}
		b.WriteString("</sitemapindex>")
		return b.String(), nil
	})
	if err != nil {
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("Retry-After", "60")
		httpx.WriteText(w, http.StatusServiceUnavailable, "text/plain; charset=utf-8", "Sitemap temporarily unavailable")
		return
	}
	w.Header().Set("Cache-Control", sitemapCacheControl)
	httpx.WriteText(w, http.StatusOK, "application/xml; charset=utf-8", xml)
}

func (s *Service) HandleSitemapShard(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	m := sitemapShardRe.FindStringSubmatch(id)
	if len(m) < 2 {
		httpx.WriteText(w, http.StatusNotFound, "text/plain; charset=utf-8", "Not Found")
		return
	}
	shard, err := strconv.Atoi(m[1])
	if err != nil || shard < 0 || shard > articleShards {
		httpx.WriteText(w, http.StatusNotFound, "text/plain; charset=utf-8", "Not Found")
		return
	}
	xml, err := s.getSitemapCached(r.Context(), fmt.Sprintf("shard-%d", shard), func() (string, error) {
		if shard == 0 {
			return s.buildCatalogSitemap(r.Context())
		}
		return s.buildArticleSitemap(r.Context(), shard)
	})
	if err != nil {
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("Retry-After", "60")
		httpx.WriteText(w, http.StatusServiceUnavailable, "text/plain; charset=utf-8", "Sitemap temporarily unavailable")
		return
	}
	w.Header().Set("Cache-Control", sitemapCacheControl)
	httpx.WriteText(w, http.StatusOK, "application/xml; charset=utf-8", xml)
}

func (s *Service) getSitemapCached(ctx context.Context, name string, build func() (string, error)) (string, error) {
	key := "rss-site:sitemap:v1:" + name
	if raw, ok := s.cache.GetString(ctx, key); ok && raw != "" {
		return raw, nil
	}
	xml, err := build()
	if err != nil {
		return "", err
	}
	s.cache.SetString(ctx, key, xml, 2*time.Hour)
	return xml, nil
}

type sitemapEntry struct {
	loc     string
	lastmod string
}

func renderURLSet(entries []sitemapEntry) string {
	seen := make(map[string]bool, len(entries))
	var b strings.Builder
	b.WriteString("<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">\n")
	for _, e := range entries {
		if seen[e.loc] {
			continue
		}
		seen[e.loc] = true
		b.WriteString("  <url>\n")
		fmt.Fprintf(&b, "    <loc>%s</loc>\n", httpx.EscapeXML(e.loc))
		if e.lastmod != "" {
			fmt.Fprintf(&b, "    <lastmod>%s</lastmod>\n", httpx.EscapeXML(e.lastmod))
		}
		b.WriteString("  </url>\n")
	}
	b.WriteString("</urlset>")
	return b.String()
}

func (s *Service) buildCatalogSitemap(ctx context.Context) (string, error) {
	var entries []sitemapEntry
	for _, p := range []string{"/", "/daily", "/about", "/privacy", "/ai/events", "/leaderboard", "/github", "/skills", "/mcp"} {
		entries = append(entries, sitemapEntry{loc: s.cfg.PublicSiteURL(p)})
	}
	for _, sec := range []string{"ai", "technology", "social", "games", "news", "finance"} {
		entries = append(entries, sitemapEntry{loc: s.cfg.PublicSiteURL("/" + sec)})
		for _, src := range signals.SourcesBySection(sec) {
			if sec == "technology" && !src.IsArticle {
				continue
			}
			entries = append(entries, sitemapEntry{loc: s.cfg.PublicSiteURL("/" + sec + "/" + src.ID)})
		}
	}
	if rows, err := s.pool.Query(ctx, `select slug, updated_at from public.ai_events where status='published' order by id`); err == nil {
		for rows.Next() {
			var slug string
			var upd time.Time
			if err := rows.Scan(&slug, &upd); err == nil {
				entries = append(entries, sitemapEntry{loc: s.cfg.PublicSiteURL("/ai/events/" + slug), lastmod: upd.UTC().Format(time.RFC3339)})
			}
		}
		rows.Close()
	}
	if rows, err := s.pool.Query(ctx, `select n.event_id::text, max(n.reported_at) from private.news_event_nodes n
		join private.news_event_evidence e on e.node_id=n.id
		join private.news_event_inputs i on i.id=e.input_id and i.version=e.version and i.status<>'withdrawn'
		group by n.event_id having count(distinct n.id)>=2 order by n.event_id`); err == nil {
		first := true
		for rows.Next() {
			if first {
				entries = append(entries, sitemapEntry{loc: s.cfg.PublicSiteURL("/news/events")})
				first = false
			}
			var id string
			var latest time.Time
			if err := rows.Scan(&id, &latest); err == nil {
				entries = append(entries, sitemapEntry{loc: s.cfg.PublicSiteURL("/news/events/" + id), lastmod: latest.UTC().Format(time.RFC3339)})
			}
		}
		rows.Close()
	}
	if rows, err := s.pool.Query(ctx, `select skill_id, content_synced_at from public.skill_details where skill_markdown is not null order by skill_id`); err == nil {
		for rows.Next() {
			var id string
			var synced *time.Time
			if err := rows.Scan(&id, &synced); err == nil {
				if p := shared.SkillPath(id); p != "" {
					lm := ""
					if synced != nil {
						lm = synced.UTC().Format(time.RFC3339)
					}
					entries = append(entries, sitemapEntry{loc: s.cfg.PublicSiteURL(p), lastmod: lm})
				}
			}
		}
		rows.Close()
	}
	if rows, err := s.pool.Query(ctx, `select report_date, published_at from public.daily_reports order by report_date`); err == nil {
		for rows.Next() {
			var rd, pub time.Time
			if err := rows.Scan(&rd, &pub); err == nil {
				entries = append(entries, sitemapEntry{loc: s.cfg.PublicSiteURL("/daily/" + rd.Format("2006-01-02")), lastmod: pub.UTC().Format(time.RFC3339)})
			}
		}
		rows.Close()
	}
	return renderURLSet(entries), nil
}

func (s *Service) buildArticleSitemap(ctx context.Context, shard int) (string, error) {
	lower := fmt.Sprintf("%02x000000-0000-0000-0000-000000000000", (shard-1)*4)
	var rows pgx.Rows
	var err error
	if shard == articleShards {
		rows, err = s.pool.Query(ctx, `select id::text, source, title, published_at, last_seen_at, content_updated_at
			from public.signal_articles where is_indexable=true and source=any($1) and id>=$2::uuid order by id`, indexableReaderSources, lower)
	} else {
		upper := fmt.Sprintf("%02x000000-0000-0000-0000-000000000000", shard*4)
		rows, err = s.pool.Query(ctx, `select id::text, source, title, published_at, last_seen_at, content_updated_at
			from public.signal_articles where is_indexable=true and source=any($1) and id>=$2::uuid and id<$3::uuid order by id`, indexableReaderSources, lower, upper)
	}
	if err != nil {
		return "", err
	}
	defer rows.Close()
	var entries []sitemapEntry
	for rows.Next() {
		var id, src, title string
		var pubAt, updAt *time.Time
		var lastSeen time.Time
		if err := rows.Scan(&id, &src, &title, &pubAt, &lastSeen, &updAt); err != nil {
			return "", err
		}
		p, ok := shared.CreateArticlePath(src, title, id)
		if !ok {
			continue
		}
		lm := lastSeen
		if updAt != nil {
			lm = *updAt
		} else if pubAt != nil {
			lm = *pubAt
		}
		entries = append(entries, sitemapEntry{loc: s.cfg.PublicSiteURL(p), lastmod: lm.UTC().Format(time.RFC3339)})
	}
	return renderURLSet(entries), nil
}

func (s *Service) HandleMarkdown(w http.ResponseWriter, r *http.Request) {
	sec := chi.URLParam(r, "section")
	srcID := chi.URLParam(r, "source")
	slug := chi.URLParam(r, "slug")
	s.serveMarkdown(w, r, sec, srcID, slug, false)
}

func (s *Service) ServeNegotiatedMarkdown(w http.ResponseWriter, r *http.Request, sec, srcID, slug string) {
	s.serveMarkdown(w, r, sec, srcID, slug+".md", true)
}

func (s *Service) serveMarkdown(w http.ResponseWriter, r *http.Request, sec, srcID, slug string, negotiated bool) {
	h := w.Header()
	h.Set("Vary", "Accept")
	h.Set("Cache-Control", "private, no-store")
	h.Set("Cloudflare-CDN-Cache-Control", "no-store")
	h.Set("X-Robots-Tag", "noindex, follow")
	h.Set("X-Content-Type-Options", "nosniff")

	src, ok := signals.FindSource(srcID)
	if !ok || src.Section != sec || !strings.HasSuffix(slug, ".md") {
		w.WriteHeader(http.StatusNotFound)
		return
	}
	norm := shared.NormalizeArticleSlugSegment(url.PathEscape(strings.TrimSuffix(slug, ".md")))
	if norm.Kind != "ok" {
		w.WriteHeader(http.StatusNotFound)
		return
	}
	var removed, visible bool
	if err := s.pool.QueryRow(r.Context(), `
		select exists(select 1 from content_tombstones where kind='news' and key=$1),
		       exists(select 1 from signal_articles where id=$2::uuid and section=$3 and source=$4)`,
		srcID+"/"+norm.ID, norm.ID, sec, srcID).Scan(&removed, &visible); err != nil {
		h.Set("Retry-After", "60")
		w.WriteHeader(http.StatusServiceUnavailable)
		return
	}
	if removed {
		w.WriteHeader(http.StatusGone)
		return
	}
	if !visible {
		w.WriteHeader(http.StatusNotFound)
		return
	}
	var id, title, rawURL string
	var summary, htmlBody, author *string
	var pubAt *time.Time
	var isIndexable bool
	err := s.pool.QueryRow(r.Context(), `select id::text, title, url, summary, content_html, author, published_at, is_indexable
		from public.signal_articles where id=$1::uuid and source=$2 limit 1`, norm.ID, srcID).
		Scan(&id, &title, &rawURL, &summary, &htmlBody, &author, &pubAt, &isIndexable)
	if errors.Is(err, pgx.ErrNoRows) {
		w.WriteHeader(http.StatusNotFound)
		return
	}
	if err != nil {
		h.Set("Retry-After", "60")
		w.WriteHeader(http.StatusServiceUnavailable)
		return
	}
	artPath, _ := shared.CreateArticlePath(srcID, title, id)
	canonical := s.cfg.PublicSiteURL(artPath)
	h.Set("Content-Type", "text/markdown; charset=utf-8")
	h.Set("Link", "<"+canonical+">; rel=\"canonical\"")
	h.Set("Content-Location", s.cfg.PublicSiteURL("/md"+artPath+".md"))
	if negotiated && isIndexable && signals.CanIndexArticleSource(srcID) {
		h.Del("X-Robots-Tag")
	}
	if r.Method == http.MethodHead {
		w.WriteHeader(http.StatusOK)
		return
	}
	var bodyMD string
	if htmlBody != nil && *htmlBody != "" {
		ck := cache.ResultCacheKey("article-markdown", "v1", []string{id, rawURL, sec, *htmlBody})
		if cached, ok := s.cache.GetString(r.Context(), ck); ok {
			bodyMD = cached
		} else {
			sanitized := content.SanitizeArticleHTML(*htmlBody, rawURL)
			if sanitized != "" {
				bodyMD = content.HTMLToMarkdown(sanitized)
				if bodyMD != "" && len(bodyMD) <= 128*1024 {
					s.cache.SetString(r.Context(), ck, bodyMD, 10*time.Minute)
				}
			}
		}
	}
	parts := []string{"# " + content.EscapeMarkdown(title), "来源：" + content.EscapeMarkdown(src.Name)}
	if author != nil && strings.TrimSpace(*author) != "" {
		parts = append(parts, "作者："+content.EscapeMarkdown(*author))
	}
	if pubAt != nil {
		parts = append(parts, "发布时间："+pubAt.UTC().Format(time.RFC3339))
	}
	parts = append(parts, "站内详情：<"+canonical+">")
	if shared.SafeWebURL(rawURL) {
		parts = append(parts, "原文：<"+rawURL+">")
	}
	if bodyMD != "" {
		parts = append(parts, bodyMD)
	} else if summary != nil && strings.TrimSpace(*summary) != "" {
		parts = append(parts, "摘要："+content.EscapeMarkdown(*summary))
	}
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write([]byte(strings.Join(parts, "\n\n") + "\n"))
}
