# 全频道文章向量化底座（pgvector）

## Background

此前仅 `news`（国内新闻）频道会通过 `private.queue_news_event_input()` 触发器入队 `private.news_event_inputs`，由 `embedNews` 生成 `openpick-embed` 1024 维向量写入磁盘并常驻内存用于新闻事件串联；其余 `ai`、`technology`、`finance`、`social`、`games` 频道既无向量也未做向量存储。为了支撑下一步全站搜索增强（去掉筛选项 + 关键词/向量混合检索），同时不污染新闻事件聚类也不撑爆 Node 内存，本任务单独为全频道文章建立 Postgres `pgvector` 存储与增量向量化调度。

## Scope

- Postgres 镜像 [Dockerfile](../../deploy/postgres/Dockerfile) 与文档 [README.md](../../deploy/postgres/README.md)：固定 `pgvector v0.8.7` commit（`f37c13f68b57d2c3472b2214fbcff699d6d34876`），使用 `with_llvm=no OPTFLAGS=""` 编译并安装 `vector.so` 及扩展文件。
- 数据库迁移 [041-article-search-embeddings.sql](../../deploy/postgres/migrations/041-article-search-embeddings.sql)：幂等启用 `vector` 扩展、创建 `private.article_embeddings (article_id, content_hash, embedding halfvec(1024), embedded_at)` 与 HNSW 余弦索引、授予 `rss_site_app` 表权限及 `private.news_event_excerpt(text,text)` 执行权限，并在 `private.sync_business_jobs(jsonb)` 白名单中追加 `/cron/maintenance/search-embeddings`。
- 批量向量生成与定时批处理：在 [news-event-model.ts](../../apps/web/lib/news-event-model.ts) 新增 `embedTexts` 批量方法；在 [news-event-processing.ts](../../apps/web/lib/news-event-processing.ts) 导出 `readVector` 与 `vectorCacheKey`；新增 [article-embedding.ts](../../apps/web/lib/article-embedding.ts)（`processArticleEmbeddingBatch`，`BATCH_SIZE = 32`）从新到旧补齐 `isArticle: true` 来源的向量，命中磁盘缓存直接复用（免重算 `news` 历史文章），并按 `::halfvec(1024)` 关联 `signal_articles` 幂等写入。
- 定时入口与调度登记：在 [ingestion-app.ts](../../apps/web/lib/ingestion-app.ts) 注册 `POST /cron/maintenance/search-embeddings`，同步更新 [export-server-jobs.ts](../../server/api/src/setup/export-server-jobs.ts) 与 [business-jobs.json](../../deploy/server/business-jobs.json)（`*/2 * * * *`）。
- Mock 单元测试：[article-embedding.test.ts](../../apps/web/lib/article-embedding.test.ts)、`news-event-model` 测试与 [ingestion-app.test.ts](../../apps/web/lib/ingestion-app.test.ts)。

## Out of scope

- 本 PR 不修改前端搜索弹窗（`/api/search` 与 `article-search.tsx` 仍保留原有接口和筛选项，留待下一 PR 接入混合检索）。
- 不扩大新闻事件串联范围，`private.queue_news_event_input()` 仍只处理 `section = 'news'`。
- 不修改 GitHub Actions `verify` job 的 `postgres:18-alpine` service，也不新增依赖 `pgvector` 的 `*.database.test.ts`。

## Acceptance criteria

- 全频道文章（`listSignalSources({ isArticle: true })`）均可通过 `/cron/maintenance/search-embeddings` 按发布时间由新到旧异步完成 1024 维 `halfvec` 向量化；文章内容哈希未变仅刷新 `embedded_at`，已存在的 `news` 磁盘缓存文件直接复用，不重复请求 Mac 模型。
- `041-article-search-embeddings.sql` 幂等且可通过 `render-cron-sql.mjs` 重放及 `sync_business_jobs` 校验。
- `pnpm lint`、`pnpm check-types`、`pnpm test`、`pnpm --filter @rss-site/web build`、`python deploy/server/test-release-packaging.py` 与 `git diff --check` 全部通过，Postgres 镜像与扩展可在容器内正常编译并启用 `vector`。

