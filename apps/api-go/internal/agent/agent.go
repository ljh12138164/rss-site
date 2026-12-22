package agent

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"regexp"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/ljh12138164/rss-site/apps/api-go/internal/config"
	"github.com/ljh12138164/rss-site/apps/api-go/internal/httpx"
	"github.com/ljh12138164/rss-site/apps/api-go/internal/shared"
	"github.com/ljh12138164/rss-site/apps/api-go/internal/signals"
)

var (
	errInvalidInput = errors.New("invalid_input")
	errLeaseLost    = errors.New("lease_lost")
	modelNameRe     = regexp.MustCompile(`(?i)^[a-z0-9.-]{1,100}$`)
	issueCodeRe     = regexp.MustCompile(`^[a-z][a-z0-9_]{0,79}$`)
	sha256HexRe     = regexp.MustCompile(`^[a-f0-9]{64}$`)
	dailySectionSet = map[string]bool{
		"ai": true, "technology": true, "news": true, "social": true, "finance": true, "games": true,
	}
	dailyArticleSourceIDs = func() []string {
		srcs := signals.ArticleSources()
		ids := make([]string, 0, len(srcs))
		for _, s := range srcs {
			ids = append(ids, s.ID)
		}
		return ids
	}()
)

type Service struct {
	pool *pgxpool.Pool
	cfg  config.Config
}

func NewService(pool *pgxpool.Pool, cfg config.Config) *Service {
	return &Service{pool: pool, cfg: cfg}
}

type jobHandle struct {
	ID                   string
	ReportDate           string
	RunToken             string
	NotificationAttempts int
}

type dailySource struct {
	ID          string  `json:"id"`
	Source      string  `json:"source"`
	SourceName  string  `json:"sourceName"`
	Section     string  `json:"section"`
	Title       string  `json:"title"`
	URL         string  `json:"url"`
	ImageURL    *string `json:"imageUrl"`
	PublishedAt *string `json:"publishedAt"`
	FirstSeenAt string  `json:"firstSeenAt"`
}

type dailyMaterial struct {
	dailySource
	Text      string `json:"text"`
	IsExcerpt bool   `json:"isExcerpt"`
}

type frozenInput struct {
	Materials     []dailyMaterial `json:"materials"`
	Prompt        string          `json:"prompt"`
	UserInput     string          `json:"userInput"`
	Hash          string          `json:"hash"`
	PromptVersion string          `json:"promptVersion"`
}

func asMap(v any) (map[string]any, error) {
	m, ok := v.(map[string]any)
	if !ok || m == nil {
		return nil, errInvalidInput
	}
	return m, nil
}

func asString(v any) (string, bool) {
	s, ok := v.(string)
	return s, ok
}

func asInt(v any) (int, bool) {
	switch n := v.(type) {
	case json.Number:
		i, err := n.Int64()
		return int(i), err == nil
	case float64:
		if n != float64(int(n)) {
			return 0, false
		}
		return int(n), true
	case int:
		return n, true
	default:
		return 0, false
	}
}

func parseReportDate(v any) (string, error) {
	s, ok := asString(v)
	if !ok || !shared.IsReportDate(s) {
		return "", errInvalidInput
	}
	return s, nil
}

func parseUUID(v any) (string, error) {
	s, ok := asString(v)
	if !ok || !httpx.IsUUID(s) {
		return "", errInvalidInput
	}
	return s, nil
}

func parseTimestamp(v any) (time.Time, error) {
	s, ok := asString(v)
	if !ok {
		return time.Time{}, errInvalidInput
	}
	if t, err := time.Parse(time.RFC3339Nano, s); err == nil {
		return t.UTC(), nil
	}
	if t, err := time.Parse(time.RFC3339, s); err == nil {
		return t.UTC(), nil
	}
	return time.Time{}, errInvalidInput
}

func parseJob(v any) (jobHandle, error) {
	m, err := asMap(v)
	if err != nil {
		return jobHandle{}, err
	}
	id, err := parseUUID(m["id"])
	if err != nil {
		return jobHandle{}, err
	}
	rd, err := parseReportDate(m["report_date"])
	if err != nil {
		return jobHandle{}, err
	}
	rt := ""
	if m["run_token"] != nil {
		rt, err = parseUUID(m["run_token"])
		if err != nil {
			return jobHandle{}, err
		}
	}
	na := 0
	if n, ok := asInt(m["notification_attempts"]); ok && n >= 0 {
		na = n
	}
	return jobHandle{ID: id, ReportDate: rd, RunToken: rt, NotificationAttempts: na}, nil
}

