package shared

import (
	"crypto/sha256"
	"encoding/hex"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/ljh12138164/rss-site/apps/api-go/internal/signals"
	"golang.org/x/text/unicode/norm"
)

const (
	MaxArticleHTMLBytes         = 4 * 1024 * 1024
	MaxEncodedSlugPrefixBytes   = 160
	MaxEncodedArticleSlugBytes  = MaxEncodedSlugPrefixBytes + 38
	MaxSlugChars                = 56
	MaxDecodePasses             = 20
	RetentionDays               = 120
	IngestionRunRetentionDays   = 30
	TombstoneRetentionDays      = 180
	ArticleEmbeddingRetentDays  = 60
)

var (
	dateRe           = regexp.MustCompile(`^\d{4}-\d{2}-\d{2}$`)
	skillPartRe      = regexp.MustCompile(`^[a-zA-Z0-9][a-zA-Z0-9._-]*$`)
	eventSlugRe      = regexp.MustCompile(`^[a-z0-9][a-z0-9-]{0,119}$`)
	leaderboardRe    = regexp.MustCompile(`^[a-z0-9][a-z0-9._-]*$`)
	percentRe        = regexp.MustCompile(`(?i)%[0-9a-f]{2}`)
	doublePercentRe  = regexp.MustCompile(`(?i)%25`)
	uuidRe           = regexp.MustCompile(`(?i)^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$`)
	shanghaiLocation = time.FixedZone("CST", 8*3600)
	DailySections    = []string{"ai", "technology", "news", "social", "finance", "games"}
)

func IsReportDate(v string) bool {
	if !dateRe.MatchString(v) {
		return false
	}
	y, err := strconv.Atoi(v[:4])
	if err != nil || y < 2000 {
		return false
	}
	t, err := time.Parse("2006-01-02", v)
	return err == nil && t.UTC().Format("2006-01-02") == v
}

func ShanghaiDate(t time.Time) string {
	return t.In(shanghaiLocation).Format("2006-01-02")
}

func ReportWindow(date string) (start, end time.Time, ok bool) {
	if !IsReportDate(date) {
		return time.Time{}, time.Time{}, false
	}
	endTime, err := time.ParseInLocation("2006-01-02", date, shanghaiLocation)
	if err != nil {
		return time.Time{}, time.Time{}, false
	}
	return endTime.Add(-24 * time.Hour).UTC(), endTime.UTC(), true
}

func ValidSkillID(id string) bool {
	parts := strings.Split(id, "/")
	if len(parts) != 2 && len(parts) != 3 {
		return false
	}
	for _, p := range parts {
		if len(p) == 0 || len(p) > 150 || p == "." || p == ".." || !skillPartRe.MatchString(p) {
			return false
		}
	}
	return true
}

func SkillPath(id string) string {
	if !ValidSkillID(id) {
		return ""
	}
	parts := strings.Split(id, "/")
	for i, p := range parts {
		parts[i] = url.PathEscape(p)
	}
	return "/skills/" + strings.Join(parts, "/")
}

func ValidEventSlug(slug string) bool {
	return eventSlugRe.MatchString(slug)
}

func IsLeaderboardSlug(slug string) bool {
	return leaderboardRe.MatchString(slug) && !strings.Contains(slug, "..")
}

func SafeWebURL(raw string) bool {
	u, err := url.Parse(raw)
	if err != nil || u.Host == "" || u.User != nil {
		return false
	}
	return u.Scheme == "https" || u.Scheme == "http"
}

func SHA256Hex(b []byte) string {
	sum := sha256.Sum256(b)
	return hex.EncodeToString(sum[:])
}

// CreateReadableSlug mirrors apps/web/lib/article-route.ts createReadableSlug.
func CreateReadableSlug(title string) string {
	s := strings.ToLower(norm.NFKC.String(title))
	var cleaned strings.Builder
	lastDash := true
	for _, r := range s {
		if unicode.IsLetter(r) || unicode.IsNumber(r) {
			cleaned.WriteRune(r)
			lastDash = false
		} else if !lastDash {
			cleaned.WriteByte('-')
			lastDash = true
		}
	}
	normStr := strings.Trim(cleaned.String(), "-")
	var out strings.Builder
	chars := 0
	encBytes := 0
	for _, r := range normStr {
		if chars >= MaxSlugChars {
			break
		}
		enc := len(url.PathEscape(string(r)))
		if encBytes+enc > MaxEncodedSlugPrefixBytes {
			break
		}
		out.WriteRune(r)
		chars++
		encBytes += enc
	}
	res := strings.Trim(out.String(), "-")
	if res == "" {
		return "article"
	}
	return res
}

func CreateArticlePath(sourceID, title, articleID string) (string, bool) {
	src, ok := signals.FindSource(sourceID)
	if !ok {
		return "", false
	}
	sec, ok := signals.FindSection(src.Section)
	if !ok || !sec.HasArticles {
		return "", false
	}
	return "/" + sec.ID + "/" + url.PathEscape(sourceID) + "/" + CreateReadableSlug(title) + "--" + strings.ToLower(articleID), true
}

func ParseArticleIDFromSlug(slug string) string {
	idx := strings.LastIndex(slug, "--")
	if idx <= 0 {
		return ""
	}
	id := slug[idx+2:]
	if !uuidRe.MatchString(id) {
		return ""
	}
	return strings.ToLower(id)
}

type SlugNorm struct {
	Kind             string // "ok", "redirect", "invalid"
	ID               string
	Slug             string
	CanonicalEncoded string
}

func NormalizeArticleSlugSegment(encodedSlug string) SlugNorm {
	hadDouble := doublePercentRe.MatchString(encodedSlug)
	decoded := encodedSlug
	passes := 0
	for passes < MaxDecodePasses {
		next, err := url.PathUnescape(decoded)
		if err != nil || !utf8.ValidString(next) {
			return SlugNorm{Kind: "invalid"}
		}
		passes++
		decoded = next
		if !percentRe.MatchString(decoded) {
			break
		}
	}
	if percentRe.MatchString(decoded) {
		return SlugNorm{Kind: "invalid"}
	}
	id := ParseArticleIDFromSlug(decoded)
	if id == "" {
		return SlugNorm{Kind: "invalid"}
	}
	needsShort := len(encodedSlug) > MaxEncodedArticleSlugBytes || len(url.PathEscape(decoded)) > MaxEncodedArticleSlugBytes
	if !hadDouble && passes <= 1 && !needsShort {
		return SlugNorm{Kind: "ok", ID: id, Slug: decoded}
	}
	idx := strings.LastIndex(decoded, "--")
	canonicalSlug := CreateReadableSlug(decoded[:idx]) + "--" + id
	canonicalEnc := url.PathEscape(canonicalSlug)
	if canonicalEnc == encodedSlug {
		return SlugNorm{Kind: "ok", ID: id, Slug: canonicalSlug}
	}
	return SlugNorm{Kind: "redirect", ID: id, Slug: canonicalSlug, CanonicalEncoded: canonicalEnc}
}
