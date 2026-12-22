package ingestion

import (
	"bytes"
	"context"
	"crypto/aes"
	"crypto/cipher"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha1"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/ljh12138164/rss-site/apps/api-go/internal/config"
)

const (
	zhihuOrigin       = "https://www.zhihu.com"
	zhihuUA           = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
	zhihuClientID     = "c3cef7c66a1843f8b3a9e6a1e3160e20"
	zhihuClientSecret = "d1b964811afb40118a12068ff74a12f4"
	vercelProjectID   = "prj_IrNy4UhevVBN7Z6Jt56vZ7cCa0oG"
	vercelTeamID      = "team_o6xV8kVjRVVZ89JHKt353m3A"
)

var (
	zC0Re    = regexp.MustCompile(`^z_c0=([^;]*)`)
	maxAgeRe = regexp.MustCompile(`(?i);\s*max-age=(-?\d+)`)
	expRe    = regexp.MustCompile(`(?i);\s*expires=([^;]+)`)
)

type RefreshError struct{ Code string }

func (e *RefreshError) Error() string { return e.Code }

type CookieState struct {
	Cookie         string `json:"cookie"`
	AccountID      string `json:"accountId,omitempty"`
	Candidate      string `json:"candidate,omitempty"`
	RefreshedAt    int64  `json:"refreshedAt,omitempty"`
	PublishPending bool   `json:"publishPending,omitempty"`
	DeploymentID   string `json:"deploymentId,omitempty"`
}

type CookieRefreshResult struct {
	Status       string `json:"status"`
	DeploymentID string `json:"deploymentId,omitempty"`
}

func encryptCookieState(keyB64 string, state CookieState) (string, error) {
	key, err := base64.StdEncoding.DecodeString(keyB64)
	if err != nil || len(key) != 32 {
		return "", errors.New("maintenance_configuration")
	}
	block, err := aes.NewCipher(key)
	if err != nil {
		return "", err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return "", err
	}
	iv := make([]byte, 12)
	if _, err := rand.Read(iv); err != nil {
		return "", err
	}
	plain, err := json.Marshal(state)
	if err != nil {
		return "", err
	}
	// Layout matches Node AES-256-GCM: iv(12) || tag(16) || ciphertext.
	sealed := gcm.Seal(nil, iv, plain, nil)
	tagStart := len(sealed) - 16
	out := make([]byte, 0, 12+len(sealed))
	out = append(out, iv...)
	out = append(out, sealed[tagStart:]...)
	out = append(out, sealed[:tagStart]...)
	return base64.StdEncoding.EncodeToString(out), nil
}

func decryptCookieState(keyB64, encrypted string) (CookieState, error) {
	var state CookieState
	key, err := base64.StdEncoding.DecodeString(keyB64)
	if err != nil || len(key) != 32 {
		return state, errors.New("maintenance_configuration")
	}
	raw, err := base64.StdEncoding.DecodeString(encrypted)
	if err != nil || len(raw) < 28 {
		return state, errors.New("invalid_encrypted_state")
	}
	block, err := aes.NewCipher(key)
	if err != nil {
		return state, err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return state, err
	}
	iv := raw[:12]
	tag := raw[12:28]
	body := raw[28:]
	sealed := make([]byte, 0, len(body)+16)
	sealed = append(sealed, body...)
	sealed = append(sealed, tag...)
	plain, err := gcm.Open(nil, iv, sealed, nil)
	if err != nil {
		return state, err
	}
	if err := json.Unmarshal(plain, &state); err != nil {
		return state, err
	}
	return state, nil
}

func cookieValue(cookie, name string) (string, bool) {
	for _, part := range strings.Split(cookie, ";") {
		p := strings.TrimSpace(part)
		if strings.HasPrefix(p, name+"=") {
			return p[len(name)+1:], true
		}
	}
	return "", false
}

