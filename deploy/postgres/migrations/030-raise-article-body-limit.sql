create or replace function private.refresh_signal_article_indexability() returns trigger
language plpgsql
set search_path to ''
as $$
begin
  new.is_indexable := case
    when octet_length(new.content_html) > 4194304 then false
    else public.article_has_indexable_content(new.title, new.summary, new.content_html)
  end;
  return new;
end;
$$;

do $$
begin
  if exists (
    select 1 from pg_attribute
    where attrelid = 'public.signal_articles'::regclass
      and attname = 'is_indexable' and attgenerated = 's'
  ) then
    -- Keep existing indexability values and the partial index without rewriting the article table.
    alter table public.signal_articles
      alter column is_indexable drop expression,
      drop constraint signal_articles_content_html_check,
      -- The previous validated check already guarantees that existing rows satisfy this looser check.
      add constraint signal_articles_content_html_check check (octet_length(content_html) <= 4194304) not valid;

    create trigger article_refresh_indexability
      before insert or update of title, summary, content_html, is_indexable on public.signal_articles
      for each row execute function private.refresh_signal_article_indexability();
  end if;
end;
$$;
