import { productionSignalJobs } from './cron'

console.log(
  JSON.stringify(
    [
      ...productionSignalJobs,
      { source: 'news-events', schedule: '*/2 * * * *', path: '/cron/maintenance/news-events' },
      {
        source: 'search-embeddings',
        schedule: '3-59/10 * * * *',
        path: '/cron/maintenance/search-embeddings'
      },
      { source: 'retention', schedule: '30 1-23/2 * * *', path: '/cron/maintenance/retention' },
      {
        source: 'hot-ranking-log-retention',
        schedule: '10 * * * *',
        path: '/cron/maintenance/hot-ranking-log-retention'
      },
      { source: 'zhihu-cookie', schedule: '0 20 * * *', path: '/cron/maintenance/zhihu-cookie' },
      {
        source: 'publication-outbox',
        schedule: '*/5 * * * *',
        path: '/cron/maintenance/publication-outbox'
      }
    ],
    null,
    2
  )
)