func assertZhihuCookie(cookie string) error {
	val, ok := cookieValue(cookie, "z_c0")
	if !ok || val == "" {
		return &RefreshError{Code: "invalid_cookie"}
	}
	for i := 0; i < len(cookie); i++ {
		if cookie[i] < 0x20 || cookie[i] > 0x7e {
			return &RefreshError{Code: "invalid_cookie"}
		}
	}
	return nil
}

func zhihuHeaders(cookie string) http.Header {
	h := http.Header{}
	h.Set("Cookie", cookie)
	h.Set("User-Agent", zhihuUA)
	h.Set("Origin", zhihuOrigin)
	h.Set("Referer", zhihuOrigin+"/signin")
	h.Set("x-requested-with", "fetch")
	h.Set("Content-Type", "application/x-www-form-urlencoded;charset=UTF-8")
	return h
}

func doManualJSON(ctx context.Context, client *http.Client, method, rawURL string, hdrs http.Header, body io.Reader) (*http.Response, error) {
	reqCtx, cancel := context.WithTimeout(ctx, 15*time.Second)
	req, err := http.NewRequestWithContext(reqCtx, method, rawURL, body)
	if err != nil {
		cancel()
		return nil, err
	}
	req.Header = hdrs.Clone()
	cli := *client
	cli.CheckRedirect = func(*http.Request, []*http.Request) error {
		return http.ErrUseLastResponse
	}
	resp, err := cli.Do(req)
	if err != nil {
		cancel()
		return nil, err
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		_ = resp.Body.Close()
		cancel()
		return nil, &RefreshError{Code: fmt.Sprintf("upstream_http_%d", resp.StatusCode)}
	}
	resp.Body = &cancelReadCloser{ReadCloser: resp.Body, cancel: cancel}
	return resp, nil
}

type cancelReadCloser struct {
	io.ReadCloser
	cancel context.CancelFunc
}

func (c *cancelReadCloser) Close() error {
	err := c.ReadCloser.Close()
	c.cancel()
	return err
}