func checkExactKeys(m map[string]any, keys []string) error {
	if len(m) != len(keys) {
		return errInvalidInput
	}
	for _, k := range keys {
		if _, ok := m[k]; !ok {
			return errInvalidInput
		}
	}
	return nil
}

func validateTextField(v any, maxRunes int, allowEmpty bool) (string, error) {
	s, ok := asString(v)
	if !ok || strings.TrimSpace(s) != s {
		return "", errInvalidInput
	}
	if !allowEmpty && s == "" {
		return "", errInvalidInput
	}
	if utf8.RuneCountInString(s) > maxRunes {
		return "", errInvalidInput
	}
	return s, nil
}

func validateRefs(v any, maxLen int, allowEmpty bool) ([]string, error) {
	arr, ok := v.([]any)
	if !ok || (!allowEmpty && len(arr) == 0) || len(arr) > maxLen {
		return nil, errInvalidInput
	}
	seen := map[string]bool{}
	out := make([]string, len(arr))
	for i, el := range arr {
		s, ok := asString(el)
		if !ok || seen[s] {
			return nil, errInvalidInput
		}
		seen[s] = true
		out[i] = s
	}
	return out, nil
}

// ValidateDailyDraft mirrors shared/daily-report.ts validateDailyDraft.
func ValidateDailyDraft(v any, sources []dailySource) (map[string]any, int, error) {
	root, err := asMap(v)
	if err != nil {
		return nil, 0, err
	}
	if err := checkExactKeys(root, []string{"overview", "headlineId", "stories"}); err != nil {
		return nil, 0, err
	}
	overview, err := asMap(root["overview"])
	if err != nil {
		return nil, 0, err
	}
	if err := checkExactKeys(overview, []string{"text", "sourceIds"}); err != nil {
		return nil, 0, err
	}
	ovText, err := validateTextField(overview["text"], 400, true)
	if err != nil {
		return nil, 0, err
	}
	ovRefs, err := validateRefs(overview["sourceIds"], 36, true)
	if err != nil {
		return nil, 0, err
	}
	storiesRaw, ok := root["stories"].([]any)
	if !ok || len(storiesRaw) > 12 {
		return nil, 0, errInvalidInput
	}
	if len(storiesRaw) == 0 {
		if root["headlineId"] != nil || ovText != "" || len(ovRefs) != 0 {
			return nil, 0, errInvalidInput
		}
		return root, 0, nil
	}
	if ovText == "" || len(ovRefs) == 0 || root["headlineId"] != "s1" {
		return nil, 0, errInvalidInput
	}
	registry := make(map[string]dailySource, len(sources))
	for _, s := range sources {
		registry[s.ID] = s
	}
	used := map[string]bool{}
	repCount := map[string]int{}
	for idx, sv := range storiesRaw {
		st, err := asMap(sv)
		if err != nil {
			return nil, 0, err
		}
		keys := []string{"id", "section", "title", "summary", "sourceIds"}
		hasClaims := false
		if _, ok := st["claims"]; ok {
			keys = append(keys, "claims")
			hasClaims = true
		}
		if err := checkExactKeys(st, keys); err != nil {
			return nil, 0, err
		}
		sec, _ := asString(st["section"])
		if st["id"] != fmt.Sprintf("s%d", idx+1) || !dailySectionSet[sec] {
			return nil, 0, errInvalidInput
		}
		if _, err := validateTextField(st["title"], 100, false); err != nil {
			return nil, 0, err
		}
		if _, err := validateTextField(st["summary"], 300, false); err != nil {
			return nil, 0, err
		}
		sRefs, err := validateRefs(st["sourceIds"], 3, false)
		if err != nil {
			return nil, 0, err
		}
		storySourceSet := map[string]bool{}
		for _, id := range sRefs {
			storySourceSet[id] = true
		}
		if hasClaims {
			claims, ok := st["claims"].([]any)
			if !ok || len(claims) == 0 || len(claims) > 8 {
				return nil, 0, errInvalidInput
			}
			seenClaims := map[string]bool{}
			for _, cv := range claims {
				cm, err := asMap(cv)
				if err != nil {
					return nil, 0, err
				}
				if err := checkExactKeys(cm, []string{"text", "sourceIds"}); err != nil {
					return nil, 0, err
				}
				ct, err := validateTextField(cm["text"], 300, false)
				if err != nil {
					return nil, 0, err
				}
				cRefs, err := validateRefs(cm["sourceIds"], 3, false)
				if err != nil {
					return nil, 0, err
				}
				if seenClaims[ct] {
					return nil, 0, errInvalidInput
				}
				for _, cid := range cRefs {
					if !storySourceSet[cid] {
						return nil, 0, errInvalidInput
					}
				}
				seenClaims[ct] = true
			}
		}
		hasSectionMatch := false
		for _, id := range sRefs {
			src, exists := registry[id]
			if !exists {
				return nil, 0, errInvalidInput
			}
			if src.Section == sec {
				hasSectionMatch = true
			}
			used[id] = true
		}
		if !hasSectionMatch {
			return nil, 0, errInvalidInput
		}
		rep := registry[sRefs[0]].Source
		if rep == "" {
			return nil, 0, errInvalidInput
		}
		repCount[rep]++
		if repCount[rep] > 2 {
			return nil, 0, errInvalidInput
		}
	}
	for _, id := range ovRefs {
		if !used[id] {
			return nil, 0, errInvalidInput
		}
	}
	return root, len(storiesRaw), nil
}

