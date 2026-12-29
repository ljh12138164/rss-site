package api

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/ljh12138164/rss-site/apps/api-go/internal/config"
)

func TestHandleSummarizeErrorMessages(t *testing.T) {
	cases := []struct {
		kind     string
		id       string
		status   int
		wantCode int
		wantMsg  string
	}{
		{"article", "550e8400-e29b-41d4-a716-446655440000", 404, 404, "文章不存在"},
		{"article", "550e8400-e29b-41d4-a716-446655440000", 413, 413, "文章内容超过总结长度限制，请查看原文"},
		{"article", "550e8400-e29b-41d4-a716-446655440000", 422, 422, "文章内容少于 200 字，无需生成总结"},
		{"article", "550e8400-e29b-41d4-a716-446655440000", 429, 429, "总结任务较多，请稍后重试"},
		{"article", "550e8400-e29b-41d4-a716-446655440000", 502, 503, "暂时无法生成总结，请稍后重试"},
		{"skill", "acme/csv-tool", 404, 404, "Skill 未找到"},
		{"skill", "acme/csv-tool", 413, 413, "SKILL.md 内容过长，请阅读原文"},
		{"skill", "acme/csv-tool", 422, 422, "暂未收录 SKILL.md，无法生成总结"},
		{"skill", "acme/csv-tool", 502, 503, "总结服务暂不可用，请检查 ai-base 配置或稍后重试"},
	}

	for _, tc := range cases {
		upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
			w.WriteHeader(tc.status)
		}))
		svc := NewService(nil, nil, config.Config{
			AgentServiceURL:   upstream.URL,
			AgentServiceToken: "test-token",
		}, nil)

		req := httptest.NewRequest(
			http.MethodPost,
			"/api/"+tc.kind+"s/summarize",
			strings.NewReader(`{"id":"`+tc.id+`","locale":"zh-CN"}`),
		)
		req.Header.Set("Content-Type", "application/json")
		rec := httptest.NewRecorder()
		svc.HandleSummarize(tc.kind)(rec, req)
		upstream.Close()

		if rec.Code != tc.wantCode {
			t.Fatalf("%s/%d: got status %d, want %d", tc.kind, tc.status, rec.Code, tc.wantCode)
		}
		if !strings.Contains(rec.Body.String(), tc.wantMsg) {
			t.Fatalf("%s/%d: body %q missing %q", tc.kind, tc.status, rec.Body.String(), tc.wantMsg)
		}
	}
}
