package cron

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"math"
	"net/http"
	"net/url"
	"regexp"
	"sort"
	"strings"
	"sync/atomic"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"
	"github.com/ljh12138164/rss-site/apps/api-go/internal/content"
	"github.com/ljh12138164/rss-site/apps/api-go/internal/httpx"
	"github.com/ljh12138164/rss-site/apps/api-go/internal/signals"
)

const (
	hotRuleVersion  = "sources-48h-v1"
	hotBatchSize    = 6
	hotInputBudget  = 80 * 1024
	hotOutputBudget = 256 * 1024
)

var (
	hotGroupKeyRe = regexp.MustCompile(`^n(?:[1-9]|1\d|2[0-4])$`)
	hotLatinTokRe = regexp.MustCompile(`[a-z][a-z0-9.+-]{2,}`)
	hotSections   = map[string]bool{
		"ai": true, "technology": true, "news": true, "social": true, "finance": true, "games": true,
	}
	errHotCoverageLimit = errors.New("hot_coverage_limit")
	errHotLeaseLost     = errors.New("hot_lease_lost")
)

type hotArticle struct {
	ID       string  `json:"id"`
	Source   string  `json:"source"`
	Section  string  `json:"section"`
	Title    string  `json:"title"`
	URL      string  `json:"url"`
	ImageURL *string `json:"imageUrl"`
	Text     string  `json:"text"`
	At       string  `json:"at"`
	Hash     string  `json:"hash"`
}

type hotAnalysis struct {
	ID      string  `json:"id"`
	EventID *string `json:"eventId"`
	Title   string  `json:"title"`
	Summary string  `json:"summary"`
	Hash    string  `json:"-"`
}

type hotEventCandidate struct {
	ID     string   `json:"id"`
	Titles []string `json:"titles"`
}

type hotBatch struct {
	Articles []hotArticle        `json:"articles"`
	Events   []hotEventCandidate `json:"events"`
}

type hotReference struct {
	ID      string `json:"id"`
	Source  string `json:"source"`
	Section string `json:"section"`
	Title   string `json:"title"`
	URL     string `json:"url"`
}

type hotEntry struct {
	EventID      string         `json:"eventId"`
	Title        string         `json:"title"`
	Summary      string         `json:"summary"`
	Heat         float64        `json:"heat"`
	Participants int            `json:"participants"`
	ImageURL     *string        `json:"imageUrl"`
	References   []hotReference `json:"references"`
}

type hotSnapshot struct {
	ComputedAt     string     `json:"computedAt"`
	Entries        []hotEntry `json:"entries"`
	ArticleCount   int        `json:"articleCount"`
	LaggingSources int        `json:"laggingSources"`
}

type hotRawRow struct {
	id       string
	source   string
	section  string
	title    string
	url      string
	imageURL *string
	body     string
	at       time.Time
	changed  time.Time
}

func hotSourceIDs() []string {
	var ids []string
	for _, s := range signals.ArticleSources() {
		if hotSections[s.Section] {
			ids = append(ids, s.ID)
		}
	}
	return ids
}

func safeDailyURL(raw string) bool {
	if raw == "" {
		return false
	}
	u, err := url.Parse(raw)
	if err != nil || u.Host == "" || u.User != nil {
		return false
	}
	return u.Scheme == "http" || u.Scheme == "https"
}

func hotParticipant(source string) string {
	if source == "chatgpt" || source == "openai" {
		return "openai"
	}
	if source == "google-ai" || source == "antigravity" {
		return "google"
	}
	return source
}

func hotEventID(id, hash string) string {
	sum := sha256.Sum256([]byte(id + ":" + hash))
	h := hex.EncodeToString(sum[:])
	return fmt.Sprintf("%s-%s-4%s-a%s-%s", h[0:8], h[8:12], h[13:16], h[17:20], h[20:32])
}

func hasHanScript(s string) bool {
	for _, r := range s {
		if unicode.Is(unicode.Han, r) {
			return true
		}
	}
	return false
}

