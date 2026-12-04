create table if not exists private.news_article_summaries (
  article_id uuid primary key references public.signal_articles(id) on delete cascade,
  revision uuid not null default gen_random_uuid(),
  retry_at timestamptz not null default now(),
  failures integer not null default 0,
  finished boolean not null default false,
  result jsonb
);
create index if not exists news_article_summary_pending
  on private.news_article_summaries(retry_at, article_id) where not finished;
grant select, insert, update, delete on private.news_article_summaries to rss_site_app;

-- Queue new news articles, and refresh those queued articles only when their input changes.
create or replace function private.queue_news_article_summary() returns trigger
language plpgsql set search_path='' as $$
begin
  if tg_op = 'INSERT' then
    if new.section = 'news' then
      insert into private.news_article_summaries(article_id) values(new.id);
    end if;
  elsif new.section <> 'news' then
    if old.section = 'news' then
      delete from private.news_article_summaries where article_id = new.id;
    end if;
  elsif (new.title, new.summary, new.content_html, new.url) is distinct from
        (old.title, old.summary, old.content_html, old.url) then
    update private.news_article_summaries set revision = gen_random_uuid(), retry_at = now(),
      failures = 0, finished = false, result = null where article_id = new.id;
  end if;
  return new;
end $$;
drop trigger if exists news_article_summary_enqueue on public.signal_articles;
create trigger news_article_summary_enqueue after insert or update of section, title, summary, content_html, url
  on public.signal_articles for each row execute function private.queue_news_article_summary();
