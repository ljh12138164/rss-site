-- Resume the bounded repair sweep across worker restarts and release replays.
alter table private.news_event_worker_lease add column if not exists repair_after uuid;

create index if not exists news_event_repair_page
  on private.news_event_inputs (id) include (version, reported_at)
  where status in ('single','review','approved','dismissed');

create index if not exists news_event_vector_version
  on private.news_event_vectors (input_id) include (version);