func truncateRunes(s string, max int) string {
	if utf8.RuneCountInString(s) <= max {
		return s
	}
	return string([]rune(s)[:max])
}

func prepareHotArticle(row hotRawRow) *hotArticle {
	if !safeDailyURL(row.url) {
		return nil
	}
	text := content.PlainText(content.SanitizeArticleHTML(row.body, row.url))
	if utf8.RuneCountInString(text) < 80 || text == strings.TrimSpace(row.title) {
		return nil
	}
	atStr := row.at.UTC().Format(time.RFC3339Nano)
	changedStr := row.changed.UTC().Format(time.RFC3339Nano)
	hashInput, _ := httpx.MarshalNoEscape([]string{
		hotRuleVersion, row.id, row.source, row.title, row.url, atStr, changedStr, row.body,
	})
	sum := sha256.Sum256(hashInput)
	var img *string
	if row.imageURL != nil && safeDailyURL(*row.imageURL) {
		img = row.imageURL
	}
	return &hotArticle{
		ID:       row.id,
		Source:   row.source,
		Section:  row.section,
		Title:    truncateRunes(row.title, 500),
		URL:      row.url,
		ImageURL: img,
		Text:     truncateRunes(text, 1800),
		At:       atStr,
		Hash:     hex.EncodeToString(sum[:]),
	}
}

func hotTokens(title string) map[string]bool {
	lower := strings.ToLower(title)
	out := map[string]bool{}
	for _, tok := range hotLatinTokRe.FindAllString(lower, -1) {
		out[tok] = true
	}
	var hanRun []rune
	flush := func() {
		for i := 0; i < len(hanRun)-1; i++ {
			out[string(hanRun[i:i+2])] = true
		}
		hanRun = hanRun[:0]
	}
	for _, r := range lower {
		if unicode.Is(unicode.Han, r) {
			hanRun = append(hanRun, r)
		} else if len(hanRun) > 0 {
			flush()
		}
	}
	if len(hanRun) > 0 {
		flush()
	}
	return out
}

func recallHotEvents(incoming, articles []hotArticle, analyses []hotAnalysis) []hotEventCandidate {
	byID := make(map[string]hotArticle, len(articles))
	for _, a := range articles {
		byID[a.ID] = a
	}
	queries := make([]map[string]bool, len(incoming))
	for i, a := range incoming {
		queries[i] = hotTokens(a.Title)
	}
	type evAcc struct {
		score  float64
		titles []string
	}
	events := map[string]*evAcc{}
	for _, row := range analyses {
		if row.EventID == nil {
			continue
		}
		art, ok := byID[row.ID]
		if !ok {
			continue
		}
		words := hotTokens(art.Title + " " + row.Title)
		best := 0.0
		for _, q := range queries {
			denom := len(q)
			if denom < 1 {
				denom = 1
			}
			hits := 0
			for tok := range q {
				if words[tok] {
					hits++
				}
			}
			if s := float64(hits) / float64(denom); s > best {
				best = s
			}
		}
		if best < 0.15 {
			continue
		}
		acc := events[*row.EventID]
		if acc == nil {
			acc = &evAcc{score: best}
			events[*row.EventID] = acc
		} else if best > acc.score {
			acc.score = best
		}
		if len(acc.titles) < 3 {
			acc.titles = append(acc.titles, art.Title)
		}
	}
	keys := make([]string, 0, len(events))
	for k := range events {
		keys = append(keys, k)
	}
	sort.Slice(keys, func(i, j int) bool {
		if events[keys[i]].score != events[keys[j]].score {
			return events[keys[i]].score > events[keys[j]].score
		}
		return keys[i] < keys[j]
	})
	if len(keys) > 40 {
		keys = keys[:40]
	}
	out := make([]hotEventCandidate, len(keys))
	for i, id := range keys {
		acc := events[id]
		limit := len(acc.titles)
		if limit > 2 {
			limit = 2
		}
		titles := make([]string, limit)
		for j := 0; j < limit; j++ {
			titles[j] = truncateRunes(acc.titles[j], 200)
		}
		out[i] = hotEventCandidate{ID: id, Titles: titles}
	}
	return out
}