## Feasibility

- **复用的既有决策**：继续沿用 Mac 本地 `https://llm.ljhboard.cn/v1/embeddings`（`openpick-embed` 1024 维归一化）与 `vectorCacheKey(['openpick-embed:v1', title, excerpt])` / `private.news_event_excerpt(summary, content_html)` 文本切分规则，保证 `news` 缓存可 100% 无损复用。
- **接口批量探测**：本地执行 `curl.exe -sS -m 15 https://llm.ljhboard.cn/v1/embeddings` 连接超时（`15008ms`），当前开发环境无法直连 Mac 本地网关；按计划采用 `BATCH_SIZE = 32` 并在代码中保留 `index` 排序校验，批量实际吞吐与 `openpick-embed` 响应将在发版部署后由线上 `sync-business-cron --activate-unverified` 实测验收。
- **关键技术瓶颈与缓解**：
  1. *避免跨主机指令集崩溃*：CI Runner 与生产 ECS CPU 指令集可能不一致，编译 `pgvector` 时显式传 `OPTFLAGS=""` 禁用 `-march=native`。
  2. *防止函数权限缺失*：`baseline.sql` 回收了 `private` schema 函数执行权且 `verify-release-runtime` 只批量授权了 `public` 函数，因此 `041` 迁移必须显式授予 `rss_site_app` 执行 `private.news_event_excerpt(text,text)` 的权限。
  3. *并发清理外键竞态*：`article_embeddings` 外键引用 `signal_articles(id) on delete cascade`，批处理 upsert 时 `join public.signal_articles` 避免文章刚被 `retention` 删除时抛外键错误。
  4. *CI 测试分层*：`ci-deploy.yml` 单测 Postgres 无 `pgvector`，本任务用 Mock 单测覆盖批处理与 HTTP 路由，真实 `pgvector` 扩展编译、`create extension vector` 与迁移/备份恢复重放由 `verify-release-runtime` 及本地 Docker 构建验证。

## Implementation

- 在 [Dockerfile](../../deploy/postgres/Dockerfile) 固定编译安装 `pgvector v0.8.7`（commit `f37c13f68b57d2c3472b2214fbcff699d6d34876`，`with_llvm=no OPTFLAGS=""` 禁用 `-march=native`），并将 `vector.so` 与扩展文件打入 `rss-site-postgres:18-cron-v1` 运行镜像；同步更新 [README.md](../../deploy/postgres/README.md)。
- 新增幂等迁移 [041-article-search-embeddings.sql](../../deploy/postgres/migrations/041-article-search-embeddings.sql)：启用 `vector` 扩展，创建 `private.article_embeddings (article_id uuid primary key references public.signal_articles(id) on delete cascade, content_hash text not null, embedding halfvec(1024) not null, embedded_at timestamptz not null default now())` 与 `article_embeddings_hnsw`（`halfvec_cosine_ops`），授予 `rss_site_app` 表权限及 `private.news_event_excerpt(text,text)` 执行权限，并在 `private.sync_business_jobs(jsonb)` 白名单中追加 `/cron/maintenance/search-embeddings`。
- 在 [news-event-model.ts](../../apps/web/lib/news-event-model.ts) 抽取批量方法 `embedTexts(texts, signal, feature = 'news-embed')`（按 `index` 重排、校验 `data.length === texts.length` 与 1024 维有限数并做单位归一化），`embedNews` 复用该方法保持行为不变；在 [news-event-processing.ts](../../apps/web/lib/news-event-processing.ts) 导出 `readVector` 与 `vectorCacheKey`。
- 新增 [article-embedding.ts](../../apps/web/lib/article-embedding.ts)（`processArticleEmbeddingBatch`：`BATCH_SIZE = 32`、`50_000ms` 批次预算、无 lease 幂等覆盖写）：按 `coalesce(published_at, first_seen_at) desc, id` 从新到旧查询待补或过期的 `isArticle: true` 来源文章；内容哈希未变仅刷新 `embedded_at`（`touched`），命中磁盘缓存直接复用（`reused`），未命中以 `${title}\n${excerpt}` 调 `embedTexts(..., 'search-embed')` 并关联 `public.signal_articles` 批量 `::halfvec(1024)` upsert；在 [ingestion-app.ts](../../apps/web/lib/ingestion-app.ts) 接入 `POST /cron/maintenance/search-embeddings`（仅当 `failed > 0` 且零进展时返回 `503`），并在 [export-server-jobs.ts](../../server/api/src/setup/export-server-jobs.ts)、[business-jobs.json](../../deploy/server/business-jobs.json) 注册每 2 分钟执行一次（`*/2 * * * *`），同步将 [verify-release-runtime](../../deploy/server/verify-release-runtime) 中 `private.business_cron_jobs` / `cron.job` 总数断言更新为 `138` / `140`。

