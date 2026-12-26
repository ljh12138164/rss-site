package api

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"reflect"
	"sync/atomic"
	"testing"

	"github.com/ljh12138164/rss-site/apps/api-go/internal/config"
)

func TestResolveSearchTerms(t *testing.T) {
	var calls atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls.Add(1)
		if r.URL.Path != "/internal/search/tokenize" {
			t.Errorf("unexpected path: %s", r.URL.Path)
		}
		var body struct {
			Q string `json:"q"`
		}
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			http.Error(w, "bad", http.StatusBadRequest)
			return
		}
		switch body.Q {
		case "量子计算硬件":
			_ = json.NewEncoder(w).Encode(map[string]any{"terms": []string{"量子", "计算", "硬件"}})
		case "无效响应":
			_ = json.NewEncoder(w).Encode(map[string]any{"terms": []string{"不在原文"}})
		default:
			http.Error(w, "boom", http.StatusServiceUnavailable)
		}
	}))
	defer srv.Close()

	svc := &Service{cfg: config.Config{SSRUpstreamURL: srv.URL}, httpCli: srv.Client()}

	// Non-Han and punctuated literal queries must bypass SSR completely.
	for _, literal := range []string{"C++ 教程", "涨10%", "foo_bar 模型", "English Phrase"} {
		if got := svc.resolveSearchTerms(context.Background(), literal); !reflect.DeepEqual(got, []string{literal}) {
			t.Fatalf("literal %q: got %v", literal, got)
		}
	}
	if calls.Load() != 0 {
		t.Fatalf("expected 0 SSR calls for literal queries, got %d", calls.Load())
	}

	got := svc.resolveSearchTerms(context.Background(), "量子计算硬件")
	if !reflect.DeepEqual(got, []string{"量子", "计算", "硬件"}) {
		t.Fatalf("tokenized query: got %v", got)
	}

	// Invalid substring token or upstream failure falls back to whitespace splitting.
	if got := svc.resolveSearchTerms(context.Background(), "无效响应"); !reflect.DeepEqual(got, []string{"无效响应"}) {
		t.Fatalf("invalid token fallback: got %v", got)
	}
	if got := svc.resolveSearchTerms(context.Background(), "苹果 AI 芯片"); !reflect.DeepEqual(got, []string{"苹果", "芯片", "AI"}) {
		t.Fatalf("upstream error fallback: got %v", got)
	}
}