func zhihuAccount(ctx context.Context, client *http.Client, cookie string) (string, error) {
	if err := assertZhihuCookie(cookie); err != nil {
		return "", err
	}
	resp, err := doManualJSON(ctx, client, http.MethodGet, zhihuOrigin+"/api/v4/me?include=is_realname", zhihuHeaders(cookie), nil)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	var data struct {
		ID string `json:"id"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&data); err != nil || data.ID == "" {
		return "", &RefreshError{Code: "invalid_identity"}
	}
	return data.ID, nil
}

func refreshZhihuCookieHTTP(ctx context.Context, client *http.Client, cookie string, nowMs int64) (string, error) {
	if err := assertZhihuCookie(cookie); err != nil {
		return "", err
	}
	first, err := doManualJSON(ctx, client, http.MethodPost, zhihuOrigin+"/api/account/prod/token/refresh", zhihuHeaders(cookie), nil)
	if err != nil {
		return "", err
	}
	var tokenResp struct {
		RefreshToken string `json:"refresh_token"`
	}
	decErr := json.NewDecoder(first.Body).Decode(&tokenResp)
	_ = first.Body.Close()
	if decErr != nil || strings.TrimSpace(tokenResp.RefreshToken) == "" {
		return "", &RefreshError{Code: "missing_refresh_token"}
	}
	ts := strconv.FormatInt(nowMs, 10)
	mac := hmac.New(sha1.New, []byte(zhihuClientSecret))
	mac.Write([]byte("refresh_token" + zhihuClientID + "com.zhihu.web" + ts))
	sig := hex.EncodeToString(mac.Sum(nil))
	formPairs := [][2]string{
		{"client_id", zhihuClientID},
		{"grant_type", "refresh_token"},
		{"timestamp", ts},
		{"source", "com.zhihu.web"},
		{"signature", sig},
		{"refresh_token", tokenResp.RefreshToken},
	}
	var formBuf strings.Builder
	for i, p := range formPairs {
		if i > 0 {
			formBuf.WriteByte('&')
		}
		formBuf.WriteString(jsEncodeURIComponent(p[0]) + "=" + jsEncodeURIComponent(p[1]))
	}
	hdrs := zhihuHeaders(cookie)
	hdrs.Set("x-zse-83", "3_3.0")
	second, err := doManualJSON(ctx, client, http.MethodPost, zhihuOrigin+"/api/v3/oauth/sign_in", hdrs, strings.NewReader(EncryptZseV4(formBuf.String())))
	if err != nil {
		return "", err
	}
	setCookies := second.Header.Values("Set-Cookie")
	_ = second.Body.Close()
	var lastZC0 string
	for _, line := range setCookies {
		if strings.HasPrefix(line, "z_c0=") {
			lastZC0 = line
		}
	}
	lm := zC0Re.FindStringSubmatch(lastZC0)
	login := ""
	if len(lm) > 1 {
		login = lm[1]
	}
	lowLogin := strings.ToLower(login)
	expired := false
	if mm := maxAgeRe.FindStringSubmatch(lastZC0); len(mm) > 1 {
		if n, err := strconv.ParseInt(mm[1], 10, 64); err == nil && n <= 0 {
			expired = true
		}
	} else if em := expRe.FindStringSubmatch(lastZC0); len(em) > 1 {
		if t, err := http.ParseTime(strings.TrimSpace(em[1])); err == nil && t.UnixMilli() <= nowMs {
			expired = true
		}
	}
	if login == "" || lowLogin == "deleted" || lowLogin == "null" || lowLogin == `""` || expired {
		return "", &RefreshError{Code: "missing_new_cookie"}
	}
	parts := strings.Split(cookie, ";")
	out := make([]string, 0, len(parts))
	for _, p := range parts {
		trimmed := strings.TrimSpace(p)
		if strings.HasPrefix(trimmed, "z_c0=") {
			out = append(out, "z_c0="+login)
		} else if trimmed != "" {
			out = append(out, trimmed)
		}
	}
	return strings.Join(out, "; "), nil
}

func vercelAPI(ctx context.Context, client *http.Client, token, method, path string, payload any) (*http.Response, error) {
	u := "https://api.vercel.com" + path
	if vercelTeamID != "" {
		sep := "?"
		if strings.Contains(u, "?") {
			sep = "&"
		}
		u += sep + "teamId=" + url.QueryEscape(vercelTeamID)
	}
	var body io.Reader
	if payload != nil {
		b, err := json.Marshal(payload)
		if err != nil {
			return nil, err
		}
		body = bytes.NewReader(b)
	}
	hdrs := http.Header{}
	hdrs.Set("Authorization", "Bearer "+token)
	hdrs.Set("Content-Type", "application/json")
	return doManualJSON(ctx, client, method, u, hdrs, body)
}

func vercelPublish(ctx context.Context, client *http.Client, token, cookie string) (string, error) {
	project := url.PathEscape(vercelProjectID)
	envResp, err := vercelAPI(ctx, client, token, http.MethodGet, "/v9/projects/"+project+"/env", nil)
	if err != nil {
		return "", err
	}
	var envData struct {
		Envs []struct {
			ID        string   `json:"id"`
			Key       string   `json:"key"`
			Target    []string `json:"target"`
			GitBranch string   `json:"gitBranch"`
		} `json:"envs"`
	}
	decErr := json.NewDecoder(envResp.Body).Decode(&envData)
	_ = envResp.Body.Close()
	if decErr != nil {
		return "", decErr
	}
	var varID string
	for _, e := range envData.Envs {
		if e.Key != "ZHIHU_COOKIES" || e.GitBranch != "" {
			continue
		}
		hasProd := false
		allProd := true
		for _, t := range e.Target {
			if t == "production" {
				hasProd = true
			} else {
				allProd = false
			}
		}
		if hasProd && allProd {
			varID = e.ID
			break
		}
	}
	if varID == "" {
		return "", &RefreshError{Code: "production_cookie_variable_required"}
	}
	updResp, err := vercelAPI(ctx, client, token, http.MethodPatch, "/v9/projects/"+project+"/env/"+url.PathEscape(varID), map[string]string{"value": cookie})
	if err != nil {
		return "", err
	}
	_ = updResp.Body.Close()

	depResp, err := vercelAPI(ctx, client, token, http.MethodGet, "/v6/deployments?projectId="+project+"&target=production&state=READY&limit=1", nil)
	if err != nil {
		return "", err
	}
	var deps struct {
		Deployments []struct {
			UID  string `json:"uid"`
			Name string `json:"name"`
		} `json:"deployments"`
	}
	decErr = json.NewDecoder(depResp.Body).Decode(&deps)
	_ = depResp.Body.Close()
	if decErr != nil || len(deps.Deployments) == 0 || deps.Deployments[0].UID == "" || deps.Deployments[0].Name == "" {
		return "", &RefreshError{Code: "production_deployment_required"}
	}
	createResp, err := vercelAPI(ctx, client, token, http.MethodPost, "/v13/deployments", map[string]any{
		"name":             deps.Deployments[0].Name,
		"project":          vercelProjectID,
		"deploymentId":     deps.Deployments[0].UID,
		"target":           "production",
		"withLatestCommit": false,
	})
	if err != nil {
		return "", err
	}
	var created struct {
		ID string `json:"id"`
	}
	decErr = json.NewDecoder(createResp.Body).Decode(&created)
	_ = createResp.Body.Close()
	if decErr != nil || created.ID == "" {
		return "", &RefreshError{Code: "invalid_deployment"}
	}
	return created.ID, nil
}

func vercelStatus(ctx context.Context, client *http.Client, token, id string) (string, error) {
	resp, err := vercelAPI(ctx, client, token, http.MethodGet, "/v13/deployments/"+url.PathEscape(id), nil)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	var data struct {
		ReadyState string `json:"readyState"`
		ProjectID  string `json:"projectId"`
		Target     string `json:"target"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&data); err != nil || data.ProjectID != vercelProjectID || data.Target != "production" || data.ReadyState == "" {
		return "", &RefreshError{Code: "invalid_deployment"}
	}
	return data.ReadyState, nil
}