func makeHotBatch(pending, articles []hotArticle, analyses []hotAnalysis) (hotBatch, error) {
	n := len(pending)
	if n > hotBatchSize {
		n = hotBatchSize
	}
	for n > 0 {
		sub := pending[:n]
		in := hotBatch{Articles: sub, Events: recallHotEvents(sub, articles, analyses)}
		b, err := httpx.MarshalNoEscape(in)
		if err != nil {
			return hotBatch{}, err
		}
		if len(b) <= hotInputBudget {
			return in, nil
		}
		n--
	}
	return hotBatch{}, errors.New("hot_batch_budget")
}

func parseStrictJSONString(raw json.RawMessage) (string, bool) {
	var s string
	if len(raw) == 0 || raw[0] != '"' || json.Unmarshal(raw, &s) != nil {
		return "", false
	}
	return s, true
}

func parseHotBatch(input hotBatch, body []byte) ([]hotAnalysis, error) {
	var top map[string]json.RawMessage
	if err := json.Unmarshal(body, &top); err != nil || len(top) != 1 {
		return nil, errors.New("invalid_hot_analysis:shape")
	}
	itemsRaw, ok := top["items"]
	if !ok {
		return nil, errors.New("invalid_hot_analysis:shape")
	}
	var rawItems []json.RawMessage
	if err := json.Unmarshal(itemsRaw, &rawItems); err != nil || len(rawItems) != len(input.Articles) {
		return nil, errors.New("invalid_hot_analysis:count")
	}
	byID := make(map[string]hotArticle, len(input.Articles))
	for _, a := range input.Articles {
		byID[a.ID] = a
	}
	known := make(map[string]bool, len(input.Events))
	for _, e := range input.Events {
		known[e.ID] = true
	}
	seen := map[string]bool{}
	newGroups := map[string][]string{}
	type parsedRow struct {
		id       string
		eligible bool
		eventID  *string
		groupKey *string
		title    string
		summary  string
	}
	rows := make([]parsedRow, len(rawItems))
	for i, ri := range rawItems {
		var m map[string]json.RawMessage
		if json.Unmarshal(ri, &m) != nil || len(m) != 6 {
			return nil, errors.New("invalid_hot_analysis:shape")
		}
		for _, k := range []string{"eligible", "eventId", "groupKey", "id", "summary", "title"} {
			if _, exists := m[k]; !exists {
				return nil, errors.New("invalid_hot_analysis:shape")
			}
		}
		id, ok1 := parseStrictJSONString(m["id"])
		var eligible bool
		ok2 := json.Unmarshal(m["eligible"], &eligible) == nil && (string(m["eligible"]) == "true" || string(m["eligible"]) == "false")
		if !ok1 || !ok2 || seen[id] {
			return nil, errors.New("invalid_hot_analysis:membership")
		}
		if _, exists := byID[id]; !exists {
			return nil, errors.New("invalid_hot_analysis:membership")
		}
		seen[id] = true
		title, ok3 := parseStrictJSONString(m["title"])
		summary, ok4 := parseStrictJSONString(m["summary"])
		if !ok3 || !ok4 || strings.TrimSpace(title) != title || strings.TrimSpace(summary) != summary ||
			utf8.RuneCountInString(title) > 100 || utf8.RuneCountInString(summary) > 180 {
			return nil, errors.New("invalid_hot_analysis:text")
		}
		var evID, gKey *string
		if string(m["eventId"]) != "null" {
			s, ok := parseStrictJSONString(m["eventId"])
			if !ok {
				return nil, errors.New("invalid_hot_analysis:event_reference")
			}
			evID = &s
		}
		if string(m["groupKey"]) != "null" {
			s, ok := parseStrictJSONString(m["groupKey"])
			if !ok {
				return nil, errors.New("invalid_hot_analysis:new_group")
			}
			gKey = &s
		}
		if !eligible {
			if evID != nil || gKey != nil || title != "" || summary != "" {
				return nil, errors.New("invalid_hot_analysis:rejected_item")
			}
		} else {
			if title == "" || summary == "" || !hasHanScript(title) || !hasHanScript(summary) {
				return nil, errors.New("invalid_hot_analysis:language")
			}
			if evID != nil {
				if !known[*evID] || gKey != nil {
					return nil, errors.New("invalid_hot_analysis:event_reference")
				}
			} else {
				if gKey == nil || !hotGroupKeyRe.MatchString(*gKey) {
					return nil, errors.New("invalid_hot_analysis:new_group")
				}
				newGroups[*gKey] = append(newGroups[*gKey], id)
			}
		}
		rows[i] = parsedRow{id: id, eligible: eligible, eventID: evID, groupKey: gKey, title: title, summary: summary}
	}
	out := make([]hotAnalysis, len(rows))
	for i, r := range rows {
		var finalEv *string
		if r.eligible {
			if r.eventID != nil {
				finalEv = r.eventID
			} else {
				members := append([]string(nil), newGroups[*r.groupKey]...)
				sort.Strings(members)
				anchor := byID[members[0]]
				eid := hotEventID(anchor.ID, anchor.Hash)
				finalEv = &eid
			}
		}
		out[i] = hotAnalysis{ID: r.id, EventID: finalEv, Title: r.title, Summary: r.summary}
	}
	return out, nil
}

