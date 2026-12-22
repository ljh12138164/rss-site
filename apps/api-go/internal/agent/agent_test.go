package agent

import "testing"

func TestValidateDailyDraft(t *testing.T) {
	sources := []dailySource{
		{ID: "550e8400-e29b-41d4-a716-446655440001", Source: "openai", SourceName: "OpenAI", Section: "ai", Title: "T", URL: "https://openai.com/1", FirstSeenAt: "2026-12-22T00:00:00Z"},
	}
	valid := map[string]any{
		"overview":   map[string]any{"text": "今日要闻。", "sourceIds": []any{sources[0].ID}},
		"headlineId": "s1",
		"stories": []any{
			map[string]any{
				"id":        "s1",
				"section":   "ai",
				"title":     "标题",
				"summary":   "摘要",
				"sourceIds": []any{sources[0].ID},
				"claims": []any{
					map[string]any{"text": "事实", "sourceIds": []any{sources[0].ID}},
				},
			},
		},
	}
	if _, cnt, err := ValidateDailyDraft(valid, sources); err != nil || cnt != 1 {
		t.Fatalf("expected valid draft, got cnt=%d err=%v", cnt, err)
	}
	bad := map[string]any{
		"overview":   map[string]any{"text": "今日要闻。", "sourceIds": []any{"missing"}},
		"headlineId": "s1",
		"stories":    valid["stories"],
	}
	if _, _, err := ValidateDailyDraft(bad, sources); err == nil {
		t.Fatal("expected unknown source error")
	}
}
