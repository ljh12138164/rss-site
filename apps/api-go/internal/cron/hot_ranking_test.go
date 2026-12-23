package cron

import (
	"testing"
	"time"
)

func TestHotRankingContract(t *testing.T) {
	if got := hotParticipant("chatgpt"); got != "openai" {
		t.Fatalf("chatgpt -> %q, want openai", got)
	}
	if got := hotParticipant("google-ai"); got != "google" {
		t.Fatalf("google-ai -> %q, want google", got)
	}
	if got := hotParticipant("reuters"); got != "reuters" {
		t.Fatalf("reuters -> %q, want reuters", got)
	}

	cutoff := time.Date(2026, 12, 23, 2, 0, 0, 0, time.UTC)
	a1 := hotArticle{
		ID: "11111111-1111-4111-8111-111111111111", Source: "openai", Section: "ai",
		Title: "OpenAI launches new reasoning model", URL: "https://example.com/1",
		At: cutoff.Add(-1 * time.Hour).Format(time.RFC3339Nano), Hash: "hash1",
	}
	a2 := hotArticle{
		ID: "22222222-2222-4222-8222-222222222222", Source: "chatgpt", Section: "ai",
		Title: "ChatGPT gets the new reasoning model", URL: "https://example.com/2",
		At: cutoff.Add(-2 * time.Hour).Format(time.RFC3339Nano), Hash: "hash2",
	}
	batch := hotBatch{Articles: []hotArticle{a1, a2}, Events: []hotEventCandidate{}}
	body := []byte(`{"items":[
		{"id":"11111111-1111-4111-8111-111111111111","eligible":true,"eventId":null,"groupKey":"n1","title":"OpenAI 发布新推理模型","summary":"OpenAI 正式上线新一代推理模型。"},
		{"id":"22222222-2222-4222-8222-222222222222","eligible":true,"eventId":null,"groupKey":"n1","title":"ChatGPT 接入新模型","summary":"同步支持新推理模型。"}
	]}`)
	parsed, err := parseHotBatch(batch, body)
	if err != nil {
		t.Fatalf("parseHotBatch unexpected error: %v", err)
	}
	if parsed[0].EventID == nil || parsed[1].EventID == nil || *parsed[0].EventID != *parsed[1].EventID {
		t.Fatalf("expected matching deterministic eventId: %+v", parsed)
	}
	wantID := hotEventID(a1.ID, a1.Hash)
	if *parsed[0].EventID != wantID {
		t.Fatalf("eventId = %q, want %q", *parsed[0].EventID, wantID)
	}

	// Rejected item with non-empty title must fail.
	bad := []byte(`{"items":[
		{"id":"11111111-1111-4111-8111-111111111111","eligible":false,"eventId":null,"groupKey":null,"title":"不应有标题","summary":""},
		{"id":"22222222-2222-4222-8222-222222222222","eligible":false,"eventId":null,"groupKey":null,"title":"","summary":""}
	]}`)
	if _, err := parseHotBatch(batch, bad); err == nil {
		t.Fatal("expected error for rejected item with non-empty title")
	}

	// openai and chatgpt collapse to one participant.
	snap := rankHotEvents([]hotArticle{a1, a2}, parsed, cutoff)
	if len(snap.Entries) != 1 {
		t.Fatalf("entries = %d, want 1", len(snap.Entries))
	}
	if snap.Entries[0].Participants != 1 {
		t.Fatalf("participants = %d, want 1 (openai+chatgpt merged)", snap.Entries[0].Participants)
	}
	if len(snap.Entries[0].References) != 2 {
		t.Fatalf("references = %d, want 2 distinct sources", len(snap.Entries[0].References))
	}
}
