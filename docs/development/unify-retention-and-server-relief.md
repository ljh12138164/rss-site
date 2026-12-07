# 统一 120 天清理周期、修复清理缺陷与服务器减负

## Background

北京生产 ECS（`i-2ze77shgsxr3nwn6ghra`，1.6 GiB 物理内存 / 4.0 GiB Swap）同时运行 15 个容器，实测 Swap 已用 `1.4 GiB`，`rss-site-postgres-1`（`shared_buffers=32MB`）累计读盘 `214 GB`，数据库总体积达 `537 MB`（其中 `signal_articles` 占 `420 MB`、TOAST `256 MB`、`news_event_inputs` `65 MB`），已接近 `postgres-backup.py` 双份备份共存上限 `800 MiB`。

同时站点日均新增文章已达约 `1,200` 篇，跨过 90 天后清理链路暴露出以下结构性缺陷：

1. **批量删文引发 `publication_outbox` 风暴与长事务**：`articles_deleted_publication` 触发器逐行入队，`drainPublicationOutbox()` 在事务内每 5 分钟仅消费 `limit 5`，1,000 篇过期删除会堆积近 17 小时并重复触发 1,000 次全站缓存刷新与外网推送。
2. **AI 自动事件外键冲突与 180 天清理失效**：`article_auto_ai_event` 为几乎全部 AI 文章创建 `ai_event_articles` 与 `ai_events.auto_article_id`（`ON DELETE RESTRICT`），原有清理只排除了 `ai_event_articles` 而漏掉 `auto_article_id`，且导致 AI 文章 180 天规则名存实亡。
3. **清理吞吐不足、衍生表只增不减与任务锁死**：每天 1 次 `limit 1000` 低于日均增量；失活源的 `hot_items`、`skill_details` 与 `content_tombstones` 永不清理；`retainNewsEventCache()` 受 `initial_backfill` 未熔断的 `pending` 记录（生产积压 `23,199` 条）永久阻断，且全量向量常驻 `rss-site-web-1` 内存。
4. **长事务占用 5 连接池**：`processNewsEventBatch()` 持有 90 秒数据库事务等待大模型 HTTP 响应，阻碍 `autovacuum` 回收 dead tuples。

## Scope

- **统一 120 天清理周期与调度提速**：全站 `signal_articles`、失活 `hot_items`、`ai_models`、`skill_details` 统一采用 `120` 天保留窗口；`content_tombstones`（`kind='news'`）保留 `180` 天；`ingestion_runs` 保留 `30` 天；死信 `publication_outbox` 超过 `20` 次重试且满 `7` 天清理；`retention` 调度从每天 1 次调整为每 2 小时 1 次（`30 1-23/2 * * *`）。
- **隔离批量清理与人工删文副作用**：在事务内设置会话标志 `app.retention_cleanup = 'on'`，跳过 `notify_deleted_articles()` 逐行写入 `publication_outbox`，仅对真正可收录板块/来源的索引文章写入 `content_tombstones`；清理接口改为合并失效受影响板块列表缓存与一次性的 `/sitemap.xml` 刷新。
- **修复外键与新闻时间线阻塞**：`signal_articles` 清理显式排除 `ai_events.auto_article_id`；`queue_news_event_input()` 在文章删除时撤回 `pending`/`running` 任务；`processNewsEventBatch()` 改用 `private.news_event_worker_lease` 表租约代替 90 秒长事务，仅处理与加载最近 120 天窗口内文章与向量，增加 `failures >= 8` 熔断；`drainPublicationOutbox()` 改在事务外执行 HTTP 推送并提升每批上限至 `20`。
- **容器并发调优**：`compose.yaml` 中 `IMGPROXY_CONCURRENCY` 从 `4` 降为 `2`。

## Out of scope

- 不修改已发布的 `news_events` / `news_event_nodes` / `news_event_evidence` 历史时间线证据内容。
- 不修改 AI 人工/自动聚合事件（`ai_events`）的生成触发器逻辑。
- 不迁移 ECS 上的非 `rss-site` 容器或执行宿主机内存扩容。

## Acceptance criteria

- 批量 retention 删除设置 `app.retention_cleanup = 'on'` 后，不写入 `publication_outbox`，且不为非可索引文章写入 `content_tombstones`；人工常规删文仍照常写入。
- 统一 120 天清理 SQL 同时覆盖失活 `hot_items`、`signal_articles`（排除置顶、`hot_items`、`ai_event_articles` 与 `ai_events.auto_article_id`）、`ingestion_runs`、`ai_models`（带近 120 天存活保底）、`skill_details`、`content_tombstones` 与死信 `publication_outbox`，并返回各类别删除统计。
- `drainPublicationOutbox()` 仅在短事务认领行（`limit 20`），在事务外调用 `updateContent()`，成功后再单条删除记录。
- `processNewsEventBatch()` 不再持有长事务等待 LLM/Embedding HTTP，仅处理与缓存近 120 天新闻；`pruneNewsEventDatabase()` 撤回超期/断链/失败超限任务，清理 120 天外衍生向量与无证据孤儿输入且不被历史 `initial_backfill` 阻塞。
- 迁移 `039-retention-and-news-window.sql` 可在已有库和 `baseline.sql` 升级路径上幂等重放。

