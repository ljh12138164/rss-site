# 将新闻向量索引表转为 LOGGED 并批量恢复磁盘缓存

## Background

2026-12-09 `01:40:11 UTC` 部署重建 `rss-site-postgres-1` 容器时出现非正常关闭（启动日志：`database system was not properly shut down; automatic recovery in progress`）。由于 [035-news-events.sql](../../deploy/postgres/migrations/035-news-events.sql) 将 `private.news_event_vectors` 设为 `UNLOGGED` 表，PostgreSQL 崩溃恢复时清空了该表（生产 `eligible_inputs = 22,490`、`current_vectors = 1,158`、`missing_vectors = 21,332`），尽管容器卷 `/app/data/news-event-vectors` 上的 `22,605` 个向量文件完好保留。

随后每分钟的 `news-events` 定时任务调用 `repairVector()` 时每次只从磁盘读取 `1` 条向量并占用 `8` 条批次配额中的 `1` 槽（`repaired: 8`），既未调用模型也不得不耗时约 `44` 小时才能恢复全部索引。

## Scope

- 新增幂等迁移 [040-logged-news-event-vectors.sql](../../deploy/postgres/migrations/040-logged-news-event-vectors.sql)，执行 `alter table private.news_event_vectors set logged;`，使向量索引元数据在数据库异常重启后持久保留。
- 在 [news-event-processing.ts](../../apps/web/lib/news-event-processing.ts) 新增 `repairCachedVectors()`，在 `processNewsEventBatch()` 进入 8 次模型调用循环前，按 500 条一批游标扫描缺失向量且磁盘已有缓存文件的记录并批量写回 `private.news_event_vectors`（零模型调用、不占 LLM 配额）。
- 保留原 `repairVector()` 用于处理磁盘缓存真正缺失的单条重算。
- 更新 [news-event.database.test.ts](../../apps/web/lib/news-event.database.test.ts) 与 [news-event-processing.test.ts](../../apps/web/lib/news-event-processing.test.ts)。

## Out of scope

- 不修改 `compose.yaml` 或重建生产容器配置。
- 不重置历史因旧超时/JSON 解析已熔断（`failures >= 8`）的 30 条 `news_article_summaries`。

## Acceptance criteria

- 迁移 `040-logged-news-event-vectors.sql` 可在已有库上幂等重放，且执行后 `private.news_event_vectors` 的 `pg_class.relpersistence = 'p'`。
- 磁盘已有缓存文件的缺失向量在 `processNewsEventBatch()` 批次起始阶段成批写回（500 条/批），不消耗后续 8 个模型处理名额。
- 当磁盘缓存也缺失时，`repairCachedVectors()` 提前退出，不影响原有 `repairVector()` 回退调用 `embedNews()`。
- 全仓 `pnpm lint`、`pnpm check-types`、`pnpm test`、`pnpm --filter @rss-site/web build` 及 `render-cron-sql.mjs` 全部通过。

## Feasibility

- `private.news_event_vectors` 仅存储 `(input_id, version, cache_key, seq)` 元数据（2 万余行不足 5 MB），转为 `LOGGED` 几乎不增加 WAL 开销，且在 `render-cron-sql.mjs` 迁移事务内毫秒级完成。
- 磁盘向量文件每条固定 4096 字节，`500` 条/批校验文件并走 `jsonb_to_recordset` 批量 `UPSERT` 耗时几十毫秒，可在数秒内补回生产缺失的 `21,332` 行并在同一分钟内恢复正常新闻分析与摘要。

## Implementation

- [040-logged-news-event-vectors.sql](../../deploy/postgres/migrations/040-logged-news-event-vectors.sql)：`alter table private.news_event_vectors set logged;`。
- [news-event-processing.ts](../../apps/web/lib/news-event-processing.ts)：提取共享 `vectorCacheKey()`，新增 `repairCachedVectors(deadline)` 并接入 `processNewsEventBatch()`。
- [news-event-processing.test.ts](../../apps/web/lib/news-event-processing.test.ts) & [news-event.database.test.ts](../../apps/web/lib/news-event.database.test.ts)：验证批量磁盘恢复不占 LLM 配额及 `040` 迁移幂等重放与 `relpersistence = 'p'`。

## Verification

- `pnpm lint`（Biome 检查 `435` 个文件，`0` 错误）与 `pnpm check-types`（`3/3` 包）通过。
- `pnpm test`：`@rss-site/signals` `9/9`、`@rss-site/api` `131/131`、`@rss-site/web` `285 passed | 25 skipped`（共 `425` 项通过，含 `lib/news-event-processing.test.ts` 新增磁盘缓存批量恢复测试 `4/4`；`25` 项为依赖外部 PostgreSQL/Redis 环境变量的集成测试，将由 GitHub Actions CI 运行）。
- `pnpm --filter @rss-site/web build`：Next.js 16.3.4 生产构建、`13/13` 静态页、`early-hints` 与 `sw.js` 全部通过。
- `node apps/web/scripts/render-cron-sql.mjs` 已验证按序包含 `alter table private.news_event_vectors set logged;`。

## Risks

- 本次修复合并发布到 ECS 后，第一轮 `news-events` 定时任务即可在数秒内自动补回全部缺失索引并恢复调用 Mac 模型；无范围外后续工作（不新建 roadmap）。