func validateFrozen(v any) (frozenInput, error) {
	m, err := asMap(v)
	if err != nil {
		return frozenInput{}, err
	}
	mats, ok := m["materials"].([]any)
	if !ok || len(mats) > 48 {
		return frozenInput{}, errInvalidInput
	}
	prompt, ok1 := asString(m["prompt"])
	userInput, ok2 := asString(m["userInput"])
	hash, ok3 := asString(m["hash"])
	promptVersion, ok4 := asString(m["promptVersion"])
	if !ok1 || !ok2 || !ok3 || !sha256HexRe.MatchString(hash) || !ok4 || len(promptVersion) > 100 {
		return frozenInput{}, errInvalidInput
	}
	outMats := make([]dailyMaterial, len(mats))
	for i, mv := range mats {
		item, err := asMap(mv)
		if err != nil {
			return frozenInput{}, err
		}
		id, err := parseUUID(item["id"])
		if err != nil {
			return frozenInput{}, err
		}
		src, ok1 := asString(item["source"])
		srcName, ok2 := asString(item["sourceName"])
		title, ok3 := asString(item["title"])
		rawURL, ok4 := asString(item["url"])
		sec, ok5 := asString(item["section"])
		text, ok6 := asString(item["text"])
		isExcerpt, ok7 := item["isExcerpt"].(bool)
		if !ok1 || !ok2 || !ok3 || !ok4 || !shared.SafeWebURL(rawURL) || !ok5 || !dailySectionSet[sec] || !ok6 || !ok7 {
			return frozenInput{}, errInvalidInput
		}
		var imgPtr *string
		if item["imageUrl"] != nil {
			img, ok := asString(item["imageUrl"])
			if !ok || !shared.SafeWebURL(img) {
				return frozenInput{}, errInvalidInput
			}
			imgPtr = &img
		}
		fsAt, err := parseTimestamp(item["firstSeenAt"])
		if err != nil {
			return frozenInput{}, err
		}
		var pubPtr *string
		if item["publishedAt"] != nil {
			pt, err := parseTimestamp(item["publishedAt"])
			if err != nil {
				return frozenInput{}, err
			}
			ps := pt.Format(time.RFC3339Nano)
			pubPtr = &ps
		}
		outMats[i] = dailyMaterial{
			dailySource: dailySource{
				ID:          id,
				Source:      src,
				SourceName:  srcName,
				Section:     sec,
				Title:       title,
				URL:         rawURL,
				ImageURL:    imgPtr,
				PublishedAt: pubPtr,
				FirstSeenAt: fsAt.Format(time.RFC3339Nano),
			},
			Text:      text,
			IsExcerpt: isExcerpt,
		}
	}
	return frozenInput{
		Materials:     outMats,
		Prompt:        prompt,
		UserInput:     userInput,
		Hash:          hash,
		PromptVersion: promptVersion,
	}, nil
}