func rankHotEvents(articles []hotArticle, analyses []hotAnalysis, cutoff time.Time) hotSnapshot {
	byID := make(map[string]hotArticle, len(articles))
	for _, a := range articles {
		byID[a.ID] = a
	}
	type pair struct {
		article  hotArticle
		analysis hotAnalysis
		at       time.Time
	}
	groups := map[string][]pair{}
	for _, an := range analyses {
		if an.EventID == nil {
			continue
		}
		art, ok := byID[an.ID]
		if !ok {
			continue
		}
		at, err := time.Parse(time.RFC3339Nano, art.At)
		if err != nil {
			continue
		}
		age := cutoff.Sub(at)
		if age < 0 || age >= 48*time.Hour {
			continue
		}
		groups[*an.EventID] = append(groups[*an.EventID], pair{article: art, analysis: an, at: at})
	}
	type rankedItem struct {
		entry   hotEntry
		rawHeat float64
		latest  time.Time
	}
	ranked := make([]rankedItem, 0, len(groups))
	for eventID, members := range groups {
		participants := map[string]time.Time{}
		for _, m := range members {
			p := hotParticipant(m.article.Source)
			if prev, exists := participants[p]; !exists || m.at.After(prev) {
				participants[p] = m.at
			}
		}
		rawHeat := 0.0
		for _, t := range participants {
			hours := cutoff.Sub(t).Hours()
			rawHeat += math.Pow(2, -hours/24.0)
		}
		sort.Slice(members, func(i, j int) bool {
			if !members[i].at.Equal(members[j].at) {
				return members[i].at.After(members[j].at)
			}
			return members[i].article.ID < members[j].article.ID
		})
		rep := members[0]
		seenSrc := map[string]bool{}
		refs := make([]hotReference, 0, 3)
		for _, m := range members {
			if seenSrc[m.article.Source] {
				continue
			}
			seenSrc[m.article.Source] = true
			refs = append(refs, hotReference{
				ID: m.article.ID, Source: m.article.Source, Section: m.article.Section,
				Title: m.article.Title, URL: m.article.URL,
			})
			if len(refs) == 3 {
				break
			}
		}
		ranked = append(ranked, rankedItem{
			entry: hotEntry{
				EventID:      eventID,
				Title:        rep.analysis.Title,
				Summary:      rep.analysis.Summary,
				Heat:         math.Round(rawHeat*100) / 10,
				Participants: len(participants),
				ImageURL:     rep.article.ImageURL,
				References:   refs,
			},
			rawHeat: rawHeat,
			latest:  rep.at,
		})
	}
	sort.Slice(ranked, func(i, j int) bool {
		if ranked[i].rawHeat != ranked[j].rawHeat {
			return ranked[i].rawHeat > ranked[j].rawHeat
		}
		if !ranked[i].latest.Equal(ranked[j].latest) {
			return ranked[i].latest.After(ranked[j].latest)
		}
		return ranked[i].entry.EventID < ranked[j].entry.EventID
	})
	limit := len(ranked)
	if limit > 5 {
		limit = 5
	}
	entries := make([]hotEntry, limit)
	for i := 0; i < limit; i++ {
		entries[i] = ranked[i].entry
	}
	return hotSnapshot{
		ComputedAt:   cutoff.UTC().Format(time.RFC3339Nano),
		ArticleCount: len(articles),
		Entries:      entries,
	}
}

