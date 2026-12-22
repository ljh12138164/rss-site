package feeds

import "testing"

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
