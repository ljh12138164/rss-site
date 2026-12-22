package main

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"time"

	"github.com/ljh12138164/rss-site/apps/api-go/internal/httpx"
	"github.com/ljh12138164/rss-site/apps/api-go/internal/signals"
)

var cronSourceRe = regexp.MustCompile(`^[a-z0-9-]+$`)

type businessJob struct {
	Source         string `json:"source"`
	Name           string `json:"name,omitempty"`
	Schedule       string `json:"schedule"`
	Path           string `json:"path"`
	UTCHourModulo9 *int   `json:"utcHourModulo9,omitempty"`
}

func readBusinessJobs() ([]businessJob, error) {
	raw, err := os.ReadFile(filepath.Join("deploy", "server", "business-jobs.json"))
	if err != nil {
		return nil, err
	}
	var jobs []businessJob
	if err := json.Unmarshal(raw, &jobs); err != nil {
		return nil, err
	}
	seen := map[string]bool{}
	for _, j := range jobs {
		if !cronSourceRe.MatchString(j.Source) || seen[j.Source] || j.Schedule == "" || !strings.HasPrefix(j.Path, "/cron/") {
			return nil, errors.New("invalid configuration")
		}
		seen[j.Source] = true
	}
	return jobs, nil
}

func printCronSQL() error {
	secret := os.Getenv("CRON_SECRET")
	if secret == "" || strings.ContainsAny(secret, "\r\n\x00") {
		return errors.New("invalid configuration")
	}
	jobs, err := readBusinessJobs()
	if err != nil {
		return err
	}
	jobsRaw, err := httpx.MarshalNoEscape(jobs)
	if err != nil {
		return err
	}
	migDir := filepath.Join("deploy", "postgres", "migrations")
	entries, err := os.ReadDir(migDir)
	if err != nil {
		return err
	}
	var names []string
	for _, e := range entries {
		if !e.IsDir() && strings.HasSuffix(e.Name(), ".sql") {
			names = append(names, e.Name())
		}
	}
	sort.Strings(names)
	var migBuf strings.Builder
	for _, name := range names {
		b, err := os.ReadFile(filepath.Join(migDir, name))
		if err != nil {
			return err
		}
		migBuf.Write(b)
		migBuf.WriteByte('\n')
	}
	quote := func(v string) string { return "'" + strings.ReplaceAll(v, "'", "''") + "'" }
	fmt.Printf("\nset log_statement='none';\nset log_min_error_statement='panic';\nset log_error_verbosity='terse';\nbegin;\n%sinsert into private.business_cron_settings(singleton,secret) values (true,%s)\n  on conflict (singleton) do update set secret=excluded.secret;\nselect private.sync_business_jobs(%s::jsonb);\ncommit;\n",
		migBuf.String(), quote(secret), quote(string(jobsRaw)))
	return nil
}

func runVerifyCronSources(csv string) error {
	secret := strings.TrimSpace(os.Getenv("CRON_SECRET"))
	if secret == "" {
		return errors.New("CRON_SECRET 不能为空")
	}
	port := strings.TrimSpace(os.Getenv("PORT"))
	if port == "" {
		port = "3000"
	}
	baseURL := "http://127.0.0.1:" + port
	jobs, err := readBusinessJobs()
	if err != nil {
		return err
	}
	bySource := make(map[string]businessJob, len(jobs))
	for _, j := range jobs {
		bySource[j.Source] = j
	}
	seen := map[string]bool{}
	var requested []businessJob
	for _, part := range strings.Split(csv, ",") {
		src := strings.TrimSpace(part)
		if src == "" || seen[src] {
			continue
		}
		seen[src] = true
		j, ok := bySource[src]
		if !ok {
			return fmt.Errorf("Unknown business job: %s", src)
		}
		requested = append(requested, j)
	}
	if len(requested) == 0 {
		return errors.New("At least one requested business job is required")
	}
	cli := &http.Client{
		Timeout: 180 * time.Second,
		CheckRedirect: func(*http.Request, []*http.Request) error {
			return http.ErrUseLastResponse
		},
	}
	type failEntry struct {
		Source string `json:"source"`
		Reason string `json:"reason"`
	}
	verified := make([]string, 0)
	failed := make([]failEntry, 0)
	for _, j := range requested {
		postJSON := func(path string, body []byte) (*http.Response, error) {
			req, err := http.NewRequest(http.MethodPost, baseURL+path, bytes.NewReader(body))
			if err != nil {
				return nil, err
			}
			req.Header.Set("Authorization", "Bearer "+secret)
			req.Header.Set("Content-Type", "application/json")
			return cli.Do(req)
		}
		if strings.HasPrefix(j.Path, "/cron/signals/") {
			if _, ok := signals.FindSource(j.Source); !ok || j.Path != "/cron/signals/"+j.Source {
				failed = append(failed, failEntry{Source: j.Source, Reason: "Invalid configured job path"})
				continue
			}
			resp, err := postJSON(j.Path, []byte(`{"source":"setup:cron"}`))
			if err != nil {
				failed = append(failed, failEntry{Source: j.Source, Reason: "request_failed"})
				continue
			}
			raw, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
			_ = resp.Body.Close()
			if resp.StatusCode < 200 || resp.StatusCode >= 300 {
				failed = append(failed, failEntry{Source: j.Source, Reason: fmt.Sprintf("HTTP %d", resp.StatusCode)})
				continue
			}
			var res struct {
				BatchID   string `json:"batchId"`
				ItemCount int    `json:"itemCount"`
			}
			if json.Unmarshal(raw, &res) != nil || !httpx.IsUUID(res.BatchID) || res.ItemCount < 1 {
				failed = append(failed, failEntry{Source: j.Source, Reason: "invalid_ingestion_response"})
				continue
			}
			vBody, _ := httpx.MarshalNoEscape(map[string]any{"batchId": res.BatchID, "itemCount": res.ItemCount})
			vResp, err := postJSON("/cron/verify/"+j.Source, vBody)
			if err != nil || vResp.StatusCode < 200 || vResp.StatusCode >= 300 {
				if vResp != nil {
					_ = vResp.Body.Close()
				}
				failed = append(failed, failEntry{Source: j.Source, Reason: "target_verification_failed"})
				continue
			}
			var vr struct {
				Verified bool `json:"verified"`
			}
			_ = json.NewDecoder(vResp.Body).Decode(&vr)
			_ = vResp.Body.Close()
			if !vr.Verified {
				failed = append(failed, failEntry{Source: j.Source, Reason: "target_verification_failed"})
				continue
			}
			verified = append(verified, j.Source)
			continue
		}
		resp, err := postJSON(j.Path, []byte(`{"source":"deploy:activate"}`))
		if err != nil {
			failed = append(failed, failEntry{Source: j.Source, Reason: "request_failed"})
			continue
		}
		_ = resp.Body.Close()
		if resp.StatusCode < 200 || resp.StatusCode >= 300 {
			failed = append(failed, failEntry{Source: j.Source, Reason: fmt.Sprintf("维护任务 %s 验证失败（HTTP %d）", j.Source, resp.StatusCode)})
			continue
		}
		verified = append(verified, j.Source)
	}
	type verifyReport struct {
		Verified []string    `json:"verified"`
		Failed   []failEntry `json:"failed"`
	}
	// Preserve key order ("verified" before "failed") matched by verify-release-runtime.
	out, _ := httpx.MarshalNoEscape(verifyReport{Verified: verified, Failed: failed})
	fmt.Println(string(out))
	return nil
}
