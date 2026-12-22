package ingestion

import (
	"strings"
	"testing"
)

func TestParseSignalFeedAndZseV4(t *testing.T) {
	rss := `<?xml version="1.0"?><rss version="2.0"><channel><title>T</title><item>
		<title>OpenAI Update</title>
		<link>https://openai.com/news/test/?utm_source=rss</link>
		<guid>https://openai.com/news/test/?utm_source=rss</guid>
		<description>&lt;p&gt;Hello world &lt;img src="https://openai.com/img.png"/&gt;&lt;/p&gt;</description>
		<pubDate>Tue, 22 Dec 2026 08:00:00 GMT</pubDate>
	</item></channel></rss>`
	items, err := ParseSignalFeed(rss, "OpenAI", ParseOptions{UseUpdatedDate: true})
	if err != nil || len(items) != 1 {
		t.Fatalf("parse failed: %v (%d)", err, len(items))
	}
	if items[0].URL != "https://openai.com/news/test" {
		t.Fatalf("utm not stripped: %s", items[0].URL)
	}
	if items[0].ImageURL == nil || *items[0].ImageURL != "https://openai.com/img.png" {
		t.Fatalf("image missing: %+v", items[0].ImageURL)
	}

	skillsJSON := `{"items":[{"id":"anthropics/skills/pdf","title":"#1 PDF Skill","url":"https://skills.sh/anthropics/skills/pdf","summary":"Parse PDFs","content_text":"# PDF","content_html":"<h1>PDF</h1>","_extra":{"skills":{"version":1,"source":"anthropics/skills","sourceType":"github","installUrl":"https://github.com/anthropics/skills","state":"ready","installs":1200,"totalInstalls":9000,"hash":"abc"}}}]}`
	sk, err := ParseSignalFeed(skillsJSON, "Skills", ParseOptions{SkillMetadata: true})
	if err != nil || len(sk) != 1 || sk[0].SkillDetail == nil || sk[0].SkillDetail.Name != "PDF Skill" {
		t.Fatalf("skills parse failed: %v %+v", err, sk)
	}

	enc := EncryptZseV4("client_id=test&grant_type=refresh_token")
	if enc == "" || strings.ContainsAny(enc, " \n") {
		t.Fatalf("invalid zse-v4 output: %q", enc)
	}
}
