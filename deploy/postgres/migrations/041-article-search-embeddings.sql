-- Search vectors for every article section; the news file cache is reused when keys match.
create extension if not exists vector;
create table if not exists private.article_embeddings (
  article_id uuid primary key references public.signal_articles(id) on delete cascade,
  content_hash text not null,
  embedding halfvec(1024) not null,
  embedded_at timestamptz not null default now()
);
create index if not exists article_embeddings_hnsw on private.article_embeddings using hnsw (embedding halfvec_cosine_ops);
grant select,insert,update,delete on private.article_embeddings to rss_site_app;
grant execute on function private.news_event_excerpt(text,text) to rss_site_app;

-- Check the UTC epoch hour at each candidate slot so the cycle continues across midnight.
create or replace function private.sync_business_jobs(desired jsonb)
returns void language plpgsql set search_path='' as $$
declare
  item record;
  job_id bigint;
  command text;
begin
  if jsonb_typeof(desired)<>'array' or jsonb_array_length(desired)=0 then
    raise exception 'Empty business job configuration';
  end if;
  for item in select * from jsonb_to_recordset(desired) as j(source text,schedule text,path text,"utcHourModulo9" integer) loop
    if item.source !~ '^[a-z0-9-]+$' or item.schedule is null
       or item."utcHourModulo9" not between 0 and 8
       or item.path not in ('/cron/signals/' || item.source,
          '/cron/maintenance/retention','/cron/maintenance/zhihu-cookie','/cron/maintenance/publication-outbox',
          '/cron/maintenance/hot-ranking-log-retention','/cron/maintenance/news-events',
          '/cron/maintenance/search-embeddings') then
      raise exception 'Invalid business job';
    end if;
    insert into private.business_cron_jobs as current(source,schedule,path)
      values (item.source,item.schedule,item.path)
      on conflict (source) do update set schedule=excluded.schedule,path=excluded.path,
        verified=current.verified and current.path=excluded.path;
    command := format('select private.dispatch_business_job(%L)',item.source);
    if item."utcHourModulo9" is not null then
      command := command || format(
        ' where mod(floor(extract(epoch from statement_timestamp()) / 3600)::bigint,9) = %s',
        item."utcHourModulo9");
    end if;
    select cron.schedule('rss-site-' || item.source,item.schedule,command) into job_id;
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
