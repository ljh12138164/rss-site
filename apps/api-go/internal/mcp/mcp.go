package mcp

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/ljh12138164/rss-site/apps/api-go/internal/httpx"
	"github.com/ljh12138164/rss-site/apps/api-go/internal/signals"
)

type NewsItem struct {
	ID          string
	Title       string
	URL         string
	Source      string
	SourceName  string
	Section     string
	Summary     *string
	Author      *string
	PublishedAt *time.Time
	FirstSeenAt time.Time
}

var tools = []map[string]any{
	{
		"name":        "get_news",
		"description": "获取全网最新热点新闻资讯。支持传入 platform 参数筛选特定平台或分类；如果不传 platform 参数，默认返回全平台最新的 100 条热点新闻。",
		"inputSchema": map[string]any{
			"type": "object",
			"properties": map[string]any{
				"platform": map[string]any{
					"type":        "string",
					"description": "新闻来源平台 ID（例如：github, juejin, ithome, 36kr, zhihu, weibo, bilibili, openai, chatgpt, zaobao 等）或分类名称（例如：technology, ai, news, social, finance, games）。可选；不传则返回全平台最新新闻。",
				},
				"limit": map[string]any{
					"type":        "number",
					"description": "获取的新闻条数（1-100），默认为 100。",
				},
			},
		},
	},
}

func fetchNews(ctx context.Context, pool *pgxpool.Pool, platform string, limit int) ([]NewsItem, error) {
	if limit < 1 {
		limit = 100
	}
	if limit > 100 {
		limit = 100
	}
	p := strings.ToLower(strings.TrimSpace(platform))
	var (
		query string
		args  []any
	)
	if p == "" {
		query = `select id,title,url,source,section,summary,author,published_at,first_seen_at from signal_articles order by published_at desc nulls last, first_seen_at desc limit $1`
		args = []any{limit}
	} else if _, isSec := signals.FindSection(p); isSec {
		query = `select id,title,url,source,section,summary,author,published_at,first_seen_at from signal_articles where section=$1 order by published_at desc nulls last, first_seen_at desc limit $2`
		args = []any{p, limit}
	} else {
		query = `select id,title,url,source,section,summary,author,published_at,first_seen_at from signal_articles where source=$1 order by published_at desc nulls last, first_seen_at desc limit $2`
		args = []any{p, limit}
	}
	rows, err := pool.Query(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]NewsItem, 0, limit)
	for rows.Next() {
		var it NewsItem
		if err := rows.Scan(&it.ID, &it.Title, &it.URL, &it.Source, &it.Section, &it.Summary, &it.Author, &it.PublishedAt, &it.FirstSeenAt); err != nil {
			return nil, err
		}
		if src, ok := signals.FindSource(it.Source); ok {
			it.SourceName = src.Name
		} else {
			it.SourceName = it.Source
		}
		out = append(out, it)
	}
	return out, rows.Err()
}

func formatNews(items []NewsItem, platform string) string {
	if len(items) == 0 {
		if platform != "" {
			return fmt.Sprintf("未找到平台或分类 %q 相关的最新新闻。", platform)
		}
		return "当前数据库暂无新闻记录。"
	}
	desc := "全平台"
	if platform != "" {
		desc = fmt.Sprintf("平台/分类 %q", platform)
	}
	lines := []string{fmt.Sprintf("共获取到 %d 条最新新闻（筛选条件：%s）：\n", len(items), desc)}
	for i, it := range items {
		ts := it.FirstSeenAt
		if it.PublishedAt != nil {
			ts = *it.PublishedAt
		}
		dateStr := ts.UTC().Format("2006-01-02 15:04")
		srcLabel := it.Source
		if it.SourceName != "" {
			srcLabel = fmt.Sprintf("%s (%s)", it.SourceName, it.Source)
		}
		lines = append(lines, fmt.Sprintf("%d. [%s](%s)", i+1, it.Title, it.URL))
		lines = append(lines, fmt.Sprintf("   - 平台: %s | 分类: %s | 时间: %s", srcLabel, it.Section, dateStr))
		if it.Summary != nil && strings.TrimSpace(*it.Summary) != "" {
			s := strings.Join(strings.Fields(*it.Summary), " ")
			if utf8.RuneCountInString(s) > 180 {
				r := []rune(s)
				s = string(r[:180]) + "..."
			}
			lines = append(lines, "   - 摘要: "+s)
		}
	}
	return strings.Join(lines, "\n")
}

func setCORS(w http.ResponseWriter) {
	h := w.Header()
	h.Set("Access-Control-Allow-Origin", "*")
	h.Set("Access-Control-Allow-Methods", "POST, GET, OPTIONS")
	h.Set("Access-Control-Allow-Headers", "Content-Type, Authorization, x-mcp-version")
}

