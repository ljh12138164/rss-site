-- The durable input outlives article retention. Only derived vectors are disposable.
create table if not exists private.news_event_inputs (
  id uuid primary key default gen_random_uuid(),
  source text not null, source_key text not null, article_id uuid, initial_backfill boolean not null default false,
  title text not null, excerpt text not null, url text not null, reported_at timestamptz not null,
  version bigint not null default 1, status text not null default 'pending'
    check(status in ('pending','running','single','review','approved','dismissed','withdrawn')),
  token uuid, lease_until timestamptz, retry_at timestamptz not null default now(),
  failures integer not null default 0, suggestion jsonb, resolution jsonb, reviewer text, decided_at timestamptz,
  unique(source,source_key)
);
create index if not exists news_event_pending on private.news_event_inputs(reported_at,id)
  where status in ('pending','running');
create index if not exists news_event_article on private.news_event_inputs(article_id);
create index if not exists news_event_review_references on private.news_event_inputs
  using gin ((suggestion->'candidates') jsonb_path_ops) where status='review';
create unlogged table if not exists private.news_event_vectors (
  input_id uuid primary key references private.news_event_inputs on delete cascade,
  version bigint not null, cache_key text not null check(cache_key ~ '^[0-9a-f]{64}$'),
  seq bigint generated always as identity unique
);
create table if not exists private.news_events (
  id uuid primary key default gen_random_uuid(), title text not null
);
create table if not exists private.news_event_nodes (
  id uuid primary key default gen_random_uuid(), event_id uuid not null references private.news_events,
  fact text not null, reported_at timestamptz not null
);
create index if not exists news_event_node_order on private.news_event_nodes(event_id,reported_at,id);
create table if not exists private.news_event_evidence (
  input_id uuid primary key references private.news_event_inputs,
  node_id uuid not null references private.news_event_nodes, version bigint not null,
  title text not null, url text not null, source text not null, quote text not null
);
create index if not exists news_event_evidence_node on private.news_event_evidence(node_id);
grant select,insert,update,delete on private.news_event_inputs, private.news_event_vectors,
  private.news_events, private.news_event_nodes, private.news_event_evidence to rss_site_app;
grant usage,select on sequence private.news_event_vectors_seq_seq to rss_site_app;

create or replace function private.news_event_excerpt(summary text, body text)
returns text language sql immutable set search_path='' as $$
  select left(regexp_replace(regexp_replace(coalesce(nullif(trim(summary),''),left(body,5000),''),
    '<[^>]*>', ' ', 'g'), '[[:space:]]+', ' ', 'g'),350)
$$;
create or replace function private.queue_news_event_input() returns trigger
language plpgsql set search_path='' as $$
begin
  if tg_op='DELETE' then
    if old.section='news' then
      update private.news_event_inputs set article_id=null where article_id=old.id;
    end if;
    return old;
  end if;
  if tg_op='UPDATE' and old.section='news' and
     (new.section<>'news' or (old.source,old.source_key) is distinct from (new.source,new.source_key)) then
    update private.news_event_inputs set status='withdrawn', version=version+1,token=null,
      lease_until=null,article_id=null where source=old.source and source_key=old.source_key;
  end if;
  if new.section='news' then
    insert into private.news_event_inputs as i(source,source_key,article_id,title,excerpt,url,reported_at)
    values(new.source,new.source_key,new.id,new.title,private.news_event_excerpt(new.summary,new.content_html),
      new.url,coalesce(new.published_at,new.first_seen_at))
    on conflict(source,source_key) do update set article_id=excluded.article_id,title=excluded.title,
      excerpt=excluded.excerpt,url=excluded.url,reported_at=excluded.reported_at,version=i.version+1,
      status='pending',token=null,lease_until=null,retry_at=now(),failures=0,suggestion=null,resolution=null,
      reviewer=null,decided_at=null
    where (i.article_id,i.title,i.excerpt,i.url,i.reported_at) is distinct from
      (excluded.article_id,excluded.title,excluded.excerpt,excluded.url,excluded.reported_at) or i.status='withdrawn';
  end if;
  return new;
end $$;
drop trigger if exists news_event_enqueue on public.signal_articles;
create trigger news_event_enqueue after insert or update of section,source,source_key,title,summary,
  content_html,url,published_at or delete on public.signal_articles
  for each row execute function private.queue_news_event_input();
-- Migrations replay. This marker keeps the initial full scan one-time.
create table if not exists private.news_event_backfill (started_at timestamptz primary key);
do $$ begin
  if not exists(select from private.news_event_backfill) then
    insert into private.news_event_inputs(source,source_key,article_id,title,excerpt,url,reported_at,initial_backfill)
      select source,source_key,id,title,private.news_event_excerpt(summary,content_html),url,
        coalesce(published_at,first_seen_at),true from public.signal_articles where section='news'
      on conflict(source,source_key) do nothing;
    insert into private.news_event_backfill values(now());
  end if;
end $$;

create or replace function private.sync_business_jobs(desired jsonb)
returns void language plpgsql set search_path='' as $$
declare
  item record;
  job_id bigint;
begin
  if jsonb_typeof(desired)<>'array' or jsonb_array_length(desired)=0 then
    raise exception 'Empty business job configuration';
  end if;
  for item in select * from jsonb_to_recordset(desired) as j(source text,schedule text,path text) loop
    if item.source !~ '^[a-z0-9-]+$' or item.schedule is null
       or item.path not in ('/cron/signals/' || item.source,
          '/cron/maintenance/retention','/cron/maintenance/zhihu-cookie','/cron/maintenance/publication-outbox',
          '/cron/maintenance/hot-ranking-log-retention','/cron/maintenance/news-events') then
      raise exception 'Invalid business job';
    end if;
    insert into private.business_cron_jobs as current(source,schedule,path)
      values (item.source,item.schedule,item.path)
      on conflict (source) do update set schedule=excluded.schedule,path=excluded.path,
        verified=current.verified and current.path=excluded.path;
    select cron.schedule('rss-site-' || item.source,item.schedule,
      format('select private.dispatch_business_job(%L)',item.source)) into job_id;
    perform cron.alter_job(job_id,active := (
      select verified from private.business_cron_jobs where source=item.source
    ));
  end loop;
  for item in select source from private.business_cron_jobs
    where source not in (select j->>'source' from jsonb_array_elements(desired) j) loop
    perform cron.unschedule('rss-site-' || item.source);
    delete from private.business_cron_jobs where source=item.source;
  end loop;
end;
$$;
