package feeds

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestPrefersMarkdown(t *testing.T) {
	if PrefersMarkdown("") || PrefersMarkdown("*/*") || PrefersMarkdown("text/html, */*;q=0.8") {
		t.Fatal("wildcard or html must not prefer markdown")
	}
	if !PrefersMarkdown("text/markdown") || !PrefersMarkdown("text/markdown;q=1.0, text/html;q=0.5") {
		t.Fatal("expected markdown preference")
	}
	if PrefersMarkdown("text/markdown;q=0") || PrefersMarkdown("text/markdown, text/x-component") {
		t.Fatal("q=0 or RSC header must not prefer markdown")
	}
}

func TestHandleManifest(t *testing.T) {
	svc := &Service{}
	req := httptest.NewRequest(http.MethodGet, "/manifest.webmanifest", nil)
	rec := httptest.NewRecorder()
	svc.HandleManifest(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200", rec.Code)
	}
	if ct := rec.Header().Get("Content-Type"); !strings.HasPrefix(ct, "application/manifest+json") {
		t.Fatalf("content-type = %q, want application/manifest+json", ct)
	}
	var manifest struct {
		Name      string `json:"name"`
		ShortName string `json:"short_name"`
		StartURL  string `json:"start_url"`
		Icons     []struct {
			Src string `json:"src"`
		} `json:"icons"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &manifest); err != nil {
		t.Fatalf("invalid manifest json: %v", err)
	}
	if manifest.ShortName != "今日热点" || manifest.StartURL != "/" || len(manifest.Icons) < 2 {
		t.Fatalf("unexpected manifest payload: %+v", manifest)
	}
}