func (s *Service) Handle(w http.ResponseWriter, r *http.Request) {
	if !httpx.MatchesBearerToken(r, s.cfg.AgentServiceToken) {
		httpx.WriteError(w, http.StatusUnauthorized, "Unauthorized")
		return
	}
	var input map[string]any
	if err := httpx.ReadJSON(w, r, 2*1024*1024, &input); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "invalid_input")
		return
	}
	res, err := s.dispatch(r.Context(), input)
	if err != nil {
		if errors.Is(err, errLeaseLost) {
			httpx.WriteError(w, http.StatusConflict, "lease_lost")
			return
		}
		if errors.Is(err, errInvalidInput) {
			httpx.WriteError(w, http.StatusBadRequest, "invalid_input")
			return
		}
		if err.Error() == "invalid_operation" {
			httpx.WriteError(w, http.StatusBadRequest, "invalid_operation")
			return
		}
		httpx.WriteError(w, http.StatusServiceUnavailable, "repository_unavailable")
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"result": res})
}

func (s *Service) dispatch(ctx context.Context, input map[string]any) (any, error) {
	op, _ := asString(input["operation"])
	switch op {
	case "recordHotRankingGeneration":
		return s.recordHotRankingGeneration(ctx, input)
	case "article":
		id, err := parseUUID(input["id"])
		if err != nil {
			return nil, err
		}
		var out struct {
			ID          string  `json:"id"`
			Title       string  `json:"title"`
			Summary     *string `json:"summary"`
			ContentHTML *string `json:"contentHtml"`
		}
		err = s.pool.QueryRow(ctx, `select id::text,title,summary,content_html from public.signal_articles where id=$1::uuid limit 1`, id).
			Scan(&out.ID, &out.Title, &out.Summary, &out.ContentHTML)
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, nil
		}
		return out, err
	case "skill":
		id, ok := asString(input["id"])
		if !ok || !shared.ValidSkillID(id) {
			return nil, errInvalidInput
		}
		var out struct {
			Title    string  `json:"title"`
			Markdown *string `json:"markdown"`
		}
		err := s.pool.QueryRow(ctx, `select name,skill_markdown from public.skill_details where skill_id=$1 limit 1`, id).
			Scan(&out.Title, &out.Markdown)
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, nil
		}
		return out, err
	case "submit":
		rd, err := parseReportDate(input["date"])
		if err != nil {
			return nil, err
		}
		retry := false
		if rv, exists := input["retry"]; exists {
			b, ok := rv.(bool)
			if !ok {
				return nil, errInvalidInput
			}
			retry = b
		}
		trig, ok := asString(input["trigger"])
		if !ok || (trig != "auto" && trig != "manual") {
			return nil, errInvalidInput
		}
		return s.submit(ctx, rd, retry, trig)
	case "status":
		rd, err := parseReportDate(input["date"])
		if err != nil {
			return nil, err
		}
		return s.status(ctx, rd)
	case "claim":
		return s.claim(ctx)
	case "heartbeat":
		h, err := parseJob(input["job"])
		if err != nil {
			return nil, err
		}
		tag, err := s.pool.Exec(ctx, `update daily_report_jobs set lease_until=now()+interval '5 minutes', updated_at=now()
			where report_date=$1 and run_token=$2 and status='running' and lease_until>now()`, h.ReportDate, h.RunToken)
		return tag.RowsAffected() == 1, err
	case "candidates":
		h, err := parseJob(input["job"])
		if err != nil {
			return nil, err
		}
		snap, err := parseTimestamp(input["snapshotAt"])
		if err != nil {
			return nil, err
		}
		return s.candidates(ctx, h, snap)
	case "history":
		rd, err := parseReportDate(input["date"])
		if err != nil {
			return nil, err
		}
		return s.history(ctx, rd)
	case "freeze":
		h, err := parseJob(input["job"])
		if err != nil {
			return nil, err
		}
		fr, err := validateFrozen(input["input"])
		if err != nil {
			return nil, err
		}
		snap, err := parseTimestamp(input["snapshotAt"])
		if err != nil {
			return nil, err
		}
		raw, _ := httpx.MarshalNoEscape(fr)
		tag, err := s.pool.Exec(ctx, `update daily_report_jobs set input_snapshot=$1::text::jsonb, input_hash=$2,
			prompt_snapshot=$3, prompt_version=$4, snapshot_at=$5, updated_at=now()
			where report_date=$6 and run_token=$7 and status='running' and lease_until>now() and input_snapshot is null`,
			string(raw), fr.Hash, fr.Prompt, fr.PromptVersion, snap, h.ReportDate, h.RunToken)
		if err != nil {
			return nil, err
		}
		if tag.RowsAffected() == 0 {
			return nil, errLeaseLost
		}
		return nil, nil
	case "release":
		h, err := parseJob(input["job"])
		if err != nil {
			return nil, err
		}
		_, err = s.pool.Exec(ctx, `update daily_report_jobs set lease_until=now()-interval '1 second', updated_at=now()
			where report_date=$1 and run_token=$2 and status='running'`, h.ReportDate, h.RunToken)
		return nil, err
	case "finish":
		h, err := parseJob(input["job"])
		if err != nil {
			return nil, err
		}
		st, _ := asString(input["status"])
		if st != "no_material" && st != "no_news" && st != "failed" {
			return nil, errInvalidInput
		}
		var codePtr *string
		if input["code"] != nil {
			c, ok := asString(input["code"])
			if !ok || len(c) > 100 {
				return nil, errInvalidInput
			}
			codePtr = &c
		}
		retry, ok := input["retry"].(bool)
		if !ok {
			return nil, errInvalidInput
		}
		var metricsJSON *string
		if mv, exists := input["metrics"]; exists && mv != nil {
			mm, err := asMap(mv)
			if err != nil {
				return nil, err
			}
			b, _ := httpx.MarshalNoEscape(mm)
			ms := string(b)
			metricsJSON = &ms
		}
		_, err = s.pool.Exec(ctx, `update daily_report_jobs set
			status=case when $1 and attempt_count<attempt_limit then 'retry_wait' else $2 end,
			next_attempt_at=now()+case when attempt_count=1 then interval '2 minutes' else interval '10 minutes' end,
			last_error_code=$3, metrics=coalesce($4::text::jsonb,metrics),
			run_token=null, lease_until=null, finished_at=now(), updated_at=now()
			where report_date=$5 and run_token=$6 and status='running' and lease_until>now()`,
			retry, st, codePtr, metricsJSON, h.ReportDate, h.RunToken)
		return nil, err
	case "publish":
		h, err := parseJob(input["job"])
		if err != nil {
			return nil, err
		}
		metrics, err := asMap(input["metrics"])
		if err != nil {
			return nil, err
		}
		return s.publish(ctx, h, input["draft"], metrics)
	case "claimNotification":
		return s.claimNotification(ctx)
	case "finishNotification":
		h, err := parseJob(input["job"])
		if err != nil {
			return nil, err
		}
		okVal, ok := input["ok"].(bool)
		if !ok {
			return nil, errInvalidInput
		}
		delays := []int{60, 300, 1800, 7200, 21600}
		delay := 21600
		if h.NotificationAttempts >= 1 && h.NotificationAttempts <= len(delays) {
			delay = delays[h.NotificationAttempts-1]
		}
		nextStatus := "pending"
		if okVal {
			nextStatus = "accepted"
		} else if h.NotificationAttempts >= 6 {
			nextStatus = "failed"
		}
		_, err = s.pool.Exec(ctx, `update daily_report_jobs set notification_status=$1,
			notification_next_at=now()+$2*interval '1 second',updated_at=now()
			where report_date=$3 and notification_attempts=$4 and notification_status='pending'`,
			nextStatus, delay, h.ReportDate, h.NotificationAttempts)
		return nil, err
	default:
		return nil, errors.New("invalid_operation")
	}
}