## Feasibility

- 依赖 PostgreSQL `set_config(..., true)` 事务局部参数与单行租约表 `private.news_event_worker_lease` 即可无锁冲突地拆分长事务与隔离触发器路径，无需引入新外部队列组件。
- `news_event_vectors` 为 `unlogged` 衍生缓存表，移除超过 120 天的向量和跳过超 120 天回填不影响已落库的 `news_event_evidence`（前端已自动回退原文外链）。
- 维持 `deploy/server/business-jobs.json` 共 136 个任务数与 `/cron/maintenance/retention` 路径不变，仅更新 `schedule`，可平滑保留生产 `verified = true` 状态并通过 `verify-release-runtime` 全量门禁。

## Implementation

- **数据库迁移与基线**：新增 [039-retention-and-news-window.sql](../../deploy/postgres/migrations/039-retention-and-news-window.sql)，更新 `public.notify_deleted_articles()`、`private.track_article_content()`、`private.queue_news_event_input()`，新增 `private.news_event_worker_lease` 表及 `content_tombstones_removed_idx`、`news_event_inputs_reported_idx` 索引，并同步 [baseline.sql](../../deploy/postgres/baseline.sql) 与 [build-postgres-schema.py](../../deploy/server/build-postgres-schema.py)。
- **清理策略与调度**：更新 [cron.ts](../../server/api/src/setup/cron.ts)、[export-server-jobs.ts](../../server/api/src/setup/export-server-jobs.ts) 与 [business-jobs.json](../../deploy/server/business-jobs.json)。
- **应用维护与新闻处理**：重构 [news-event-processing.ts](../../apps/web/lib/news-event-processing.ts)、[business-maintenance.ts](../../apps/web/lib/business-maintenance.ts) 与 [ingestion-app.ts](../../apps/web/lib/ingestion-app.ts)。
- **运行调优与发布校验**：更新 [compose.yaml](../../compose.yaml) 及 [verify-release-runtime](../../deploy/server/verify-release-runtime)。

## Verification

- `pnpm lint`（Biome 检查 431 个文件，`0` 错误；已改动 TS/JSON 文件单独经 `biome check --write` 通过）。
- `pnpm check-types`：3/3 包（`@rss-site/signals`、`@rss-site/api`、`@rss-site/web`）全部通过。
- `pnpm test`：`@rss-site/signals` `9/9`、`@rss-site/api` `131/131`、`@rss-site/web` `272 passed | 25 skipped`（共 `412` 项单测通过）。
- `pnpm --filter @rss-site/web build`：`next build`、`early-hints` 与 `sw.js` 生成全部通过（13/13 静态页）。
- 本地 Docker `postgres:18-alpine` + `redis:7.4-alpine` 端到端验收通过：
  - 加载 `deploy/postgres/baseline.sql` 并连续两次重放 `035-news-events.sql`、`037-news-article-summaries.sql`、`039-retention-and-news-window.sql` 无报错；
  - 验证 `app.retention_cleanup = 'on'` 时非可索引文章跳过 `publication_outbox` 与 `content_tombstones`，可索引文章仅写 `content_tombstones`；常规删除两者均写入；
  - 实测 `retainBusinessData()` 成功清理超期普通文章、失活 `hot_items`、`skill_details`、超 180 天 `content_tombstones` 与死信 `publication_outbox`，并保留被 `ai_events.auto_article_id` 引用的文章不触发外键错误；
  - 运行 `apps/web/lib/news-event.database.test.ts`（1/1）与 `apps/web/lib/article-indexability.database.test.ts`（2/2）全部通过。
- 部署脚本与配置检查：`python deploy/server/test-postgres-backup.py`（7/7 通过）、`bun apps/web/scripts/render-cron-sql.mjs`（exit 0）、`export-server-jobs.ts` 与 `deploy/server/business-jobs.json` 逐行一致、`bash -n deploy/server/verify-release-runtime` 通过。
- 未在本地完成的检查：`python deploy/server/test-release-packaging.py` 在 Windows 环境下因调用 WSL `bash.exe` 路径差异未跑通（7/8 失败）；将在合并前由 GitHub Actions Ubuntu CI 执行完整 `test-release-packaging.py` 与 `verify-release-runtime` 容器全链路验收。

## Risks

- 线上最早文章入库于 `2026-09-04`（当前约 94 天），改为 120 天后上线初期不会立即删除存量文章，待跨过第 120 天后按每 2 小时 `limit 1000` 平稳清理，同时长事务解绑、`publication_outbox` 防风暴、失败熔断与 `IMGPROXY_CONCURRENCY=2` 立即生效；但相比 60 天方案，数据库在满 120 天前仍会继续增长（当前 537 MB，备份双份上限 800 MiB），需留意后续备份体积增长。
- 120 天前的冷门新闻与文章将按墓碑或 404/410 下线，已纳入 Sitemap 的高价值长文保留上限同步调整为 120 天。
