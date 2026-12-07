-- Skip per-article outbox floods during batch retention, guard tombstones,
-- withdraw deleted pending news-event jobs, and lease the worker outside long transactions.
create or replace function public.notify_deleted_articles() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(current_setting('app.retention_cleanup', true), '') = 'on' then
    return null;
  end if;
  insert into private.publication_outbox(payload)
    select jsonb_build_object('section',section,'source',source,'id',id,'title',title)
    from deleted_articles;
  return null;
end;
$$;

create or replace function private.track_article_content() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if coalesce(current_setting('app.retention_cleanup', true), '') <> 'on'
       or (coalesce(old.is_indexable, false)
           and old.section in ('ai', 'games', 'social', 'technology')
           and old.source <> 'github') then
      insert into public.content_tombstones(kind, key) values ('news', old.source || '/' || old.id::text)
        on conflict (kind, key) do update set removed_at = now();
    end if;
    return old;
  end if;
  if row(new.title, new.url, new.summary, new.content_html, new.author, new.published_at)
    is distinct from row(old.title, old.url, old.summary, old.content_html, old.author, old.published_at) then
    new.content_updated_at := now();
    update public.ai_events set updated_at = now()
      where id in (select event_id from public.ai_event_articles where article_id = old.id);
  else
    new.content_updated_at := old.content_updated_at;
  end if;
  return new;
end;
$$;

create or replace function private.queue_news_event_input() returns trigger
language plpgsql set search_path='' as $$
begin
  if tg_op='DELETE' then
    if old.section='news' then
      update private.news_event_inputs set
        article_id=null,
        status=case when status in ('pending','running') then 'withdrawn' else status end,
        version=case when status in ('pending','running') then version+1 else version end,
        token=case when status in ('pending','running') then null else token end,
        lease_until=case when status in ('pending','running') then null else lease_until end
      where article_id=old.id;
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

create table if not exists private.news_event_worker_lease (
  singleton boolean primary key default true check (singleton),
  owner uuid,
  lease_until timestamptz
);
insert into private.news_event_worker_lease(singleton) values (true) on conflict do nothing;
grant select, insert, update on private.news_event_worker_lease to rss_site_app;

create index if not exists content_tombstones_removed_idx on public.content_tombstones(kind, removed_at);
create index if not exists news_event_inputs_reported_idx on private.news_event_inputs(reported_at, id);
