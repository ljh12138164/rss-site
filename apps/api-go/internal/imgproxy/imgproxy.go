package imgproxy

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"fmt"
	"io"
	"net/http"
	"net/netip"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"time"
)

var (
	b64urlRe         = regexp.MustCompile(`^[A-Za-z0-9_-]+$`)
	allowedSizes     = map[string]struct{}{"320x200": {}}
	maxImageURLLen   = 2048
	proxyHTTPClient  = &http.Client{Timeout: 10 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
)

func IsSafeExternalImageURL(raw string) bool {
	if raw == "" || len(raw) > maxImageURLLen {
		return false
	}
	u, err := url.Parse(raw)
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.User != nil {
		return false
	}
	if strings.HasSuffix(strings.ToLower(u.Path), ".svg") {
		return false
	}
	host := strings.TrimSuffix(strings.ToLower(u.Hostname()), ".")
	if host == "" || strings.Contains(host, ":") {
		return false
	}
	if host == "localhost" || strings.HasSuffix(host, ".localhost") || strings.HasSuffix(host, ".local") || strings.HasSuffix(host, ".internal") {
		return false
	}
	if addr, err := netip.ParseAddr(host); err == nil {
		if addr.Is6() {
			return false
		}
		if addr.Is4() {
			b := addr.As4()
			if b[0] == 0 || b[0] == 10 || b[0] == 127 || (b[0] == 100 && b[1] >= 64 && b[1] <= 127) ||
				(b[0] == 169 && b[1] == 254) || (b[0] == 172 && b[1] >= 16 && b[1] <= 31) ||
				(b[0] == 192 && b[1] == 168) || b[0] >= 224 {
				return false
			}
			return true
		}
	}
	return strings.Contains(host, ".")
}

func Sign(targetURL string, width, height int, secret string) string {
	mac := hmac.New(sha256.New, []byte(secret))
	_, _ = fmt.Fprintf(mac, "img:%dx%d:%s", width, height, targetURL)
	return base64.RawURLEncoding.EncodeToString(mac.Sum(nil))[:22]
}

func Verify(targetURL string, width, height int, sig, secret string) bool {
	if sig == "" || secret == "" {
		return false
	}
	expected := Sign(targetURL, width, height, secret)
	if len(sig) != len(expected) {
		return false
	}
	return subtle.ConstantTimeCompare([]byte(sig), []byte(expected)) == 1
}

func CreateThumbnailURL(imgproxyBase, secret, rawURL string, width, height int) string {
	if strings.TrimSpace(imgproxyBase) == "" || strings.TrimSpace(secret) == "" {
		return ""
	}
	trimmed := strings.TrimSpace(rawURL)
	if trimmed == "" {
		return ""
	}
	if _, ok := allowedSizes[fmt.Sprintf("%dx%d", width, height)]; !ok {
		return ""
	}
	if !IsSafeExternalImageURL(trimmed) {
		return ""
	}
	enc := base64.RawURLEncoding.EncodeToString([]byte(trimmed))
	sig := Sign(trimmed, width, height, secret)
	return fmt.Sprintf("/api/img?u=%s&w=%d&h=%d&s=%s", url.QueryEscape(enc), width, height, url.QueryEscape(sig))
}

func DecodeBase64URL(encoded string) (string, bool) {
	if encoded == "" || len(encoded) > 3000 || !b64urlRe.MatchString(encoded) {
		return "", false
	}
	raw, err := base64.RawURLEncoding.DecodeString(encoded)
	if err != nil {
		return "", false
	}
	return string(raw), true
}

func Handler(imgproxyBase, secret string) http.HandlerFunc {
	base := strings.TrimRight(strings.TrimSpace(imgproxyBase), "/")
	return func(w http.ResponseWriter, r *http.Request) {
		noStore := func(code int, msg string) {
			w.Header().Set("Cache-Control", "no-store")
			w.Header().Set("Content-Type", "text/plain; charset=utf-8")
			w.WriteHeader(code)
			_, _ = io.WriteString(w, msg)
		}
		if base == "" || secret == "" {
			noStore(http.StatusServiceUnavailable, "Image proxy unavailable")
			return
		}
		q := r.URL.Query()
		width, _ := strconv.Atoi(q.Get("w"))
		height, _ := strconv.Atoi(q.Get("h"))
		if _, ok := allowedSizes[fmt.Sprintf("%dx%d", width, height)]; !ok {
			noStore(http.StatusBadRequest, "Invalid dimensions")
			return
		}
		targetURL, ok := DecodeBase64URL(q.Get("u"))
		if !ok || !IsSafeExternalImageURL(targetURL) {
			noStore(http.StatusBadRequest, "Invalid image URL")
			return
		}
		if !Verify(targetURL, width, height, q.Get("s"), secret) {
			noStore(http.StatusForbidden, "Invalid signature")
			return
		}
		enc := base64.RawURLEncoding.EncodeToString([]byte(targetURL))
		upstreamURL := fmt.Sprintf("%s/insecure/rs:fill:%d:%d/q:80/f:webp/%s", base, width, height, enc)
		reqCtx, cancel := context.WithTimeout(r.Context(), 10*time.Second)
		defer cancel()
		req, err := http.NewRequestWithContext(reqCtx, http.MethodGet, upstreamURL, nil)
		if err != nil {
			noStore(http.StatusBadGateway, "Image proxy timeout")
			return
		}
		req.Header.Set("Accept", "image/webp,*/*;q=0.8")
		resp, err := proxyHTTPClient.Do(req)
		if err != nil {
			noStore(http.StatusBadGateway, "Image proxy timeout")
			return
		}
		defer func() { _ = resp.Body.Close() }()
		ct := resp.Header.Get("Content-Type")
		if resp.StatusCode < 200 || resp.StatusCode >= 300 || !strings.HasPrefix(ct, "image/") {
			_, _ = io.Copy(io.Discard, io.LimitReader(resp.Body, 4096))
			noStore(http.StatusBadGateway, "Upstream image error")
			return
		}
		w.Header().Set("Content-Type", ct)
		w.Header().Set("Cache-Control", "public, max-age=2592000, s-maxage=2592000, immutable")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.WriteHeader(http.StatusOK)
		_, _ = io.Copy(w, resp.Body)
	}
}