## Verification

- `export-server-jobs.ts` 与 `deploy/server/business-jobs.json` 字节一致；`git diff --check` 通过。
- `pnpm lint`（Biome 检查 `439` 个文件，`0` 错误，仅 `sitemap.test.ts` 2 条存量 `info`）。
- `pnpm check-types`：`3/3` 包（`@rss-site/signals`、`@rss-site/api`、`@rss-site/web`）全部通过。
- `pnpm test`：`@rss-site/signals` `9/9`、`@rss-site/api` `131/131`、`@rss-site/web` `296 passed | 25 skipped`（含新增 [article-embedding.test.ts](../../apps/web/lib/article-embedding.test.ts) 与扩充的 [news-event-processing.test.ts](../../apps/web/lib/news-event-processing.test.ts)、[ingestion-app.test.ts](../../apps/web/lib/ingestion-app.test.ts)；`25` 项为依赖外部 PostgreSQL/Redis 环境变量的集成测试）。
- `pnpm --filter @rss-site/web build`：Next.js 16.3.4 生产构建、`13/13` 静态页、`early-hints` 与 `sw.js`（`1534 bytes`）全部通过。
- `python3 deploy/server/test-release-packaging.py`（于 WSL Linux bash 下运行）：`8/8` 通过。
- Docker PostgreSQL 18 真实镜像构建与冒烟测试（`docker build -f deploy/postgres/Dockerfile` -> 导入 `baseline.sql` -> 创建 `rss_site_app` -> 通过 `render-cron-sql.mjs` 重放全部迁移 001–041）：`pg_cron:1.6`、`pg_net:0.20.4`、`vector:0.8.7` 全部激活，`private.business_cron_jobs` 写入 `search-embeddings|*/2 * * * *|/cron/maintenance/search-embeddings|f`，并以 `rss_site_app` 成功查询 `private.news_event_excerpt` 与 `private.article_embeddings`。
- 审阅结论：对照 `AGENTS.md` 与验收标准完成完整 diff 自审，未发现阻塞项；下一个开发切片（搜索前端去筛选项并接入混合检索）已在当前范围与风险中明确，故本次不新建空 roadmap。

## Risks

- `rss-site-postgres:18-cron-v1` 镜像变更后，生产发版时 PostgreSQL 容器会重建一次（外部数据卷保留，存在短时重启窗口）。
- 首次全量回填 120 天内所有非 `news` 频道历史文章会持续占用 Mac 本地 embedding 算力，耗时取决于生产库当前文章总量（尚未查询生产库行数）。
- `private.article_embeddings`（`halfvec(1024)` + HNSW 索引）按 10 万篇文章估算约占用 `400MB` 磁盘空间。
- 后续仍需在下一个 PR 完成前端去筛选项、查询词实时向量化（带超时退避与 Redis 缓存）及关键词+向量 RRF 融合检索（无需单独空 roadmap，已明确为紧邻下一开发切片）。
