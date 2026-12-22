-- Baidu provides trend cards, not article bodies. Keep its feed and manual summary intact.
create or replace function private.queue_news_article_summary() returns trigger
language plpgsql set search_path='' as $$
begin
  if new.source = 'baidu' then
    if tg_op = 'UPDATE' and old.source is distinct from new.source then
      update private.news_article_summaries set finished = true, revision = gen_random_uuid()
        where article_id = new.id and not finished;
    end if;
    return new;
  end if;
  if tg_op = 'INSERT' then
    insert into private.news_article_summaries(article_id) values(new.id);
  elsif (new.title, new.summary, new.content_html, new.url) is distinct from
        (old.title, old.summary, old.content_html, old.url) then
    update private.news_article_summaries set revision = gen_random_uuid(), retry_at = now(),
      failures = 0, finished = false, result = null where article_id = new.id;
  end if;
  return new;
end $$;

drop trigger if exists news_article_summary_enqueue on public.signal_articles;
create trigger news_article_summary_enqueue
  after insert or update of source, section, title, summary, content_html, url on public.signal_articles
  for each row execute function private.queue_news_article_summary();

-- Retire only unfinished Baidu jobs. Keep completed results and all article records.
-- A fresh revision fences any in-flight write made against the old queue revision.
update private.news_article_summaries job set finished = true, revision = gen_random_uuid()
from public.signal_articles article
where job.article_id = article.id and article.source = 'baidu' and not job.finished;
