package content

import (
	"strings"
	"testing"
)

func TestSanitizeAndMarkdown(t *testing.T) {
	dirty := `<h1>Main</h1><script>alert(1)</script><p onclick="evil()">Safe <a href="javascript:alert(2)">bad</a> <a href="https://example.com/doc">good</a></p>`
	clean := SanitizeArticleHTML(dirty, "https://blog.example.com/post")
	if strings.Contains(clean, "<script") || strings.Contains(clean, "alert(") || strings.Contains(clean, "onclick") || strings.Contains(clean, "javascript:") {
		t.Fatalf("XSS leaked in sanitized HTML: %s", clean)
	}
	if !strings.Contains(clean, "<h2>Main</h2>") {
		t.Fatalf("expected h1 demoted to h2: %s", clean)
	}
	if !strings.Contains(clean, `rel="nofollow noopener noreferrer"`) {
		t.Fatalf("expected outbound rel attrs: %s", clean)
	}
	md := HTMLToMarkdown(clean)
	if !strings.Contains(md, "## Main") || !strings.Contains(md, "[good](https://example.com/doc)") {
		t.Fatalf("unexpected markdown: %s", md)
	}
}