func RefreshBusinessCookie(ctx context.Context, pool *pgxpool.Pool, cfg config.Config, client *http.Client) (CookieRefreshResult, error) {
	if cfg.VercelAPIToken == "" {
		return CookieRefreshResult{}, &RefreshError{Code: "missing_vercel_configuration"}
	}
	if client == nil {
		client = http.DefaultClient
	}
	tx, err := pool.Begin(ctx)
	if err != nil {
		return CookieRefreshResult{}, err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	var acquired bool
	if err := tx.QueryRow(ctx, `select pg_try_advisory_xact_lock(734105981)`).Scan(&acquired); err != nil {
		return CookieRefreshResult{}, err
	}
	if !acquired {
		return CookieRefreshResult{Status: "busy"}, nil
	}
	var valueJSON []byte
	err = tx.QueryRow(ctx, `select value from private.maintenance_state where name='zhihu_cookie_refresh_state'`).Scan(&valueJSON)
	if errors.Is(err, pgx.ErrNoRows) {
		return CookieRefreshResult{}, &RefreshError{Code: "missing_imported_cookie_state"}
	}
	if err != nil {
		return CookieRefreshResult{}, err
	}
	var wrapper struct {
		Encrypted string `json:"encrypted"`
	}
	if err := json.Unmarshal(valueJSON, &wrapper); err != nil {
		return CookieRefreshResult{}, err
	}
	state, err := decryptCookieState(cfg.MaintenanceEncKey, wrapper.Encrypted)
	if err != nil {
		return CookieRefreshResult{}, err
	}
	save := func(next CookieState) error {
		enc, err := encryptCookieState(cfg.MaintenanceEncKey, next)
		if err != nil {
			return err
		}
		raw, _ := json.Marshal(map[string]string{"encrypted": enc})
		// Commit on pool (outside tx) so rotated credentials survive a subsequent network failure.
		_, err = pool.Exec(ctx, `update private.maintenance_state set value=$1::jsonb where name='zhihu_cookie_refresh_state'`, string(raw))
		return err
	}

	nowMs := time.Now().UnixMilli()
	const intervalMs = 23 * 60 * 60 * 1000

	if state.DeploymentID != "" {
		status, err := vercelStatus(ctx, client, cfg.VercelAPIToken, state.DeploymentID)
		if err != nil {
			return CookieRefreshResult{}, err
		}
		if status == "ERROR" || status == "CANCELED" {
			state.DeploymentID = ""
			if err := save(state); err != nil {
				return CookieRefreshResult{}, err
			}
		} else if status != "READY" {
			return CookieRefreshResult{Status: "deployment_pending", DeploymentID: state.DeploymentID}, nil
		} else {
			checkBase := cfg.RSSHubBaseURL
			if checkBase == "" {
				checkBase = "https://rss.ljhboard.cn"
			}
			u, err := url.Parse(checkBase + "/api/zhihu/check-cookie")
			if err != nil || u.Scheme != "https" {
				return CookieRefreshResult{}, &RefreshError{Code: "invalid_rsshub_url"}
			}
			resp, err := doManualJSON(ctx, client, http.MethodGet, u.String(), http.Header{}, nil)
			if err != nil {
				return CookieRefreshResult{}, err
			}
			var check struct {
				Code *int `json:"code"`
			}
			decErr := json.NewDecoder(resp.Body).Decode(&check)
			_ = resp.Body.Close()
			if decErr != nil || check.Code == nil || *check.Code != 0 {
				return CookieRefreshResult{}, &RefreshError{Code: "rsshub_login_check_failed"}
			}
			depID := state.DeploymentID
			state.PublishPending = false
			state.DeploymentID = ""
			if err := save(state); err != nil {
				return CookieRefreshResult{}, err
			}
			if state.RefreshedAt > 0 && nowMs-state.RefreshedAt < intervalMs {
				return CookieRefreshResult{Status: "published", DeploymentID: depID}, nil
			}
		}
	}

	if !state.PublishPending {
		if state.Candidate == "" {
			if state.RefreshedAt > 0 && nowMs-state.RefreshedAt < intervalMs {
				return CookieRefreshResult{Status: "not_due"}, nil
			}
			if err := assertZhihuCookie(state.Cookie); err != nil {
				return CookieRefreshResult{}, err
			}
			if state.AccountID == "" {
				acct, err := zhihuAccount(ctx, client, state.Cookie)
				if err != nil {
					var re *RefreshError
					if !errors.As(err, &re) || re.Code != "upstream_http_401" {
						return CookieRefreshResult{}, err
					}
				} else {
					state.AccountID = acct
				}
			}
			cand, err := refreshZhihuCookieHTTP(ctx, client, state.Cookie, nowMs)
			if err != nil {
				return CookieRefreshResult{}, err
			}
			state.Candidate = cand
			if err := save(state); err != nil {
				return CookieRefreshResult{}, err
			}
		}
		acct, err := zhihuAccount(ctx, client, state.Candidate)
		if err != nil {
			return CookieRefreshResult{}, err
		}
		if state.AccountID != "" && acct != state.AccountID {
			return CookieRefreshResult{}, &RefreshError{Code: "account_mismatch"}
		}
		changed := state.Cookie != state.Candidate
		state.Cookie = state.Candidate
		state.AccountID = acct
		state.RefreshedAt = nowMs
		state.PublishPending = changed
		state.Candidate = ""
		if err := save(state); err != nil {
			return CookieRefreshResult{}, err
		}
		if !changed {
			return CookieRefreshResult{Status: "unchanged"}, nil
		}
	}

	depID, err := vercelPublish(ctx, client, cfg.VercelAPIToken, state.Cookie)
	if err != nil {
		return CookieRefreshResult{}, err
	}
	state.DeploymentID = depID
	if err := save(state); err != nil {
		return CookieRefreshResult{}, err
	}
	return CookieRefreshResult{Status: "deployment_pending", DeploymentID: depID}, nil
}
