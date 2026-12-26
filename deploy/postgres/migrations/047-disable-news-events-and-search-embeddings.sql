-- Disable news-events enqueue trigger and disallow news-events/search-embeddings jobs.
-- Existing private.news_event_* and private.article_embeddings tables are kept until explicitly dropped.
drop trigger if exists news_event_enqueue on public.signal_articles;
drop function if exists private.queue_news_event_input();

-- Keep UTC epoch hour check while unscheduling removed maintenance jobs via business-jobs.json sync.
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
          '/cron/maintenance/hot-ranking-log-retention') then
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
