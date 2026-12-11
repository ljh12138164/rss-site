# 修复全频道向量化写入超时、收紧 60 天窗口并协同优化全站 SEO/GEO

## Background

[PR #163](https://github.com/ljh12138164/rss-site/pull/163) 上线后，`search-embeddings` 定时任务在生成并入库约 2.9 万篇后开始持续返回 `503 {"error":"Maintenance failed"}`。排查生产 ECS（`i-2ze77shgsxr3nwn6ghra`）确认：
- Mac `llm.ljhboard.cn/v1/embeddings` 对队头 32 篇（9,032 字符）实际耗时仅 `4.78s` 且返回 `200`，模型侧正常；
- 真实根因是 PostgreSQL 报错 `canceling statement due to statement timeout`（[business-db.ts](../../apps/web/lib/business-db.ts) 默认 `statement_timeout = 10000`）：一方面 `private.article_embeddings` 索引涨至 `76 MB`，超出 [compose.yaml](../../compose.yaml) 仅 `32MB` 的 `shared_buffers`，一次批量写入 32 条 HNSW 索引页震荡触发 10 秒超时回滚；另一方面 `public.signal_articles` 缺少匹配 `coalesce(published_at, first_seen_at) desc, id` 的索引，每轮 `SELECT` 都在全表顺序扫描 98,881 行（空载耗时 `2.97s`、`read=18348` 页），并发下也会触发 10 秒超时；且无并发租约锁导致超 2 分钟执行时会与下一轮 `*/2` 任务叠加争抢。
- 同时实查生产 ECS 总内存仅 `1682 MiB`（2 vCPU、可用 `327 MiB`、已用 Swap `1498 MiB`），无法给 Postgres 粗暴分配大内存，需要将向量保留范围由 120 天收紧至最近 60 天，从索引容量与查询扫描量两侧共同减负。

## Scope

- 数据库迁移 [042-search-embeddings-60d-and-index.sql](../../deploy/postgres/migrations/042-search-embeddings-60d-and-index.sql)：
  - 为 `public.signal_articles` 新增覆盖索引 `signal_articles_embedding_order_idx ((coalesce(published_at, first_seen_at)) desc, id) include (source, content_updated_at)`；
  - 为 `private.article_embeddings` 新增覆盖索引 `article_embeddings_freshness_idx (article_id) include (embedded_at)`；
  - 新增单行租约表 `private.article_embedding_worker_lease` 并授权 `rss_site_app`。
- [cron.ts](../../server/api/src/setup/cron.ts)：新增常量 `ARTICLE_EMBEDDING_RETENTION_DAYS = 60` 作为统一 60 天窗口配置。
- [article-embedding.ts](../../apps/web/lib/article-embedding.ts)：
  - 接入 `private.article_embedding_worker_lease` 非阻塞抢占与按批续约；
  - 队头查询限定最近 60 天且用 CTE 将 `news_event_excerpt` / 堆表读取延迟到最终 `limit 32` 行；
  - 写库拆分为每 `8` 条一个事务，并在读写事务内 `set_config('statement_timeout', '30000', true)` 避免被全局 10 秒阈值误杀；仅统计已提交 chunk 的写入数。
- [business-maintenance.ts](../../apps/web/lib/business-maintenance.ts)：在 `retainBusinessData()` 中每 2 小时清理最多 500 条超过 60 天的 `private.article_embeddings` 记录。
- [compose.yaml](../../compose.yaml)：克制调整 Postgres 为 `shared_buffers=96MB`、`mem_limit: 384m`（仅增加 `64MB` 共享缓冲，适配 1.68 GB 小内存宿主机）。
- **全站 SEO/GEO 与跨站互链优化（同 PR 合并交付）**：
  - 修复全站顶部/底栏互链文本仍显示旧名 `OpenPick` 的问题（[zh-CN.json](../../apps/web/messages/zh-CN.json) 改为 `软架 SoftRack`、[en.json](../../apps/web/messages/en.json) 改为 `SoftRack`，对应更新 [seo-geo.test.ts](../../apps/web/lib/seo-geo.test.ts)）。
  - 在 [seo.ts](../../apps/web/lib/seo.ts) 新增 `halfWidthLength()` 与 `toMetaTitle()`，并在 `createPageMetadata()` 中统一限制子页面标题（含 `· 今日热点` 后缀）不超过 `60` 半角宽度、规范 `toMetaDescription(..., 160)` 截断；导出 `SITE_HOME_TITLE` 并优化 [layout.tsx](../../apps/web/app/layout.tsx)、首页 [page.tsx](../../apps/web/app/page.tsx) 与各频道/专题页（`/ai`、`/technology`、`/games`、`/finance`、`/news`、`/social`、`/daily`、`/github`、`/leaderboard`、`/skills`、`/about`）的标题关键词密度与摘要描述完整度。
- 测试更新：[article-embedding.test.ts](../../apps/web/lib/article-embedding.test.ts)、[business-maintenance.test.ts](../../apps/web/lib/business-maintenance.test.ts)、[ingestion-app.test.ts](../../apps/web/lib/ingestion-app.test.ts)、[seo-geo.test.ts](../../apps/web/lib/seo-geo.test.ts)。

## Out of scope

- 不修改前端搜索 UI 或 `/api/search` 混合检索逻辑（仍作为下一切片推进）。
- 不修改 120 天主表清理窗口（`RETENTION_DAYS = 120`）与 `news-events` 串联范围。
- 若超过 60 天窗口的历史向量清理完成后仍存在 60 天以前文章，不再对其补算向量。

## Acceptance criteria

- 生产级数据集（或 Docker 合成测试数据）下，待补文章队头 `SELECT` 通过索引扫描快速返回且总耗时明显低于 `10s`，写库以 `8` 条为粒度在 `30s` 事务超时下幂等提交。
- `private.article_embedding_worker_lease` 能阻止两轮 `*/2` 任务并发争抢同一批队头文章并在异常退出后正常释放/过期自愈。
- `retainBusinessData()` 每次安全清理最多 500 条超过 60 天的旧向量，返回值与单测匹配。
- 首页与全站可索引栏目页 `<title>` 与 `<meta description>` 满足 SERP 半角宽度预算与关键词覆盖要求，跨站导航链接稳定使用品牌锚文本 `软架 SoftRack`（中文）/ `SoftRack`（英文）。
- 全仓 `pnpm lint`、`pnpm check-types`、`pnpm test`、`pnpm --filter @rss-site/web build`、打包脚本检查及 Docker PG18 迁移重放与索引计划验证全部通过；不留范围外 roadmap。

## Feasibility

- **复用的既有决策**：租约机制完全沿用 [news-event-processing.ts](../../apps/web/lib/news-event-processing.ts) 的 `private.*_worker_lease` 模式（`HTTP` 调用 Mac 处于事务之外，避免长事务阻塞 `vacuum` 或固定占用连接池）；事务超时放宽使用 [business-maintenance.ts](../../apps/web/lib/business-maintenance.ts) 同款 `set_config(..., true)` 局部配置写法。
- **宿主机资源边界**：ECS 总内存 `1682 MiB`、`available = 327 MiB`。仅将 `shared_buffers` 从 `32MB` 提至 `96MB`、`mem_limit` 提至 `384m`，增量可控且能在 60 天索引体量（预估 ~125 MB）下大幅减少 HNSW 页换入换出。

## Implementation

- 新增幂等迁移 [042-search-embeddings-60d-and-index.sql](../../deploy/postgres/migrations/042-search-embeddings-60d-and-index.sql)：为 `public.signal_articles` 添加覆盖索引 `signal_articles_embedding_order_idx ((coalesce(published_at, first_seen_at)) desc, id) include (source, content_updated_at)`，为 `private.article_embeddings` 添加覆盖索引 `article_embeddings_freshness_idx (article_id) include (embedded_at)`，并新增单行租约表 `private.article_embedding_worker_lease` 授权 `rss_site_app`。
- 在 [cron.ts](../../server/api/src/setup/cron.ts) 导出 `ARTICLE_EMBEDDING_RETENTION_DAYS = 60`；调整 [article-embedding.ts](../../apps/web/lib/article-embedding.ts) 仅处理最近 60 天文章，通过 `article_embedding_worker_lease` 防止 2 分钟周期重叠争抢，采用 CTE 把 `news_event_excerpt` 推迟至 `limit 32` 命中后执行，将写库拆为 `8` 条/事务并在事务内设置 `statement_timeout = 30000`。
- 在 [business-maintenance.ts](../../apps/web/lib/business-maintenance.ts) 的 `retainBusinessData()` 中新增最多 `500` 条/次的超 60 天 `private.article_embeddings` 滚动清理，并在 [compose.yaml](../../compose.yaml) 将 Postgres `shared_buffers` 从 `32MB` 微调为 `96MB`、`mem_limit` 从 `256m` 调为 `384m`。
- 在 [seo.ts](../../apps/web/lib/seo.ts)、多语言字典 [zh-CN.json](../../apps/web/messages/zh-CN.json) / [en.json](../../apps/web/messages/en.json) 及首页与 11 个栏目/专题页同步落地 `SITE_HOME_TITLE`、`halfWidthLength()`/`toMetaTitle()` 半角预算控制与 `软架 SoftRack` 跨站锚文本。

## Verification

- `pnpm lint`（Biome 检查 `439` 个文件，`0` 错误、`0` 警告）与 `pnpm check-types`（`3/3` 包）全部通过。
- `pnpm test`：`@rss-site/signals` `9/9`、`@rss-site/api` `131/131`、`@rss-site/web` `297 passed | 25 skipped`（覆盖更新后的 [article-embedding.test.ts](../../apps/web/lib/article-embedding.test.ts)、[business-maintenance.test.ts](../../apps/web/lib/business-maintenance.test.ts)、[ingestion-app.test.ts](../../apps/web/lib/ingestion-app.test.ts) 与 [cron.test.ts](../../server/api/src/setup/cron.test.ts)）。
- `pnpm --filter @rss-site/web build`：Next.js 16.3.4 生产构建、`13/13` 静态页、`early-hints` 与 `sw.js`（`1534 bytes`）通过；WSL 下 `bash -n deploy/server/verify-release-runtime` 与 `python3 deploy/server/test-release-packaging.py`（`8/8`）通过。
- 本地 Docker PostgreSQL 18 真实镜像重放与合成压力测试（20,000 行 `signal_articles` + 8,100 条 HNSW 向量，幂等重放 001–042 两次）：队头 CTE 查询由全表扫描 `2,966 ms` 降至索引扫描 `8.311 ms`（`article_embeddings_freshness_idx` `Heap Fetches: 0`），`rss_site_app` 租约抢占与 100 条超 60 天记录清理 SQL 均正常通过（`DOCKER_60D_SMOKE_OK`）。
- 未新建单独 roadmap（下一步仍围绕搜索前端与混合检索独立推进）。

## Risks

- 更新 [compose.yaml](../../compose.yaml) 中 Postgres 参数会在发版时重建 `postgres` 容器一次（数据卷保留，存在短时重启窗口）。
- `shared_buffers` 增至 `96MB` 后，线上合并上线初期仍建议观察一次 ECS `free -m` 与 `search-embeddings` 2 分钟批推进速度，确认 Swap 压力可控及剩余约 2 万篇（60 天窗口内未完成部分）顺利清零。