func (s *Service) recordHotRankingGeneration(ctx context.Context, input map[string]any) (bool, error) {
	phase, _ := asString(input["phase"])
	model, _ := asString(input["model"])
	status, _ := asString(input["status"])
	elapsedMs, okElapsed := asInt(input["elapsedMs"])
	resultTruncated, okTrunc := input["resultTruncated"].(bool)
	artRaw, okArt := input["articleIds"].([]any)
	if (phase != "analysis" && phase != "review") || !okArt || len(artRaw) < 1 || len(artRaw) > 6 ||
		!modelNameRe.MatchString(model) || !okElapsed || elapsedMs < 0 || elapsedMs > 300000 ||
		(status != "ok" && status != "recovered" && status != "failed") || !okTrunc {
		return false, errInvalidInput
	}
	var issueCode *string
	if status == "ok" {
		if input["issueCode"] != nil {
			return false, errInvalidInput
		}
	} else {
		ic, ok := asString(input["issueCode"])
		if !ok || !issueCodeRe.MatchString(ic) {
			return false, errInvalidInput
		}
		issueCode = &ic
	}
	var resPtr *string
	if input["result"] == nil {
		if status != "failed" || resultTruncated {
			return false, errInvalidInput
		}
	} else {
		rs, ok := asString(input["result"])
		if !ok || strings.ContainsRune(rs, '\x00') || len(rs) > 32768 {
			return false, errInvalidInput
		}
		resPtr = &rs
	}
	batchID, err := parseUUID(input["batchId"])
	if err != nil {
		return false, err
	}
	seen := map[string]bool{}
	ids := make([]string, len(artRaw))
	for i, rv := range artRaw {
		id, err := parseUUID(rv)
		if err != nil || seen[id] {
			return false, errInvalidInput
		}
		seen[id] = true
		ids[i] = id
	}
	startedAt, err := parseTimestamp(input["startedAt"])
	if err != nil {
		return false, err
	}
	_, err = s.pool.Exec(ctx, `insert into private.hot_ranking_generations
		(batch_id,phase,article_ids,model,started_at,elapsed_ms,status,issue_code,result,result_truncated)
		values ($1::uuid,$2,$3::uuid[],$4,$5,$6,$7,$8,$9,$10) on conflict do nothing`,
		batchID, phase, ids, model, startedAt, elapsedMs, status, issueCode, resPtr, resultTruncated)
	return err == nil, err
}