func (s *Service) requestHotAnalysis(ctx context.Context, input hotBatch) ([]hotAnalysis, error) {
	base, err := url.Parse(s.cfg.AgentServiceURL)
	if err != nil || (base.Scheme != "http" && base.Scheme != "https") || base.User != nil ||
		base.RawQuery != "" || base.Fragment != "" || s.cfg.AgentServiceToken == "" {
		return nil, errors.New("hot_configuration")
	}
	base.Path = "/v1/agents/hot-ranking/analyze"
	payload, err := httpx.MarshalNoEscape(input)
	if err != nil {
		return nil, err
	}
	cli := &http.Client{
		Timeout: 145 * time.Second,
		CheckRedirect: func(_ *http.Request, _ []*http.Request) error {
			return http.ErrUseLastResponse
		},
	}
	for attempt := 0; attempt < 2; attempt++ {
		reqCtx, cancel := context.WithTimeout(ctx, 145*time.Second)
		req, err := http.NewRequestWithContext(reqCtx, http.MethodPost, base.String(), bytes.NewReader(payload))
		if err != nil {
			cancel()
			return nil, err
		}
		req.Header.Set("Authorization", "Bearer "+s.cfg.AgentServiceToken)
		req.Header.Set("Content-Type", "application/json")
		resp, err := cli.Do(req)
		if err != nil {
			cancel()
			return nil, err
		}
		raw, readErr := io.ReadAll(io.LimitReader(resp.Body, hotOutputBudget+1))
		resp.Body.Close()
		cancel()
		if resp.StatusCode < 200 || resp.StatusCode >= 300 {
			if resp.StatusCode == http.StatusServiceUnavailable && attempt == 0 {
				continue
			}
			return nil, fmt.Errorf("hot_analysis_failed:%d", resp.StatusCode)
		}
		if readErr != nil {
			return nil, readErr
		}
		if len(raw) > hotOutputBudget {
			return nil, errors.New("hot_analysis_budget")
		}
		return parseHotBatch(input, raw)
	}
	return nil, errors.New("hot_analysis_failed")
}

