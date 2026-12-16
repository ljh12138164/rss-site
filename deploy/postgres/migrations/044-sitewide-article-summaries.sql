-- Widen the existing queue to future inserts without backfilling existing articles.
-- Keep the same table, revision/cache keys and trigger installed by migration 037.
create or replace function private.queue_news_article_summary() returns trigger
language plpgsql set search_path='' as $$
begin
  if tg_op = 'INSERT' then
    insert into private.news_article_summaries(article_id) values(new.id);
  elsif (new.title, new.summary, new.content_html, new.url) is distinct from
        (old.title, old.summary, old.content_html, old.url) then
    update private.news_article_summaries set revision = gen_random_uuid(), retry_at = now(),
      failures = 0, finished = false, result = null where article_id = new.id;
  end if;
  return new;
end $$;