func (s *Service) status(ctx context.Context, date string) (any, error) {
	var out struct {
		ID                 string     `json:"id"`
		ReportDate         string     `json:"report_date"`
		Status             string     `json:"status"`
		AttemptCount       int        `json:"attempt_count"`
		AttemptLimit       int        `json:"attempt_limit"`
		LastErrorCode      *string    `json:"last_error_code"`
		FinishedAt         *time.Time `json:"finished_at"`
		NotificationStatus *string    `json:"notification_status"`
	}
	var rd time.Time
	err := s.pool.QueryRow(ctx, `select id::text, report_date, status, attempt_count, attempt_limit,
		last_error_code, finished_at, notification_status from daily_report_jobs where report_date=$1::date`, date).
		Scan(&out.ID, &rd, &out.Status, &out.AttemptCount, &out.AttemptLimit, &out.LastErrorCode, &out.FinishedAt, &out.NotificationStatus)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	out.ReportDate = rd.Format("2006-01-02")
	return out, nil
}

func (s *Service) submit(ctx context.Context, date string, retry bool, trigger string) (any, error) {
	start, end, ok := shared.ReportWindow(date)
	if !ok {
		return nil, errInvalidInput
	}
	if _, err := s.pool.Exec(ctx, `insert into daily_report_jobs (report_date, window_start, window_end, trigger_kind)
		values ($1::date, $2, $3, $4) on conflict (report_date) do nothing`, date, start, end, trigger); err != nil {
		return nil, err
	}
	if retry {
		if _, err := s.pool.Exec(ctx, `update daily_report_jobs set status='queued', next_attempt_at=now(),
			attempt_limit=attempt_count+1, trigger_kind='manual', updated_at=now(), finished_at=null
			where report_date=$1::date and status in ('failed','no_material')`, date); err != nil {
			return nil, err
		}
	}
	return s.status(ctx, date)
}

func scanDailyJob(row pgx.Row) (map[string]any, error) {
	var id, status string
	var rd time.Time
	var attemptCount, attemptLimit, notifAttempts int
	var runToken *string
	var inputSnap json.RawMessage
	var snapAt *time.Time
	err := row.Scan(&id, &rd, &status, &attemptCount, &attemptLimit, &runToken, &inputSnap, &snapAt, &notifAttempts)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	var snapVal any
	if len(inputSnap) > 0 {
		_ = json.Unmarshal(inputSnap, &snapVal)
	}
	return map[string]any{
		"id":                    id,
		"report_date":           rd.Format("2006-01-02"),
		"status":                status,
		"attempt_count":         attemptCount,
		"attempt_limit":         attemptLimit,
		"run_token":             runToken,
		"input_snapshot":        snapVal,
		"snapshot_at":           snapAt,
		"notification_attempts": notifAttempts,
	}, nil
}

