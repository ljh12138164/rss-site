package shared

import (
	"testing"
)

func TestDatesAndPaths(t *testing.T) {
	if !IsReportDate("2026-12-22") || IsReportDate("2026-02-30") || IsReportDate("1999-01-01") {
		t.Fatal("IsReportDate mismatch")
	}
	start, end, ok := ReportWindow("2026-12-22")
	if !ok || end.Sub(start).Hours() != 24 {
		t.Fatalf("unexpected ReportWindow: %v %v %v", start, end, ok)
	}
	if !ValidSkillID("anthropics/skills/pdf") || ValidSkillID("../etc/passwd") || ValidSkillID("onlyone") {
		t.Fatal("ValidSkillID mismatch")
	}
	p, ok := CreateArticlePath("openai", "Hello GPT-5!", "550e8400-e29b-41d4-a716-446655440000")
	if !ok || p != "/ai/openai/hello-gpt-5--550e8400-e29b-41d4-a716-446655440000" {
		t.Fatalf("unexpected article path: %q (%v)", p, ok)
	}
	norm := NormalizeArticleSlugSegment("hello-gpt-5--550e8400-e29b-41d4-a716-446655440000")
	if norm.Kind != "ok" || norm.ID != "550e8400-e29b-41d4-a716-446655440000" {
		t.Fatalf("unexpected slug norm: %+v", norm)
	}
}
