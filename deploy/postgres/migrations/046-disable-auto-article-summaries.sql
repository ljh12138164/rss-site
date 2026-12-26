-- Disable automatic batch AI summary enqueueing on article insert/update.
-- Keep private.news_article_summaries intact so previously generated summaries remain readable.
drop trigger if exists news_article_summary_enqueue on public.signal_articles;
drop function if exists private.queue_news_article_summary();