func (s *Service) claim(ctx context.Context) (any, error) {
	_, _ = s.pool.Exec(ctx, `update daily_report_jobs set status='failed', finished_at=now(), updated_at=now(),
		last_error_code='lease_exhausted', run_token=null, lease_until=null
		where status='running' and lease_until<now() and attempt_count>=attempt_limit`)
	token := httpx.NewUUID()
	row := s.pool.QueryRow(ctx, `with candidate as (
		select report_date from daily_report_jobs where attempt_count<attempt_limit and
		((status in ('queued','retry_wait') and next_attempt_at<=now()) or (status='running' and lease_until<now()))
		order by next_attempt_at, report_date for update skip locked limit 1
	) update daily_report_jobs j set status='running', attempt_count=attempt_count+1,
		run_token=$1, lease_until=now()+interval '5 minutes', started_at=now(), updated_at=now()
		from candidate c where j.report_date=c.report_date
		returning j.id::text, j.report_date, j.status, j.attempt_count, j.attempt_limit, j.run_token::text, j.input_snapshot, j.snapshot_at, j.notification_attempts`, token)
	return scanDailyJob(row)
}

func (s *Service) claimNotification(ctx context.Context) (any, error) {
	_, _ = s.pool.Exec(ctx, `update daily_report_jobs set notification_status='failed' where notification_status='pending'
		and notification_attempts>=6 and notification_next_at<=now()`)
	row := s.pool.QueryRow(ctx, `with candidate as (
		select report_date from daily_report_jobs where status='published' and notification_status='pending'
		and notification_attempts<6 and notification_next_at<=now() order by notification_next_at for update skip locked limit 1
	) update daily_report_jobs j set notification_attempts=notification_attempts+1,
		notification_next_at=now()+interval '1 minute',updated_at=now() from candidate c
		where j.report_date=c.report_date
		returning j.id::text, j.report_date, j.status, j.attempt_count, j.attempt_limit, j.run_token::text, j.input_snapshot, j.snapshot_at, j.notification_attempts`)
	return scanDailyJob(row)
}

func (s *Service) candidates(ctx context.Context, h jobHandle, snapshotAt time.Time) (any, error) {
	start, end, ok := shared.ReportWindow(h.ReportDate)
	if !ok {
		return nil, errInvalidInput
	}
	rows, err := s.pool.Query(ctx, `with eligible as (
		select *, coalesce(published_at,first_seen_at) as effective_at,
			row_number() over(partition by source order by coalesce(published_at,first_seen_at) desc,id) as source_rank
		from signal_articles where source=any($1) and is_indexable=true
		and section in ('ai','technology','news','social','finance','games')
		and coalesce(published_at,first_seen_at)>=$2 and coalesce(published_at,first_seen_at)<$3
		and first_seen_at<=$4 and length(coalesce(nullif(content_html,''),summary,''))>=40
		and octet_length(coalesce(nullif(content_html,''),summary,''))<=524288
	), ranked as (
		select *, row_number() over(partition by section order by effective_at desc,source,id) as section_rank
		from eligible where source_rank<=4
	) select id::text,section,source,title,url,image_url,summary,content_html,published_at,first_seen_at
		from ranked where section_rank<=8 order by case when section='ai' then 0 when section='technology' then 1 else 2 end,
		effective_at desc,source,id limit 48`, dailyArticleSourceIDs, start, end, snapshotAt)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]map[string]any, 0, 48)
	for rows.Next() {
		var id, sec, src, title, rawURL string
		var img, summary, htmlBody *string
		var pubAt *time.Time
		var fsAt time.Time
		if err := rows.Scan(&id, &sec, &src, &title, &rawURL, &img, &summary, &htmlBody, &pubAt, &fsAt); err != nil {
			return nil, err
		}
		var pubStr *string
		if pubAt != nil {
			ps := pubAt.UTC().Format(time.RFC3339Nano)
			pubStr = &ps
		}
		out = append(out, map[string]any{
			"id":            id,
			"section":       sec,
			"source":        src,
			"title":         title,
			"url":           rawURL,
			"image_url":     img,
			"summary":       summary,
			"content_html":  htmlBody,
			"published_at":  pubStr,
			"first_seen_at": fsAt.UTC().Format(time.RFC3339Nano),
		})
	}
	return out, rows.Err()
}

