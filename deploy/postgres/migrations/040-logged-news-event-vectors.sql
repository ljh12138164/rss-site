-- Keep vector index metadata durable across PostgreSQL restarts so on-disk caches are not orphaned.
alter table private.news_event_vectors set logged;
