-- Match replayStoredSuggestions even when the review queue is empty.
create index if not exists news_event_review_order
  on private.news_event_inputs (reported_at, id)
  where status = 'review';