func (s *Service) history(ctx context.Context, date string) (any, error) {
	rows, err := s.pool.Query(ctx, `select report_date, content->'stories' from daily_reports
		where report_date<$1::date and report_date>=$1::date-7 order by report_date desc limit 7`, date)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]map[string]any, 0)
	for rows.Next() {
		var rd time.Time
		var raw json.RawMessage
		if err := rows.Scan(&rd, &raw); err != nil {
			return nil, err
		}
		var stories []struct {
			Title   string `json:"title"`
			Summary string `json:"summary"`
		}
		if err := json.Unmarshal(raw, &stories); err != nil {
			continue
		}
		ds := rd.Format("2006-01-02")
		for _, st := range stories {
			out = append(out, map[string]any{
				"reportDate": ds,
				"title":      st.Title,
				"summary":    st.Summary,
			})
		}
	}
	return out, rows.Err()
}

func (s *Service) publish(ctx context.Context, h jobHandle, rawDraft any, metrics map[string]any) (any, error) {
	var snapBytes []byte
	err := s.pool.QueryRow(ctx, `select input_snapshot from daily_report_jobs where report_date=$1::date and run_token=$2 and status='running' and lease_until>now()`,
		h.ReportDate, h.RunToken).Scan(&snapBytes)
	if errors.Is(err, pgx.ErrNoRows) || len(snapBytes) == 0 {
		return nil, errLeaseLost
	}
	if err != nil {
		return nil, err
	}
	var snap frozenInput
	if err := json.Unmarshal(snapBytes, &snap); err != nil {
		return nil, err
	}
	sourcesOnly := make([]dailySource, len(snap.Materials))
	for i, m := range snap.Materials {
		sourcesOnly[i] = m.dailySource
	}
	draft, storyCount, err := ValidateDailyDraft(rawDraft, sourcesOnly)
	if err != nil || storyCount == 0 {
		return nil, errInvalidInput
	}
	stories := draft["stories"].([]any)
	firstStory := stories[0].(map[string]any)
	title, _ := firstStory["title"].(string)
	selectedIDs := map[string]bool{}
	for _, sv := range stories {
		for _, rv := range sv.(map[string]any)["sourceIds"].([]any) {
			selectedIDs[rv.(string)] = true
		}
	}
	var selectedSources []dailySource
	distinctSrc := map[string]bool{}
	for _, src := range sourcesOnly {
		if selectedIDs[src.ID] {
			selectedSources = append(selectedSources, src)
			distinctSrc[src.Source] = true
		}
	}
	start, end, _ := shared.ReportWindow(h.ReportDate)
	draftJSON, _ := httpx.MarshalNoEscape(draft)
	sourcesJSON, _ := httpx.MarshalNoEscape(selectedSources)
	metricsJSON, _ := httpx.MarshalNoEscape(metrics)

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	var lockedID string
	if err := tx.QueryRow(ctx, `select id::text from daily_report_jobs where report_date=$1::date and run_token=$2 and status='running' and lease_until>now() for update`,
		h.ReportDate, h.RunToken).Scan(&lockedID); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, errLeaseLost
		}
		return nil, err
	}
	if _, err := tx.Exec(ctx, `insert into daily_reports (report_date,job_id,title,content,sources,window_start,window_end,
		input_hash,candidate_count,story_count,source_count,prompt_version)
		values ($1::date,$2::uuid,$3,$4::text::jsonb,$5::text::jsonb,$6,$7,$8,$9,$10,$11,$12)`,
		h.ReportDate, h.ID, title, string(draftJSON), string(sourcesJSON), start, end,
		snap.Hash, len(snap.Materials), storyCount, len(distinctSrc), snap.PromptVersion); err != nil {
		return nil, err
	}
	if _, err := tx.Exec(ctx, `update daily_report_jobs set status='published',run_token=null,lease_until=null,finished_at=now(),
		updated_at=now(),metrics=$1::text::jsonb,last_error_code=null,
		notification_status='pending',notification_next_at=now() where report_date=$2::date`,
		string(metricsJSON), h.ReportDate); err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return nil, nil
}