func (s *Service) refreshHotRanking(parent context.Context) error {
	token := httpx.NewUUID()
	var cutoff time.Time
	err := s.pool.QueryRow(parent, `
		update public.hot_ranking_state
		set lease_token=$1, lease_until=now()+interval '5 minutes', attempted_at=now()
		where singleton and (lease_until is null or lease_until<now())
		  and (attempted_at is null or attempted_at<=now()-interval '30 minutes')
		returning attempted_at`, token).Scan(&cutoff)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}

	ctx, cancel := context.WithTimeout(parent, 45*time.Minute)
	defer cancel()
	hbDone := make(chan struct{})
	go func() {
		defer close(hbDone)
		ticker := time.NewTicker(30 * time.Second)
		defer ticker.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
				var ok bool
				if err := s.pool.QueryRow(ctx, `
					update public.hot_ranking_state set lease_until=now()+interval '5 minutes'
					where singleton and lease_token=$1 and lease_until>now() returning singleton`, token).Scan(&ok); err != nil {
					cancel()
					return
				}
			}
		}
	}()

	runErr := func() error {
		srcIDs := hotSourceIDs()
		rows, err := s.pool.Query(ctx, `
			select id::text, source, section, title, url, image_url,
				left(coalesce(nullif(content_html,''), summary, ''), 12000),
				coalesce(published_at, first_seen_at), content_updated_at
			from public.signal_articles
			where source=any($1) and is_indexable=true
			  and coalesce(published_at, first_seen_at) > $2::timestamptz - interval '48 hours'
			  and coalesce(published_at, first_seen_at) <= $2::timestamptz
			  and first_seen_at <= $2::timestamptz
			  and octet_length(coalesce(nullif(content_html,''), summary, '')) <= 524288
			order by coalesce(published_at, first_seen_at), id limit 4001`, srcIDs, cutoff)
		if err != nil {
			return err
		}
		var rawRows []hotRawRow
		for rows.Next() {
			var r hotRawRow
			if err := rows.Scan(&r.id, &r.source, &r.section, &r.title, &r.url, &r.imageURL, &r.body, &r.at, &r.changed); err != nil {
				rows.Close()
				return err
			}
			rawRows = append(rawRows, r)
		}
		rows.Close()
		if len(rawRows) > 4000 {
			return errHotCoverageLimit
		}
		articles := make([]hotArticle, 0, len(rawRows))
		ids := make([]string, 0, len(rawRows))
		hashes := make(map[string]string, len(rawRows))
		for _, rr := range rawRows {
			if a := prepareHotArticle(rr); a != nil {
				articles = append(articles, *a)
				ids = append(ids, a.ID)
				hashes[a.ID] = a.Hash
			}
		}
		cache := map[string]hotAnalysis{}
		if len(ids) > 0 {
			cRows, err := s.pool.Query(ctx, `
				select article_id::text, input_hash, event_id::text, title, summary
				from public.hot_ranking_analysis where article_id=any($1::uuid[])`, ids)
			if err != nil {
				return err
			}
			for cRows.Next() {
				var a hotAnalysis
				if err := cRows.Scan(&a.ID, &a.Hash, &a.EventID, &a.Title, &a.Summary); err != nil {
					cRows.Close()
					return err
				}
				if hashes[a.ID] == a.Hash {
					cache[a.ID] = a
				}
			}
			cRows.Close()
		}
		pending := make([]hotArticle, 0)
		for _, a := range articles {
			if _, ok := cache[a.ID]; !ok {
				pending = append(pending, a)
			}
		}
		for offset := 0; offset < len(pending); {
			if err := ctx.Err(); err != nil {
				return err
			}
			known := make([]hotAnalysis, 0, len(cache))
			for _, v := range cache {
				known = append(known, v)
			}
			input, err := makeHotBatch(pending[offset:], articles, known)
			if err != nil {
				return err
			}
			result, err := s.requestHotAnalysis(ctx, input)
			if err != nil {
				return err
			}
			if err := ctx.Err(); err != nil {
				return err
			}
			tx, err := s.pool.Begin(ctx)
			if err != nil {
				return err
			}
			var owned bool
			if err := tx.QueryRow(ctx, `select singleton from public.hot_ranking_state where singleton and lease_token=$1 and lease_until>now() for update`, token).Scan(&owned); err != nil {
				_ = tx.Rollback(ctx)
				return errHotLeaseLost
			}
			for _, row := range result {
				h, ok := hashes[row.ID]
				if !ok {
					_ = tx.Rollback(ctx)
					return errors.New("hot_unknown_article")
				}
				if _, err := tx.Exec(ctx, `
					insert into public.hot_ranking_analysis(article_id,input_hash,event_id,title,summary)
					values($1::uuid,$2,$3::uuid,$4,$5)
					on conflict(article_id) do update set input_hash=excluded.input_hash,event_id=excluded.event_id,title=excluded.title,summary=excluded.summary,updated_at=now()`,
					row.ID, h, row.EventID, row.Title, row.Summary); err != nil {
					_ = tx.Rollback(ctx)
					return err
				}
			}
			if err := tx.Commit(ctx); err != nil {
				return err
			}
			for _, row := range result {
				row.Hash = hashes[row.ID]
				cache[row.ID] = row
			}
			offset += len(input.Articles)
		}
		if err := ctx.Err(); err != nil {
			return err
		}
		hRows, err := s.pool.Query(ctx, `select source, last_success_at from public.source_status where source=any($1)`, srcIDs)
		if err != nil {
			return err
		}
		freshThreshold := cutoff.Add(-18 * time.Hour)
		hasFresh := false
		freshSet := map[string]bool{}
		for hRows.Next() {
			var src string
			var last time.Time
			if err := hRows.Scan(&src, &last); err != nil {
				hRows.Close()
				return err
			}
			if last.After(freshThreshold) {
				hasFresh = true
			}
			if !last.Before(freshThreshold) {
				freshSet[src] = true
			}
		}
		hRows.Close()
		if !hasFresh {
			return errors.New("hot_coverage_unavailable")
		}
		lagging := 0
		for _, src := range srcIDs {
			if !freshSet[src] {
				lagging++
			}
		}
		allAnalyses := make([]hotAnalysis, 0, len(cache))
		for _, v := range cache {
			allAnalyses = append(allAnalyses, v)
		}
		snap := rankHotEvents(articles, allAnalyses, cutoff)
		snap.LaggingSources = lagging
		snapBytes, err := httpx.MarshalNoEscape(snap)
		if err != nil {
			return err
		}
		var published bool
		if err := s.pool.QueryRow(ctx, `
			update public.hot_ranking_state
			set computed_at=$1, snapshot=$2::text::jsonb, last_error=null, lease_token=null, lease_until=null
			where singleton and lease_token=$3 and lease_until>now() returning singleton`,
			cutoff, string(snapBytes), token).Scan(&published); err != nil {
			return errHotLeaseLost
		}
		_, _ = s.pool.Exec(ctx, `delete from public.hot_ranking_analysis where updated_at < now() - interval '7 days'`)
		pid := httpx.NewUUID()
		go func() {
			bgCtx, bgCancel := context.WithTimeout(context.Background(), 30*time.Second)
			defer bgCancel()
			s.cache.PublishContent(bgCtx, []string{"/"}, pid)
		}()
		slog.Info("hot ranking published", "articles", len(articles), "analyzed", len(pending), "events", len(snap.Entries), "at", snap.ComputedAt)
		return nil
	}()

	cancel()
	<-hbDone
	if runErr != nil {
		code := "refresh_failed"
		if errors.Is(runErr, errHotCoverageLimit) {
			code = "coverage_limit"
		}
		_, _ = s.pool.Exec(context.Background(), `update public.hot_ranking_state set last_error=$1, lease_token=null, lease_until=null where singleton and lease_token=$2`, code, token)
		return fmt.Errorf("%s: %w", code, runErr)
	}
	return nil
}

func (s *Service) StartHotRankingMaintenance(ctx context.Context) {
	if s.cfg.AgentServiceURL == "" || s.cfg.AgentServiceToken == "" {
		return
	}
	var running atomic.Bool
	run := func() {
		if !running.CompareAndSwap(false, true) {
			return
		}
		defer running.Store(false)
		if err := s.refreshHotRanking(ctx); err != nil && !errors.Is(err, context.Canceled) {
			slog.Warn("hot ranking refresh failed", "err", err)
		}
	}
	go func() {
		run()
		ticker := time.NewTicker(60 * time.Second)
		defer ticker.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
				run()
			}
		}
	}()
}