func HandleGet(w http.ResponseWriter, _ *http.Request) {
	setCORS(w)
	httpx.WriteJSON(w, http.StatusOK, map[string]any{
		"name":     "rss-site-mcp",
		"version":  "1.0.0",
		"status":   "ready",
		"protocol": "mcp",
	})
}

func HandleOptions(w http.ResponseWriter, _ *http.Request) {
	setCORS(w)
	w.WriteHeader(http.StatusNoContent)
}

func HandlePost(pool *pgxpool.Pool) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		setCORS(w)
		var raw any
		if err := httpx.ReadJSON(w, r, 1<<20, &raw); err != nil {
			httpx.WriteJSON(w, http.StatusBadRequest, map[string]any{
				"jsonrpc": "2.0",
				"id":      nil,
				"error":   map[string]any{"code": -32700, "message": "Parse error"},
			})
			return
		}
		if arr, isArr := raw.([]any); isArr {
			res := make([]map[string]any, 0, len(arr))
			for _, elem := range arr {
				if out := processOne(r.Context(), pool, elem); out != nil {
					res = append(res, out)
				}
			}
			if len(res) == 0 {
				w.WriteHeader(http.StatusNoContent)
				return
			}
			httpx.WriteJSON(w, http.StatusOK, res)
			return
		}
		out := processOne(r.Context(), pool, raw)
		if out == nil {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		httpx.WriteJSON(w, http.StatusOK, out)
	}
}

func processOne(ctx context.Context, pool *pgxpool.Pool, raw any) map[string]any {
	req, ok := raw.(map[string]any)
	if !ok {
		return map[string]any{"jsonrpc": "2.0", "id": nil, "error": map[string]any{"code": -32600, "message": "Invalid Request"}}
	}
	ver, _ := req["jsonrpc"].(string)
	method, _ := req["method"].(string)
	if ver != "2.0" || method == "" {
		return map[string]any{"jsonrpc": "2.0", "id": nil, "error": map[string]any{"code": -32600, "message": "Invalid Request"}}
	}
	id, hasID := req["id"]
	if !hasID && strings.HasPrefix(method, "notifications/") {
		return nil
	}
	params, _ := req["params"].(map[string]any)
	switch method {
	case "initialize":
		return map[string]any{
			"jsonrpc": "2.0",
			"id":      id,
			"result": map[string]any{
				"protocolVersion": "2024-11-05",
				"capabilities":    map[string]any{"tools": map[string]any{}},
				"serverInfo":      map[string]any{"name": "rss-site-mcp", "version": "1.0.0"},
				"instructions":    "该 MCP 服务提供全网最新热点资讯查询。支持按平台或分类筛选新闻，若不提供 platform 参数则默认返回全平台最新 100 条新闻。",
			},
		}
	case "notifications/initialized":
		return nil
	case "ping":
		return map[string]any{"jsonrpc": "2.0", "id": id, "result": map[string]any{}}
	case "tools/list":
		return map[string]any{"jsonrpc": "2.0", "id": id, "result": map[string]any{"tools": tools}}
	case "tools/call":
		name, _ := params["name"].(string)
		if name != "get_news" {
			return map[string]any{
				"jsonrpc": "2.0",
				"id":      id,
				"result": map[string]any{
					"content": []map[string]string{{"type": "text", "text": fmt.Sprintf("未知工具: %s。当前仅支持 get_news 工具。", name)}},
					"isError": true,
				},
			}
		}
		args, _ := params["arguments"].(map[string]any)
		platform, _ := args["platform"].(string)
		limit := 100
		switch lv := args["limit"].(type) {
		case json.Number:
			if n, err := lv.Int64(); err == nil {
				limit = int(n)
			}
		case float64:
			limit = int(lv)
		}
		items, err := fetchNews(ctx, pool, platform, limit)
		if err != nil {
			return map[string]any{
				"jsonrpc": "2.0",
				"id":      id,
				"result": map[string]any{
					"content": []map[string]string{{"type": "text", "text": "获取新闻失败: " + err.Error()}},
					"isError": true,
				},
			}
		}
		return map[string]any{
			"jsonrpc": "2.0",
			"id":      id,
			"result": map[string]any{
				"content": []map[string]string{{"type": "text", "text": formatNews(items, platform)}},
				"isError": false,
			},
		}
	default:
		return map[string]any{"jsonrpc": "2.0", "id": id, "error": map[string]any{"code": -32601, "message": "Method not found: " + method}}
	}
}
