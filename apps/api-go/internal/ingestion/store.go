package ingestion

import (
	"context"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

type SkillDetail struct {
	SkillID       string
	Name          string
	Source        string
	SourceType    string
	UpstreamURL   string
	InstallURL    *string
	Description   *string
	SkillMarkdown *string
	ContentHtml   *string
	TotalInstalls *int64
	ContentHash   *string
	DetailState   string
}

type FeedItem struct {
	SourceKey   string
	Title       string
	URL         string
	ImageURL    *string
	Summary     *string
	ContentHTML *string
	Author      *string
	PublishedAt *time.Time
	Position    int
	SkillDetail *SkillDetail
}

type StoreChange struct {
	Changed bool
	Events  []string
	Skills  []string
}

func strPtrEq(a, b *string) bool {
	if a == nil || b == nil {
		return a == nil && b == nil
	}
	return *a == *b
}

func timePtrEq(a, b *time.Time) bool {
	if a == nil || b == nil {
		return a == nil && b == nil
	}
	return a.UnixMilli() == b.UnixMilli()
}

func int64PtrEq(a, b *int64) bool {
	if a == nil || b == nil {
		return a == nil && b == nil
	}
	return *a == *b
}

func changedSourceKeys(prev, next []FeedItem) []string {
	old := make(map[string]FeedItem, len(prev))
	for _, it := range prev {
		old[it.SourceKey] = it
	}
	seen := map[string]struct{}{}
	out := make([]string, 0)
	add := func(k string) {
		if _, dup := seen[k]; !dup {
			seen[k] = struct{}{}
			out = append(out, k)
		}
	}
	for _, it := range next {
		prior, ok := old[it.SourceKey]
		if !ok ||
			it.Title != prior.Title ||
			it.URL != prior.URL ||
			!strPtrEq(it.Summary, prior.Summary) ||
			!strPtrEq(it.Author, prior.Author) ||
			it.Position != prior.Position ||
			!strPtrEq(it.ImageURL, prior.ImageURL) ||
			!timePtrEq(it.PublishedAt, prior.PublishedAt) ||
			(it.ContentHTML != nil && !strPtrEq(it.ContentHTML, prior.ContentHTML)) {
			add(it.SourceKey)
		}
		delete(old, it.SourceKey)
	}
	for k := range old {
		add(k)
	}
	return out
}

func ReplaceRanking(ctx context.Context, pool *pgxpool.Pool, source, section, batchID string, startedAt, finishedAt time.Time, items []FeedItem) (StoreChange, error) {
	tx, err := pool.Begin(ctx)
	if err != nil {
		return StoreChange{}, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	rows, err := tx.Query(ctx, `
		select h.source_key, h.title, h.url, h.summary, h.author, h.published_at, h.position, h.image_url, a.content_html
		from public.hot_items h
		left join public.signal_articles a on h.article_id = a.id
		where h.source = $1`, source)
	if err != nil {
		return StoreChange{}, err
	}
	var previous []FeedItem
	for rows.Next() {
		var it FeedItem
		if err := rows.Scan(&it.SourceKey, &it.Title, &it.URL, &it.Summary, &it.Author, &it.PublishedAt, &it.Position, &it.ImageURL, &it.ContentHTML); err != nil {
			rows.Close()
			return StoreChange{}, err
		}
		previous = append(previous, it)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return StoreChange{}, err
	}

	changedKeys := changedSourceKeys(previous, items)

	details := make([]*SkillDetail, 0)
	detailIDs := make([]string, 0)
	for _, it := range items {
		if it.SkillDetail != nil {
			details = append(details, it.SkillDetail)
			detailIDs = append(detailIDs, it.SkillDetail.SkillID)
		}
	}
	var changedDetails []string
	if len(details) > 0 {
		prevMap := map[string]SkillDetail{}
		dRows, err := tx.Query(ctx, `
			select skill_id, name, source, source_type, upstream_url, install_url, description,
			       skill_markdown, total_installs, detail_state
			from public.skill_details where skill_id = any($1)`, detailIDs)
		if err != nil {
			return StoreChange{}, err
		}
		for dRows.Next() {
			var sd SkillDetail
			if err := dRows.Scan(&sd.SkillID, &sd.Name, &sd.Source, &sd.SourceType, &sd.UpstreamURL,
				&sd.InstallURL, &sd.Description, &sd.SkillMarkdown, &sd.TotalInstalls, &sd.DetailState); err != nil {
				dRows.Close()
				return StoreChange{}, err
			}
			prevMap[sd.SkillID] = sd
		}
		dRows.Close()
		if err := dRows.Err(); err != nil {
			return StoreChange{}, err
		}
		for _, sd := range details {
			hasBody := sd.SkillMarkdown != nil && *sd.SkillMarkdown != "" && sd.ContentHtml != nil && *sd.ContentHtml != ""
			old, exists := prevMap[sd.SkillID]
			effMD := sd.SkillMarkdown
			if !hasBody && exists {
				effMD = old.SkillMarkdown
			}
			effInstalls := sd.TotalInstalls
			if effInstalls == nil && exists {
				effInstalls = old.TotalInstalls
			}
			effDesc := sd.Description
			if effDesc == nil && exists {
				effDesc = old.Description
			}
			if !exists ||
				!strPtrEq(old.SkillMarkdown, effMD) ||
				!int64PtrEq(old.TotalInstalls, effInstalls) ||
				!strPtrEq(old.Description, effDesc) ||
				old.DetailState != sd.DetailState ||
				old.Name != sd.Name ||
				!strPtrEq(old.InstallURL, sd.InstallURL) ||
				old.UpstreamURL != sd.UpstreamURL {
				changedDetails = append(changedDetails, sd.SkillID)
			}
			var mdArg, htmlArg, hashArg *string
			var syncedAt, installsAt *time.Time
			if hasBody {
				mdArg = sd.SkillMarkdown
				htmlArg = sd.ContentHtml
				hashArg = sd.ContentHash
				syncedAt = &finishedAt
			}
			if sd.TotalInstalls != nil {
				installsAt = &finishedAt
			}
			_, err := tx.Exec(ctx, `
				insert into public.skill_details (
					skill_id, name, source, source_type, upstream_url, install_url, description,
					skill_markdown, content_html, content_hash, detail_state,
					first_seen_at, last_seen_at, content_synced_at, total_installs, total_installs_synced_at
				) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$12,$13,$14,$15)
				on conflict (skill_id) do update set
					name = excluded.name,
					source = excluded.source,
					source_type = excluded.source_type,
					upstream_url = excluded.upstream_url,
					install_url = excluded.install_url,
					detail_state = excluded.detail_state,
					last_seen_at = excluded.last_seen_at,
					description = coalesce(excluded.description, skill_details.description),
					skill_markdown = coalesce(excluded.skill_markdown, skill_details.skill_markdown),
					content_html = coalesce(excluded.content_html, skill_details.content_html),
					content_hash = case when excluded.skill_markdown is not null then excluded.content_hash else skill_details.content_hash end,
					content_synced_at = coalesce(excluded.content_synced_at, skill_details.content_synced_at),
					total_installs = coalesce(excluded.total_installs, skill_details.total_installs),
					total_installs_synced_at = coalesce(excluded.total_installs_synced_at, skill_details.total_installs_synced_at)`,
				sd.SkillID, sd.Name, sd.Source, sd.SourceType, sd.UpstreamURL, sd.InstallURL, sd.Description,
				mdArg, htmlArg, hashArg, sd.DetailState, finishedAt, syncedAt, sd.TotalInstalls, installsAt)
			if err != nil {
				return StoreChange{}, err
			}
		}
	}

	if _, err := tx.Exec(ctx, `
		insert into public.ingestion_runs (id, source, status, item_count, started_at, finished_at)
		values ($1::uuid, $2, 'succeeded', $3, $4, $5)`,
		batchID, source, len(items), startedAt, finishedAt); err != nil {
		return StoreChange{}, err
	}

	articleIDs := make(map[string]string, len(items))
	for _, it := range items {
		var articleID string
		err := tx.QueryRow(ctx, `
			insert into public.signal_articles (
				section, source, source_key, title, url, image_url, summary, content_html,
				author, published_at, first_seen_at, last_seen_at
			) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$11)
			on conflict (source, source_key) do update set
				section = excluded.section,
				title = excluded.title,
				url = excluded.url,
				image_url = excluded.image_url,
				summary = excluded.summary,
				content_html = coalesce(excluded.content_html, signal_articles.content_html),
				author = excluded.author,
				published_at = excluded.published_at,
				last_seen_at = excluded.last_seen_at
			returning id::text`,
			section, source, it.SourceKey, it.Title, it.URL, it.ImageURL, it.Summary, it.ContentHTML,
			it.Author, it.PublishedAt, finishedAt).Scan(&articleID)
		if err != nil {
			return StoreChange{}, err
		}
		articleIDs[it.SourceKey] = articleID
	}

	for _, it := range items {
		artID, ok := articleIDs[it.SourceKey]
		if !ok {
			return StoreChange{}, fmt.Errorf("missing persisted article for source key: %s", it.SourceKey)
		}
		if _, err := tx.Exec(ctx, `
			insert into public.hot_items (
				section, source, source_key, article_id, title, url, image_url, summary,
				author, published_at, position, first_seen_at, last_seen_at, batch_id
			) values ($1,$2,$3,$4::uuid,$5,$6,$7,$8,$9,$10,$11,$12,$12,$13::uuid)
			on conflict (source, source_key) do update set
				article_id = excluded.article_id,
				title = excluded.title,
				url = excluded.url,
				image_url = excluded.image_url,
				summary = excluded.summary,
				author = excluded.author,
				published_at = excluded.published_at,
				position = excluded.position,
				last_seen_at = excluded.last_seen_at,
				batch_id = excluded.batch_id`,
			section, source, it.SourceKey, artID, it.Title, it.URL, it.ImageURL, it.Summary,
			it.Author, it.PublishedAt, it.Position, finishedAt, batchID); err != nil {
			return StoreChange{}, err
		}
	}

	if _, err := tx.Exec(ctx, `delete from public.hot_items where source = $1 and batch_id <> $2::uuid`, source, batchID); err != nil {
		return StoreChange{}, err
	}

	if _, err := tx.Exec(ctx, `
		insert into public.source_status (source, section, item_count, last_success_at, last_batch_id)
		values ($1, $2, $3, $4, $5::uuid)
		on conflict (source) do update set
			item_count = excluded.item_count,
			last_success_at = excluded.last_success_at,
			last_batch_id = excluded.last_batch_id`,
		source, section, len(items), finishedAt, batchID); err != nil {
		return StoreChange{}, err
	}

	var events []string
	if section == "ai" && len(changedKeys) > 0 {
		eRows, err := tx.Query(ctx, `
			select distinct e.slug
			from public.ai_events e
			join public.ai_event_articles ea on ea.event_id = e.id
			join public.signal_articles a on ea.article_id = a.id
			where e.status = 'published' and a.source = $1 and a.source_key = any($2)`,
			source, changedKeys)
		if err != nil {
			return StoreChange{}, err
		}
		for eRows.Next() {
			var slug string
			if err := eRows.Scan(&slug); err == nil {
				events = append(events, slug)
			}
		}
		eRows.Close()
	}

	if err := tx.Commit(ctx); err != nil {
		return StoreChange{}, err
	}

	var skills []string
	if section == "skills" {
		seen := map[string]struct{}{}
		for _, k := range changedKeys {
			seen[k] = struct{}{}
			skills = append(skills, k)
		}
		for _, k := range changedDetails {
			if _, dup := seen[k]; !dup {
				seen[k] = struct{}{}
				skills = append(skills, k)
			}
		}
	}

	return StoreChange{
		Changed: len(changedKeys) > 0 || len(changedDetails) > 0,
		Events:  events,
		Skills:  skills,
	}, nil
}

func RecordFailure(ctx context.Context, pool *pgxpool.Pool, source, batchID string, startedAt, finishedAt time.Time, errMsg string) error {
	if len(errMsg) > 500 {
		errMsg = errMsg[:500]
	}
	_, err := pool.Exec(ctx, `
		insert into public.ingestion_runs (id, source, status, item_count, error_message, started_at, finished_at)
		values ($1::uuid, $2, 'failed', 0, $3, $4, $5)`,
		batchID, source, errMsg, startedAt, finishedAt)
	return err
}
