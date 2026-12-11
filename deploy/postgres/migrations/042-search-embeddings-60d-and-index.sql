-- Speed up pending article discovery, serialize embedding workers, and bound Postgres vector growth.
create index if not exists signal_articles_embedding_order_idx
  on public.signal_articles ((coalesce(published_at, first_seen_at)) desc, id)
  include (source, content_updated_at);

create index if not exists article_embeddings_freshness_idx
  on private.article_embeddings (article_id)
  include (embedded_at);

create table if not exists private.article_embedding_worker_lease (
  singleton boolean primary key default true check (singleton),
  owner uuid,
  lease_until timestamptz
);
insert into private.article_embedding_worker_lease(singleton) values (true) on conflict do nothing;
grant select, insert, update on private.article_embedding_worker_lease to rss_site_app;
