# HERMES

## 2026-12-29 修复 web-nitro 迁移遗留缺陷（Umami、翻译、多语言、404 与 Manifest）

- 分支 `fix/web-nitro-analytics-translation` → `master`，详见[开发记录](docs/development/fix-web-nitro-analytics-translation.md)。修复 `next-script.tsx` 丢弃 `data-*` 与内联脚本导致 Umami 归零、修复 `mtran.ts` `translate()` 参数倒置与 HTML 清洗/分块对齐、修复 `next-intl.tsx` 语言切换与富文本 `{count}` 插值、补齐未知路由 `404` 与 `/manifest.webmanifest`、移除重复安全头并对齐 `HandleSummarize` 错误文案。配套在 `ai-base` 修复总结服务的 Gemma 主模型与已退役 Cloudflare 降级模型。

## 2026-12-17 减少新闻复核读盘和图片探测内存峰值

- [feat/ecs-memory-pressure](https://github.com/ljh12138164/rss-site/pulls?q=head%3Afeat%2Fecs-memory-pressure) → `master`，见[开发记录](docs/development/ecs-memory-pressure.md)。复核索引和图片探测已通过本地验证。待审，发布后对比周期性读盘、内存压力和图片延迟。

## 2026-12-15 恢复 MTran 本地翻译并修复流式异常

- [feat/restore-mtran-translation](https://github.com/ljh12138164/rss-site/pulls?q=head%3Afeat%2Frestore-mtran-translation) → master。回退 PR #175 外部 LLM 翻译（避免 Mac 模型并发抢占与网关 503），恢复容器内 `mtranserver@4.0.33` 与 `mtran-data` 卷，修复 `getOrStartArticleStream` 流式失败触发 `unhandledRejection` 的漏洞，并将 `MTran` 调优为本地模型离线直读、7 天引擎常驻、2048 句缓存/分句阈值与关闭后处理的最高性能配置。见[开发记录](docs/development/restore-mtran-translation.md)。

## 2026-12-14 缓存命中与回源负载优化

- [feat/cache-and-origin-load-opt](https://github.com/ljh12138164/rss-site/pulls?q=head%3Afeat%2Fcache-and-origin-load-opt) → master。将 `imgproxy` 恢复 2 并发并缩短下载超时至 5s，同时缓存文章 `410` 响应以减少无效回源；Cloudflare 侧已关闭海外 Rocket Loader 并补齐边缘缓存。见[开发记录](docs/development/cache-and-origin-load-opt.md)。

## 2026-12-13 新闻文章 Markdown

- [feat/detail-markdown](https://github.com/ljh12138164/rss-site/pulls?q=head%3Afeat%2Fdetail-markdown) → master。两种 Markdown 访问方式已完成本地验证，待审阅发布。发布前核对 Cloudflare 绕过规则，发布后复核公网响应，见[开发记录](docs/development/detail-markdown.md)。

## 2026-12-13 新闻事件线程资源控制

- [开发记录](docs/development/news-worker-resources.md)。验证后台内存、数据库连接、错误诊断与连续超时恢复，保持页面和 SEO 不变。

## 2026-12-13 新闻事件负载

- [开发记录](docs/development/news-event-load.md)。隔离两分钟任务，验证精确排名、服务延迟和发布镜像。

## 2026-12-13 首次点击与首屏脚本

- [PR #170](https://github.com/ljh12138164/rss-site/pull/170) 已完成本地无悬停点击、图标和按需脚本验证。待审阅合并后在同一公网线路复测网络与首条内容可见时间，见[验证记录](docs/development/sidebar-content-speed.md)。

## 2026-12-13 文章详情首屏

- [PR #170](https://github.com/ljh12138164/rss-site/pull/170) 一并降低六个频道的详情渲染开销。待合并后抽查线上正文与 canonical，见[详情验证记录](docs/development/article-render-cost.md)。

## 2026-12-13 侧栏切换与服务器请求量

- [feat/sidebar-content-speed](https://github.com/ljh12138164/rss-site/pulls?q=head%3Afeat%2Fsidebar-content-speed) → master。目标为缩短内容等待并减少后台请求。待审阅，发布后在公网按[验证记录](docs/development/sidebar-content-speed.md)复测。

## 2026-12-12 频道切换与列表请求

- [feat/channel-navigation](https://github.com/ljh12138164/rss-site/pulls?q=head%3Afeat%2Fchannel-navigation) → master。待审阅合并，发布后复测六个频道的切换与滚动加载。见[开发记录](docs/development/channel-navigation.md)。

## 2026-12-12 侧栏备案入口

- [feat/sidebar-icp](https://github.com/ljh12138164/rss-site/pulls?q=head%3Afeat%2Fsidebar-icp) → master。侧栏和移动菜单改用主站备案链接，待审阅发布。见[开发记录](docs/development/sidebar-icp.md)。

## 2026-12-12 新闻站发布包流式解压

- [feat/stream-release-bundle](https://github.com/ljh12138164/rss-site/pulls?q=head%3Afeat%2Fstream-release-bundle) → master。本地验证通过，待 CI 和审阅。见[开发记录](docs/development/stream-release-bundle.md)与[下一轮发布验收](docs/roadmaps/stream-release-bundle.md)。

## 2026-12-12 新闻站抓取稳定性与分片查询优化

- [PR #166](https://github.com/ljh12138164/rss-site/pull/166)，feat/crawl-resilience → master，已合并。按[验收清单](docs/roadmaps/crawl-resilience.md)核对生产发布。见[开发记录](docs/development/crawl-resilience.md)。

## 2026-12-12 ECS 读盘减负

- [PR #165](https://github.com/ljh12138164/rss-site/pull/165)（feat/reduce-ecs-io → master）已提交。向量缺失检查改为每批 512 条、跨批续跑，错峰调度并降低图片和探针开销。本地类型、测试和数据库验证通过。待 CI 与审阅后低峰发布，按[验收清单](docs/roadmaps/reduce-ecs-io.md)复核积压、换页和健康接口。见[开发记录](docs/development/reduce-ecs-io.md)。

## 2026-12-11 修复全频道向量化写入超时、收紧 60 天窗口并协同优化全站 SEO/GEO

- 分支 `feat/fix-search-embeddings-timeout`，目标 `master`（基于 `origin/master` `4beca9b`），见 [开发记录](docs/development/fix-search-embeddings-timeout.md)。针对生产库 `statement_timeout` 超时与 1.68 GB 小内存 ECS 边界，已完成：`042` 迁移补充队头覆盖索引与 `article_embedding_worker_lease` 租约锁；将向量计算与保留窗口收紧至 60 天、upsert 拆分为 8 条/事务并放宽局部事务超时至 30s；微调 `compose.yaml` Postgres 至 `96MB` `shared_buffers` / `384m` 上限；同 PR 同步完成全站 SEO/GEO 优化（将跨站链接文本从 `OpenPick` 更新为 `软架 SoftRack` / `SoftRack`，在 [seo.ts](apps/web/lib/seo.ts) 增加半角标题宽度截断与摘要规整，并重构首页及 `/ai`、`/technology`、`/games`、`/finance`、`/news`、`/social`、`/daily`、`/github`、`/leaderboard`、`/skills`、`/about` 元数据）。

## 2026-12-10 全频道文章向量化底座（pgvector）

- 分支 `feat/all-channel-embeddings`，目标 `master`（基于 `origin/master` `daf93c2`），见 [开发记录](docs/development/all-channel-embeddings.md) 与 [PR #163](https://github.com/ljh12138164/rss-site/pull/163)。已为 PostgreSQL 18 镜像集成 `pgvector v0.8.7`、新增 `041-article-search-embeddings.sql` 迁移（`private.article_embeddings` `halfvec(1024)` + HNSW 索引、`private.news_event_excerpt` 执行授权与任务白名单）及 `/cron/maintenance/search-embeddings`（每 2 分钟从新到旧补齐全频道向量、复用 `news` 磁盘向量缓存）。本地 `pnpm lint`、`pnpm check-types`、`pnpm test`（`9 + 131 + 296` passed / `25` skipped）、Web 生产构建、`test-release-packaging.py`（`8/8`）及 Docker PG18 迁移重放冒烟均已通过；已验证，PR 待审。

## 2026-12-09 全站 UI 视觉重塑与 GSAP 动效编排

- 分支 `feat/editorial-ui-gsap-redesign`，目标 `master`（基于 `origin/master` `57b7ab1`），见 [开发记录](docs/development/editorial-ui-gsap-redesign.md)。新增 `gsap` 依赖并实现统一动效编排 [editorial-motion.tsx](apps/web/components/editorial-motion.tsx)（首屏错峰、`ScrollTrigger` 滚动显现与阅读顶部进度条，严格尊重 `prefers-reduced-motion`）；按 `design-taste-frontend` 与 `impeccable/distill` 原则二次收敛 [globals.css](apps/web/app/globals.css) 中性画布/发丝线对比体系与 `--radius: 0.5rem` 尺度，移除卡片顶部彩色渐变条、聚光灯、3D 倾角、氛围洗光与桌面端重复频道胶囊栏，将首页热点排行与“各频道最新”重构为统一发丝线网格/列表面板并收敛阅读页与 AI 摘要卡片视觉细节。最终 `pnpm lint`（`437` 文件、`0` 错误）、`pnpm check-types`（`3/3`）、`pnpm test`（`9 + 131 + 286` passed / `25` skipped）、Web 生产构建（`13/13` 静态页）与 `1440px` 亮/暗主题首页浏览器复核均已完成，对应 PR [#162](https://github.com/ljh12138164/rss-site/pull/162)。

## 2026-12-09 将新闻向量索引表转为 LOGGED 并批量恢复磁盘缓存

- 分支 `fix/logged-vectors-and-bulk-repair`，目标 `master`（基于 `391e4b4`），见 [开发记录](docs/development/logged-vectors-and-bulk-repair.md)。新增迁移 `040-logged-news-event-vectors.sql` 将 `private.news_event_vectors` 转为 `LOGGED` 防止崩溃恢复清空；在 `processNewsEventBatch()` 中新增 `repairCachedVectors()`，在进入 8 槽模型处理循环前以 500 条/批从本地磁盘缓存批量写回缺失索引。本地 `pnpm lint`（`435` 文件）、`pnpm check-types`（`3/3`）、`pnpm test`（`425` passed / `25` skipped）、Web 构建及 `render-cron-sql.mjs` 均已通过，待提交并开 PR。

## 2026-12-09 修复新闻事件批处理尾部超时与摘要 JSON 格式错误

- 分支 `fix/news-event-timeouts`，目标 `master`（基于 `38d624e`），见 [开发记录](docs/development/news-event-timeouts.md)。排查 Mac 上 Arize Phoenix 与 `bifrost` 日志确认：继续保留 `qwen3.5-9b` 模型，修复 `processNewsEventBatch()` 在 90 秒批次末尾剩余 `<25s` 时仍强行领取任务并截断超时的缺陷（单条改为固定 `60s` 超时），同时为 `summarizeNews` / `decideNews` 补充 `response_format` JSON 约束与 `max_tokens: 420`。本地 `pnpm lint`（`435` 文件）、`pnpm check-types`（`3/3`）、`pnpm test`（`424` passed / `25` skipped，含 `news-event-processing.test.ts` `3/3`）及 Web 生产构建均已通过，待提交并开 PR。

## 2026-12-07 统一 120 天清理周期、修复清理缺陷与服务器减负

- 分支 `feat/unify-retention-and-server-relief`，目标 `master`（基于 `6015c90`），见 [PR #157](https://github.com/ljh12138164/rss-site/pull/157)。全站统一 120 天清理窗口（`retention` 调至每 2 小时 `30 1-23/2 * * *`），批量清理通过 `app.retention_cleanup = 'on'` 跳过逐篇 `publication_outbox` 风暴与非索引墓碑并合并刷新列表/Sitemap；修复 `ai_events.auto_article_id` 外键遗漏、失活 `hot_items` / `skill_details` / `content_tombstones`（180 天）与死信 `publication_outbox` 清理；新闻事件处理改用 `private.news_event_worker_lease` 租约锁（移除 90 秒长事务）与 120 天向量滑窗 + `failures < 8` 熔断，`drainPublicationOutbox()` 改在事务外执行 HTTP 推送，并将 `IMGPROXY_CONCURRENCY` 调为 `2`。见[开发记录](docs/development/unify-retention-and-server-relief.md)。
- 本地 `pnpm lint`、`pnpm check-types`、`pnpm test`（412 passed）、Web 生产构建、`render-cron-sql.mjs`、`test-postgres-backup.py`（7/7）及本地 Docker PostgreSQL 18 + Redis 7.4 迁移重放与数据库测试全数通过；待审阅 PR 并经 CI 完成 `test-release-packaging.py` 与 `verify-release-runtime` 验收后合并发布。

## 2026-12-06 RSSHub 抓取降频

- 分支 `feat/rsshub-nine-hour-cadence`，目标 `master`，[站点 PR](https://github.com/ljh12138164/rss-site/pulls?q=is%3Apr+head%3Afeat%2Frsshub-nine-hour-cadence)。63 个使用 Vercel RSSHub 的任务调整到每 9 小时采集，已通过本地 PostgreSQL 跨午夜验证。合并后由 ECS 发布应用。见[开发记录](docs/development/rsshub-nine-hour-cadence.md)。

## 2026-12-04 新闻事件时间线自动发布

- 分支 `feat/automatic-news-timelines`，目标 `master`，[PR #153](https://github.com/ljh12138164/rss-site/pull/153)。移除人工审核，原定时任务自动回放已有候选并发布新进展。本地验收通过，待合并发布。见[开发记录](docs/development/automatic-news-timelines.md)。

## 2026-12-04 新抓取新闻自动摘要

- 分支 `feat/news-auto-summaries`，目标 `master`，[PR #152](https://github.com/ljh12138164/rss-site/pull/152)。摘要和时间线共用原定时任务与模型服务，读缓存保留 7 天。本地验收通过，待合并后由既有发布流程应用迁移并启动。见[开发记录](docs/development/news-auto-summaries.md)。

## 2026-12-04 新闻站 SEO 修复

- 分支 `feat/rss-seo-fixes`，目标 `master`，[站点 PR #151](https://github.com/ljh12138164/rss-site/pull/151)。已重新提交 Google Sitemap，已清除 `/news/events` 的旧 CDN 缓存并确认线上 200。模型上游修复见 [RSSHub PR #12](https://github.com/ljh12138164/RSSHub/pull/12)，本地验证四个问题模型均返回 200。发布后验收固定分片、收录资格、归档和模型详情。见 [开发记录](docs/development/rss-seo-fixes.md)。

## 2026-12-03 新闻事件全量分析

- 分支 `feat/news-event-timelines`，目标 `master`，见 [PR #148](https://github.com/ljh12138164/rss-site/pull/148)。首次发布将新闻区全部存量入队，之后继续处理新增或修订稿。交付与验收见[开发记录](docs/development/news-event-timelines.md)。合并后查看后台分析进度、模型重试和待审事件。
- ECS 的 PostgreSQL 备份已切换为保留一份，现有快照 `20261203T100234Z-78d465f325b0` 已下载解密并核对 SHA-256。每天北京时间 03:00 继续执行。

## 2026-12-02 Video Games Chronicle

- 分支 `feat/vgc-source`，目标 `master`，见 [分支 PR](https://github.com/ljh12138164/rss-site/pulls?q=is%3Apr+head%3Afeat%2Fvgc-source)。VGC 使用自建 RSSHub 的 `/videogameschronicle/latest` 接入游戏分区，10 篇真实样本通过采集与阅读验证，详见 [接入记录](docs/development/vgc-source.md)。合并后由生产发布门禁试抓并激活。

## 2026-12-01 Liquid AI Blog

- 分支 `feat/liquidai-source`，目标 `master`。自建主实例已发布上游合入的 Liquid AI 路由，站点接入 AI 分区并修复 4 MiB 正文引发的 PostgreSQL 索引验收中断。详见 [接入记录](docs/development/liquidai-source.md)与[分支 PR](https://github.com/ljh12138164/rss-site/pulls?q=is%3Apr+head%3Afeat%2Fliquidai-source)。

## 2026-12-01 腾讯混元 Research

- 分支 `feat/hunyuan-source`，目标 `master`，见 [分支 PR](https://github.com/ljh12138164/rss-site/pulls?q=is%3Apr+head%3Afeat%2Fhunyuan-source)。配套 RSSHub 功能分支 `feat/tencent-hunyuan-research` 从上游 master 开发，已部署自建主实例 `6ef11a326d`，中英文 15/13 篇线上正文通过正式采集与阅读清洗。图表改用 JSON5 避免 Serverless raw-transfer 大缓冲区错误；400 项本地站点测试、构建和 RSSHub CI 通过，未创建上游 PR，无接受的范围外后续项。详见 [开发记录](docs/development/hunyuan-source.md)。下一步用户审核合并站点 PR，发布工作流完成 ECS 生产迁移、试抓与增量激活，再复核公开来源页和部署日志。

## 2026-11-30 Ai2 Research

- 分支 `feat/allenai-source`，目标 `master`。AI 分区通过 `/allenai/blog` 抓取官方文章，20 篇真实样本通过入库前检查和正文渲染。合并发布后由生产门禁验证并激活。详见 [接入记录](docs/development/allenai-source.md)和[分支 PR](https://github.com/ljh12138164/rss-site/pulls?q=is%3Apr+head%3Afeat%2Fallenai-source)。

## 2026-11-29 放宽文章正文上限

- 分支 `feat/article-body-limit`，目标 `master`。单篇正文从 512 KiB 放宽至 4 MiB，抓取、后台编辑、阅读页和业务 PostgreSQL 已对齐。详见 [正文体积上限](docs/development/article-body-limit.md)与[分支 PR](https://github.com/ljh12138164/rss-site/pulls?q=is%3Apr+head%3Afeat%2Farticle-body-limit)。

## 2026-11-28 LMSYS Org Blog

- 分支 `feat/lmsys-source`，目标 `master`，基于 Hugging Face PR #139 的提交继续扩充共享来源约束。AI 分区通过已上线的 `/lmsys/blog` 抓取，20 篇真实样本均通过入库前检查和正文渲染。合并发布后由生产门禁验证并激活。详见 [接入记录](docs/development/lmsys-source.md)和[分支 PR](https://github.com/ljh12138164/rss-site/pulls?q=is%3Apr+head%3Afeat%2Flmsys-source)。

## 2026-11-28 Hugging Face Blog

- 分支 `feat/huggingface-source`，目标 `master`。AI 分区通过现有 `/huggingface/blog` 接入，真实样本验证了 14 篇正文和 32 张站内可渲染的正文图片。合并发布后由生产门禁验证并激活任务。详见 [接入记录](docs/development/huggingface-source.md)和[分支 PR](https://github.com/ljh12138164/rss-site/pulls?q=is%3Apr+head%3Afeat%2Fhuggingface-source)。

## 2026-11-28 B 站视频阅读页

- 分支 `feat/bilibili-video-reader`，目标 `master`。官方播放器、空简介和原视频回退已实现并通过本地验收。详见 [B 站视频阅读页](docs/development/bilibili-video-reader.md)。

## 2026-11-28 SEO/GEO 全栈优化与日报分享工具

- **分支与文档**：基于 `origin/master`（`85c018f`）创建 `feat/seo-geo-optimization`，详见 [开发文档](docs/development/seo-geo-optimization.md)；同步通过 Cloudflare API 确认 `ljhboard.cn` 为 Free 套餐（Bot Fight Mode 与 AI Crawl Control 均未阻断爬虫，Markdown for Agents 需付费已跳过）。无衍生 roadmap。
- **改动**：从 Sitemap 移出 `/news/*` 与 `/finance/*`（不改站内详情页），补齐 `/leaderboard` 与 `/leaderboard/[slug]` 的 Sitemap 与推送放行；首页日报条目改为链接 `/daily/<reportDate>#<storyId>` 并移除隐藏 `FAQPage`、补全 `software.ljhboard.cn` 至 `sameAs`；为 11 个无参数公开动态路由补齐 `Cache-Control` 边缘缓存头并新增 `/rss.xml` 301 重定向；为 `/leaderboard`（含可见动态 FAQ）、`/leaderboard/[slug]`、`/daily`、`/daily/[date]`、`/skills/[...skillId]` 补齐 JSON-LD 与完整 Metadata；新增 `/feeds/daily.xml` 与 `<head>` RSS 自动发现；`/llms.txt` 与 `/llms-full.txt` 改为动态汇总全量信源；细化 `robots.txt` 并接入可选 `BAIDU_PUSH_TOKEN` 高价值路径百度推送；新增 PWA `/manifest.webmanifest`；补齐侧栏站群互链、单模型页 Token Paper 入口与日报「复制早报 / Canvas 分享图」工具。
- **验证**：`biome check apps packages server shared`（`374` 文件）、`pnpm check-types`（`3/3` 包）、`pnpm test`（`@rss-site/signals` `9/9`、`@rss-site/api` `131/131`、`@rss-site/web` `241 passed | 24 skipped`）与 `pnpm --filter @rss-site/web build`（`12/12` 静态页 + `early-hints` + `sw.js`）全部通过。

## 2026-11-28 虎扑主帖与精选回复

- 分支 feat/hupu-thread-reader。详见 [开发文档](docs/development/hupu-thread-reader.md)。已提交 [PR #136](https://github.com/ljh12138164/rss-site/pull/136)，目标 master。下一步合并后发布配套 RSSHub 并复测虎扑重新采集。

## 2026-11-28 AI 分区首页查询的行数估算

- **分支与文档**：`feat/ai-home-preview-query` 基于 `master`（`6434fdf`），见 [AI 分区首页查询的行数估算](docs/development/ai-home-preview-query.md)。
- **目标**：补充来源与分区的依赖统计，让 PostgreSQL 准确估算 AI 文章候选行数。本地迁移、重复回放、恢复定义与六分区结果对照均通过，AI 已改用发布时间索引。已提交 [PR #135](https://github.com/ljh12138164/rss-site/pull/135)，目标 `master`。下一步合并发布后复测生产执行计划。

## 2026-11-27 首页分区预览索引

- **分支与文档**：`feat/home-preview-published-index` 基于合并日报优化后的 `master`（`3f436a4`），见 [首页分区预览索引](docs/development/home-preview-published-index.md)。
- **目标**：已新增 `(section, published_at DESC NULLS LAST, id)` 索引。约 8.5 万条模拟文章通过迁移重放与结果一致性验证。新闻和社交已改用新索引直接取前三条。已提交 [PR #134](https://github.com/ljh12138164/rss-site/pull/134)，目标 `master`。下一步在发布验证中复核整批迁移，合并发布后复测生产执行计划。

## 2026-11-27 日报日期切换性能

- **分支与文档**：`feat/daily-navigation-performance` 基于已同步的 `origin/master`（`d038471`），见 [日报日期切换性能](docs/development/daily-navigation-performance.md)。
- **改动**：切换期间以现有顶部进度条反馈，日期页启用 300 秒按需 ISR，日报内部链接改为交互时请求预取。
- **验证**：生产 Redis 有效。本地 395 项测试（含 PostgreSQL、Redis）、三包类型与 Web 生产构建通过。1440px 和 390px 的 Chromium 慢网切换均保留原日报，日期页验证 ISR 命中和 404。四个主导航入口的公网、浏览器和 ECS 样本见开发文档。
- **交付**：[PR #133](https://github.com/ljh12138164/rss-site/pull/133) 目标 `master`。已完成本地评审，无阻塞项。合并发布后复测公网缓存与日期切换。

## 2026-11-27 拦截 Linux Chrome/155 隐身爬虫并替换页面面包屑自动预取

- **分支与文档**：基于 `origin/master`（`37872e2`）创建 `feat/hover-prefetch-breadcrumbs`，配套开发文档见 [hover-prefetch-breadcrumbs.md](docs/development/hover-prefetch-breadcrumbs.md)；同步通过 Cloudflare MCP 在 `ljhboard.cn` 自定义规则集新增第 `5/5` 条 `managed_challenge` 规则（`4a5aba77d51e45aeafb9eec167353580`），拦截 `news.ljhboard.cn` 的 Linux `Chrome/155.0.0.0` 非认证爬虫（上线 90 秒内即命中 22 次美国住宅代理/Oracle 机房抓取）；无衍生 roadmap。
- **改动**：将 [article-reader.tsx](apps/web/components/article-reader.tsx)（3 级面包屑与同源相关文章）、[section-layout.tsx](apps/web/components/section-layout.tsx)（来源页 2 级面包屑）、[source-navigation.tsx](apps/web/components/source-navigation.tsx)（「全部」与全部来源切换标签）、[ai/events/[slug]/page.tsx](apps/web/app/ai/events/%5Bslug%5D/page.tsx)、[skills/[...skillId]/page.tsx](apps/web/app/skills/%5B...skillId%5D/page.tsx) 与 [model-detail-view.tsx](apps/web/components/leaderboard/model-detail-view.tsx) 中的全部默认 `<Link>` 替换为 [HoverPrefetchLink](apps/web/components/hover-prefetch-link.tsx)，消除 `OAI-SearchBot` 等渲染爬虫在文章页与来源页触发的剩余面包屑 `?_rsc=` 预取；在 [hover-prefetch-link.test.tsx](apps/web/components/hover-prefetch-link.test.tsx) 补充 `SourceNavigation` 零自动预取与悬停/聚焦按需预取测试。
- **验证**：`pnpm lint`（`409` 文件）、`pnpm check-types`（`3/3` 包）、`pnpm test`（`@rss-site/signals` `9/9`、`@rss-site/api` `131/131`、`@rss-site/web` `230 passed | 24 skipped`）与 `pnpm --filter @rss-site/web build`（`13/13` 静态页 + `early-hints` + `sw.js`）全部通过。

## 2026-11-27 Web 性能优化、`imgproxy` WebP 缩略图压缩、安全头与首页缓存闭环

- **分支与文档**：基于 `origin/master`（`9f7f9e9`）创建 `feat/web-perf-imgproxy-and-security`，配套开发文档见 [web-perf-imgproxy-and-security.md](docs/development/web-perf-imgproxy-and-security.md)；先通过 Cloudflare API 清理全账号 Web Analytics 自动注入（`ljhboard.cn` `c1cce350c83e4acc8a927394a5651495`，复查剩余 `0` 站）；无衍生 roadmap。
- **改动**：移除 [google-scripts.tsx](apps/web/components/google-scripts.tsx) 百度统计；在 [compose.yaml](compose.yaml)、[.github/workflows/ci-deploy.yml](.github/workflows/ci-deploy.yml) 与 [deploy-rss-site](deploy/server/deploy-rss-site) 接入内网离线打包的 `darthsim/imgproxy:v4.0.25`（`mem_limit: 192m`、禁用私网/回环），新增签名代理 [image-proxy.ts](apps/web/lib/image-proxy.ts) 与 [/api/img](apps/web/app/api/img/route.ts)（HMAC-SHA256、`320x200` 白名单、强制 WebP 与长效 CDN 缓存），由服务端数据层注入 `thumbnailUrl` 并在 [cover-image.tsx](apps/web/components/cover-image.tsx) 保留失败回退原图与动态按需加载 [cover-image-lightbox.tsx](apps/web/components/cover-image-lightbox.tsx)（同步让 [generate-early-hints.mjs](apps/web/scripts/generate-early-hints.mjs) 跳过 `.yarl__` CSS）；在 [revalidate-paths.ts](apps/web/lib/revalidate-paths.ts)、[hono-app.ts](apps/web/lib/hono-app.ts) 与 [hot-ranking.ts](apps/web/lib/hot-ranking.ts) 补齐日报与热榜更新时的 `revalidatePath('/')` + Cloudflare `purge_cache`；在 [next.config.ts](apps/web/next.config.ts) 补齐首页去 `no-store` 恢复 bfcache、`poweredByHeader: false`、HSTS/COOP/CSP 安全头并在 [apps/web/package.json](apps/web/package.json) 补充现代 `browserslist`。
- **验证**：`biome check`（`409` 文件）、`check-types`（`3/3`）、`pnpm test`（`@rss-site/signals` `9/9`、`@rss-site/api` `131/131`、`@rss-site/web` `229 passed | 24 skipped`）、`next build`（`13/13` + `early-hints` 仅含主样式）、`test-release-packaging.py`（`8/8`）、`test-postgres-backup.py`（`7/7`）与真实 standalone `server.js` 响应头实测全部通过。

## 2026-11-27 修复 `article_has_indexable_content` 正则误判与 `ai / openai` 伪空正文/超限问题

- **分支与文档**：基于 `origin/master`（`34c09cc`）创建 `feat/fix-indexable-regex-and-openai-content`，配套开发文档见 [fix-indexable-regex-and-openai-content.md](docs/development/fix-indexable-regex-and-openai-content.md)，并更新路线图 [empty-article-content-audit.md](docs/roadmaps/empty-article-content-audit.md)；同伴 `RSSHub` 基于 `upstream/master`（`256d4ff365`）创建 `fix/openai-news-and-developers-blog`（准备双语上游 PR 文案，待同步部署 `RSSHub` 实例）。
- **数据库正则与存量重算**：在 [baseline.sql](deploy/postgres/baseline.sql) 与幂等迁移 [025-fix-article-indexability-regex.sql](deploy/postgres/migrations/025-fix-article-indexability-regex.sql) 中修复 PostgreSQL POSIX ARE 下 `<a\y[^>]*>.*?</a\s*>` 与 `<(script|style|iframe|textarea|audio)\y[^>]*>.*?</\1\s*>` 前段贪婪匹配导致的跨标签吞没（改为无反向引用的非贪婪独立模式并在 `meaningful` 行过滤补充 `Share` 占位），通过 `private.maintenance_state` 仅首次触发针对 `not is_indexable` 含标签/链接、`hot_items` 与小体积含 `Share` 记录的 `UPDATE` 重算（避开 ~`7.3` 万条正常历史长文解压并保持 `content_updated_at` 不变）；同步更新 [article_indexability.test.sql](supabase/tests/article_indexability.test.sql) 与新增 PostgreSQL 18 集成测试 [article-indexability.database.test.ts](apps/web/lib/article-indexability.database.test.ts)。
- **OpenAI 解析与清洗链路**：在 `RSSHub` [common.tsx](../RSSHub/lib/routes/openai/common.tsx) 与 [description.tsx](../RSSHub/lib/routes/openai/templates/description.tsx) 清除 `[data-article-hero-actions]` 分享按钮及越界祖先节点，仅剔除 `Keep reading` 尾栏（保留正文与 `Footnotes`），为无文字视频演示页通过 JSX 模板输出封面+导语+视频直链（缓存键 `v3`）；在 [developers-blog.ts](../RSSHub/lib/routes/openai/developers-blog.ts) 解包 `<astro-island>` 与 `<pre span>` 将 `760 KB` 超限工程博文压至 `~157 KB`（缓存键 `v2`）；在 `rss-site` [openai-content.ts](shared/openai-content.ts) 同步加装 `openai.com` 分享栏剥离与 `developers.openai.com` 代码块压缩防线，并补齐 [article-content.test.ts](apps/web/lib/article-content.test.ts) 与 [feed.test.ts](server/api/src/ingestion/feed.test.ts) 单测。
- **验证**：生产 PostgreSQL 18 只读基准实测 `2,436` 条在榜恢复 `62` 条误伤全文（`24` 源）、仅剔除 `4` 条 `Share` 演示页（`0` 误杀）；`RSSHub` `oxfmt`/`oxlint` CI 规则（`0` 错 `0` 警）/`tsc`/`lizard` 与实测 `/openai/news?limit=30&limit=100`、`/openai/developers/blog?limit=30`、`/zh-Hans?limit=100`、`/openai/research?limit=10` 全数 `200`（`0` `Share`/`NULL`，《Time awareness》`156,519 B` / `113,214` 字），`rss-site` 全仓 `lint`、`check-types`、`test`、`build` 与脚本单测通过（CI 跑 `postgres:18-alpine` 与上线后再做生产复验）。

## 2026-11-27 优化导航栏按需预取与恢复来源页运行时 ISR 缓存

- **分支与文档**：基于 `origin/master`（`57451e9`）创建 `feat/optimize-nav-prefetch-and-source-isr`，配套开发文档见 [optimize-nav-prefetch-and-source-isr.md](docs/development/optimize-nav-prefetch-and-source-isr.md)；无衍生 roadmap。
- **改动**：新增 [hover-prefetch-link.tsx](apps/web/components/hover-prefetch-link.tsx)（默认 `prefetch={false}`，仅在 `onMouseEnter` / `onFocus` 时对非当前激活页按需调用 `router.prefetch(href)` 并去重），并将 [site-header.tsx](apps/web/components/site-header.tsx) 全部侧栏/顶栏/底部导航链接替换为其实现，消除无头爬虫每次访问放大 17 次 `?_rsc=` 回源的问题；将 6 个频道的 `/[section]/[source]/page.tsx`（`ai`、`technology`、`news`、`social`、`finance`、`games`）由 `force-dynamic` 恢复为 `dynamic = 'force-static'` + `generateStaticParams() { return [] }`（保留原 `revalidate` `7200`/`21600` 与 `dynamicParams = true`），重新接入 Next.js 按需 ISR 与 Cloudflare 边缘缓存及既有 `revalidatePath` + `purge_cache` 失效链路；新增单测 [hover-prefetch-link.test.tsx](apps/web/components/hover-prefetch-link.test.tsx) 与 [source-isr-config.test.ts](apps/web/app/source-isr-config.test.ts)。
- **验证**：`pnpm lint`（`404` 文件）、`pnpm check-types`（`3/3` 包）、`pnpm test`（`@rss-site/signals` `9/9`、`@rss-site/api` `130/130`、`@rss-site/web` `222 passed | 22 skipped`）与 `pnpm --filter @rss-site/web build`（`13/13` 静态页 + `early-hints` + `sw.js`，6 个来源路由均输出 `○` 按需 ISR）全部通过。

## 2026-11-26 修复 Proxy 规范化 301 重定向相对 Location 导致的 HTTP 500

- **分支与文档**：基于 `origin/master`（`e53fef0`）创建 `fix/proxy-redirect-url`，配套开发文档见 [proxy-redirect-url.md](docs/development/proxy-redirect-url.md)；无衍生 roadmap。
- **改动**：将 [proxy.ts](apps/web/proxy.ts) 中文章 slug 规范化 301 重定向改为 `NextResponse.redirect(new URL(location, request.url), { status: 301, headers: { 'Cache-Control': 'public, max-age=86400, s-maxage=86400' } })`，消除 Next.js 16 `adapter.js` 对相对 `Location` 执行 `new NextURL()` 抛出的 `ERR_INVALID_URL`（21 字节 500），并由适配器对同源重定向自动输出相对 `Location`；同步更新 [proxy.test.ts](apps/web/proxy.test.ts)。
- **验证**：`biome check`（`363` 文件）、`pnpm check-types`（`3/3` 包）、`pnpm test`（`@rss-site/signals` `9/9`、`@rss-site/api` `130/130`、`@rss-site/web` `218 passed | 22 skipped`）、`pnpm --filter @rss-site/web build`（`137/137` 静态页）及真实 `next start` 生产服务超长/三重编码 slug 端到端 `301` 验证（对外相对 `Location` + `s-maxage=86400`、零 `ERR_INVALID_URL`）全部通过。

## 2026-11-26 知乎热榜问答详情页阅读体验优化

- **分支与文档**：基于 `origin/master`（`457e6a4`）创建 `feat/zhihu-qa-reader`，配套开发文档见 [zhihu-qa-reader.md](docs/development/zhihu-qa-reader.md)，关联线上空正文治理路线图 [empty-article-content-audit.md](docs/roadmaps/empty-article-content-audit.md)；同步随本分支提交移除外部 Codex 审查要求的规范文档更新（`AGENTS.md`、`.agents/skills/develop-with-pr/SKILL.md`、`docs/research/rsshub-route-candidates-and-workflow.md`）。
- **改动**：仅针对 `source === 'zhihu'` 详情页新增 [zhihu-qa.ts](apps/web/lib/zhihu-qa.ts) 与 [zhihu-qa-body.tsx](apps/web/components/zhihu-qa-body.tsx)，并在 [article-reader.tsx](apps/web/components/article-reader.tsx)、[article-translation.tsx](apps/web/components/article-translation.tsx)、[globals.css](apps/web/app/globals.css) 及 `apps/web/messages/{zh-CN,en}.json` 中接入：隐藏固定占位作者 `"用户"`、过滤 `[图片]`/`[N 张图片]` 占位背景、清理空标题与首尾空段落、将回答内部 `h2–h5` 降级为 `h3–h6` 以匹配答主 `<h2>` 与文章目录层级，并展示“问题背景”与带赞同数徽章、原回答直链的“精选高赞回答”列表；无结构化回答的历史条目自动回退原正文渲染。
- **验证**：`biome check`（`363` 文件）、`pnpm check-types`（`3/3` 包）、`pnpm test`（`@rss-site/signals` `9/9`、`@rss-site/api` `130/130`、`@rss-site/web` `218 passed | 22 skipped`）、`pnpm --filter @rss-site/web build`（`137/137` 静态页）及桌面深色/浅色/无背景过滤与移动端 `390px` 真实浏览器截图验收全部通过。

## 2026-11-26 界面国际化迁移至 next-intl

- **分支与文档**：基于 `origin/master`（`bbd0e86`）创建 `feat/migrate-next-intl`，配套开发记录见 [migrate-next-intl.md](docs/development/migrate-next-intl.md)；无衍生 roadmap。
- **改动**：引入 `next-intl@^4.16.2`，在 [next.config.ts](apps/web/next.config.ts) 接入 `createNextIntlPlugin('./i18n/request.ts')` 并新增静态 [i18n/request.ts](apps/web/i18n/request.ts) 与 [global.d.ts](apps/web/global.d.ts)（保留全部 137 个静态/ISR 页与既有 URL/缓存）；用结构化双语 JSON 词典 [messages/zh-CN.json](apps/web/messages/zh-CN.json) 与 [messages/en.json](apps/web/messages/en.json)（各 602 个语义 Key，涵盖全部 7 个分区与 126 个信号源）彻底替代并删除旧手写 `apps/web/lib/site-messages.ts`；重写 [site-language.tsx](apps/web/components/site-language.tsx) 基于 `NextIntlClientProvider`、`useTranslations`、`useFormatter` 与 `useLocale` 并完成全站 66 个页面/组件迁移；新增 [site-i18n.test.tsx](apps/web/lib/site-i18n.test.tsx) 校验词典对齐、ICU 占位符与全量信源覆盖。
- **验证**：`pnpm lint`（`561` 文件 `0` 错误）、`pnpm check-types`（`3/3` 包）、`pnpm test`（`@rss-site/signals` `9/9`、`@rss-site/api` `130/130`、`@rss-site/web` `212 passed | 22 skipped`）与 `pnpm --filter @rss-site/web build`（`137/137` 静态页 + `early-hints` + `sw.js`）全部通过。

## 2026-11-26 规范化文章 Slug 编码长度并消除多重编码死循环

- **分支与文档**：基于 `origin/master`（`240b587`）创建 `feat/normalize-article-slugs`，配套记录见 [normalize-article-slugs.md](docs/development/normalize-article-slugs.md)；无衍生 roadmap。
- **改动**：在 [article-route.ts](apps/web/lib/article-route.ts) 中将 `createReadableSlug` 增加 UTF-8 百分号编码字节上限（前缀 ≤ `160` B、完整 slug ≤ `198` B，消除 Next.js `ENAMETOOLONG`），新增 `normalizeArticleSlugSegment`；在 [proxy.ts](apps/web/proxy.ts) 对 `%25` 多重编码与历史超长单次编码文章 URL 在查库前返回相对 `Location` 的 `301`（`s-maxage=86400`），超 20 层或畸形编码直接返回 `404` + `noindex`；同步补齐 [article-route.test.ts](apps/web/lib/article-route.test.ts) 与 [proxy.test.ts](apps/web/proxy.test.ts)（新增 6 项单测）。
- **验证**：`pnpm lint`（`393` 文件）、`pnpm check-types`（`3/3` 包）、`pnpm test`（`@rss-site/signals` `9/9`、`@rss-site/api` `130/130`、`@rss-site/web` `209 passed | 22 skipped`）与 `pnpm --filter @rss-site/web build`（`137/137` 静态页 + early-hints + `sw.js`）全部通过。

## 2026-11-26 禁止合规爬虫抓取历史分页路由

- **分支与文档**：基于 `origin/master`（`b5fa7f4`）创建 `feat/disallow-archive-crawling`，配套开发记录见 [disallow-archive-crawling.md](docs/development/disallow-archive-crawling.md)；无衍生代码 roadmap。
- **改动**：在 [robots.ts](apps/web/app/robots.ts) 禁止 `/archive` 与 `/ai/events/archive`；在 [archive/page.tsx](apps/web/app/archive/%5Bsection%5D/%5B%5B...source%5D%5D/page.tsx) 与 [ai/events/archive/page.tsx](apps/web/app/ai/events/archive/page.tsx) 输出 `robots: { index: false, follow: false }`；在 [next.config.ts](apps/web/next.config.ts) 为 `/archive/:path*` 与 `/ai/events/archive` 添加 `X-Robots-Tag: noindex, nofollow`；在 [home-article-list.tsx](apps/web/components/home-article-list.tsx)、[event-timeline.tsx](apps/web/components/event-timeline.tsx) 与分页“下一页”链接添加 `rel="nofollow"`；新增单测 [robots.test.ts](apps/web/app/robots.test.ts)。
- **验证**：`pnpm lint`（`393` 文件）、`pnpm check-types`（`3/3` 包）、`pnpm test`（`@rss-site/signals` `9/9`、`@rss-site/api` `130/130`、`@rss-site/web` `203 passed | 22 skipped`）与 `pnpm --filter @rss-site/web build`（`137/137` 静态页 + early-hints + `sw.js`）全部通过。

## 2026-11-26 科技分区接入 Supabase Blog

- **分支与上游**：基于 `master`（`e0b214a`）创建 `feat/supabase-source`，在 `technology` 分区（`41 -> 42`，全站 `125 -> 126`）接入 `supabase`（自建 `RSSHub` `/supabase/blog`，`feat/supabase-blog` @ `645db354f3`，已 cherry-pick 至自建 `master` @ `0651d708fc` 并上线 `https://rss.ljhboard.cn/supabase/blog` 返回 `200`），详见 [开发记录](docs/development/supabase-source.md)。
- **图标、国际化、迁移与调度**：在 [source-icon.tsx](apps/web/components/source-icon.tsx) 接入 `SiSupabase`，并在 [site-messages.ts](apps/web/lib/site-messages.ts) 补齐来源描述英文翻译；新增 [024-supabase-source.sql](deploy/postgres/migrations/024-supabase-source.sql)（将 [023-restofworld-semafor-sources.sql](deploy/postgres/migrations/023-restofworld-semafor-sources.sql) 置为 `-- Superseded`），同步更新 [baseline.sql](deploy/postgres/baseline.sql)、[business-jobs.json](deploy/server/business-jobs.json)（`129` 项）与 [verify-release-runtime](deploy/server/verify-release-runtime)（含 `'supabase'` 重放夹具，`129` / `131`）。
- **验证**：公网 `https://rss.ljhboard.cn/supabase/blog` 实测 `fetchSignalFeed` + `ingestSignal` + `renderArticleContent` `15/15` 入库与渲染有效、`0` 坏图、最大正文 `12,949 B`（[证据文件](docs/development/evidence/supabase-20261126.json)）。

## 2026-11-26 中英文界面与 AI 摘要

- 从 `origin/master` 的 `bbe36d9` 开始，在 `feat/site-localization` 接入浏览器语言并保留既有页面缓存
- ai-base 使用 `feat/summary-localization` 支持英语推理与分语言缓存，发布顺序为 ai-base、rss-site
- 两仓 PR 已提交至 `master`，待按依赖顺序合并发布。先处理 [ai-base #23](https://github.com/ljh12138164/ai-base/pull/23)，再处理 [rss-site #121](https://github.com/ljh12138164/rss-site/pull/121)
- 交付记录见 [中英文界面与 AI 摘要](docs/development/site-localization.md)

## 2026-11-26 新闻分区接入 Rest of World 与 Semafor

- **分支与来源**：基于 `master`（`c714de7`）创建 `feat/news-restofworld-semafor`，在 `news` 分区（`8 -> 10`，全站 `123 -> 125`）接入 `restofworld`（自建 `RSSHub` `/restofworld/latest`，`master` `@ fa159ab56a` 已上线 `https://rss.ljhboard.cn/restofworld/latest` 返回 `200`）与 `semafor`（官网 `<content:encoded>` 全文直转 Cloudflare Worker `https://feeds.ljhboard.cn/semafor`），详见 [开发记录](docs/development/news-restofworld-semafor.md)。
- **图标、Worker、迁移与调度**：新增并压缩 [restofworld.webp](apps/web/public/source-icons/restofworld.webp)（`4,682 B`）与 [semafor.webp](apps/web/public/source-icons/semafor.webp)（`2,850 B`）至 [source-icon.tsx](apps/web/components/source-icon.tsx)；更新 [deploy/feed-relay/index.ts](deploy/feed-relay/index.ts) 与单测 [feed-relay.test.ts](server/api/src/ingestion/feed-relay.test.ts)；新增 [023-restofworld-semafor-sources.sql](deploy/postgres/migrations/023-restofworld-semafor-sources.sql)（将 `022-sherwood-source.sql` 置为 `-- Superseded`）、更新 [baseline.sql](deploy/postgres/baseline.sql)、[business-jobs.json](deploy/server/business-jobs.json)（`128` 项）及 [verify-release-runtime](deploy/server/verify-release-runtime)（含 `restofworld` / `semafor` 重放夹具，`128` / `130`）。
- **验证与部署提醒**：本地真实 `ingestSignal` + `relay.fetch` + `renderArticleContent` 实测 `restofworld` `12/12`、`semafor` `20/20` 全数有效（[证据文件](docs/development/evidence/news-restofworld-semafor-20261126.json)）；`deploy/feed-relay` 需手动 `wrangler deploy` 上线 `/semafor`，发布时 `sync-business-cron --activate-unverified` 会自动先激活 `restofworld`。

## 2026-11-25 Sherwood News 财经全文来源接入与生产上线

- **分支与发布**：[PR #118](https://github.com/ljh12138164/rss-site/pull/118) 已合入 `master`（`ff14530`），在 `finance` 分区注册 `sherwood`（双路由合并 `/sherwood/news?limit=20` + `/sherwood/snacks?limit=10`，`itemLimit: 30`、`cronSchedule: '23 5,11,17,23 * * *'`），配套记录见 [Sherwood News 全文来源接入](docs/development/sherwood-source.md)；自建 `RSSHub` 已将 `feat/sherwood` cherry-pick 至 `master`（`4b2494df50`）完成 Vercel 部署，上游 PR 已提交 [`DIYgod/RSSHub#24027`](https://github.com/DIYgod/RSSHub/pull/24027)（`9d63848970` 修复 Knip 冗余导出后 `Lint`/`oxlint`/`CodeFactor` 全绿）。
- **图标、迁移与调度**：从官网抓取 `180x180` 标志图标并压缩转为 [sherwood.webp](apps/web/public/source-icons/sherwood.webp)（`3,464 B`）注册到 [source-icon.tsx](apps/web/components/source-icon.tsx)；新增 [022-sherwood-source.sql](deploy/postgres/migrations/022-sherwood-source.sql) 与 [baseline.sql](deploy/postgres/baseline.sql) 四表 CHECK 约束，更新 [business-jobs.json](deploy/server/business-jobs.json)（`126` 项任务）与 [verify-release-runtime](deploy/server/verify-release-runtime)（`126` / `128`），全站信号源更新为 `123` 路。
- **验证与生产结果**：本地真实 `ingestSignal` + `renderArticleContent` 实测 `30/30` 有效、`0` 坏图（[证据文件](docs/development/evidence/sherwood-local-20261125.json)）；线上 `https://rss.ljhboard.cn/sherwood/snacks?limit=1`（`200`、`15,987 B`）与 `/sherwood/news?limit=1`（`200`、`24,135 B`）正常，部署流水线 `#45538179899` 自动验证激活 `1` 项新任务（`signal-ingest-sherwood`）并完成 `listPrewarm` `128/128`，公开页 `https://news.ljhboard.cn/finance/sherwood`（`200`、`204,046 B`）与 `/finance`（`200`）已正常展示。

## 2026-11-25 新闻、社交、财经与游戏分区 20 路原生直连源接入

- **分支与策略**：基于最新 `master`（`b0f3f32`）创建 `feat/direct-section-feeds`，严格只接入零消耗 `rss` / `rss1` Vercel `RSSHub` 实例的官方原生全文直连来源（`feedUrl`），见 [20 路原生直连开发记录](docs/development/direct-section-feeds.md)。
- **新增来源（20 路）**：`news` `6 -> 8`（`propublica`、`grist`）、`social` `6 -> 12`（`ifanr`、`appinn`、`solidot`、`lifehacker`、`torrentfreak`、`daring-fireball`）、`finance` `5 -> 12`（`fortune`、`dl-news`、`marginal-revolution`、`ritholtz`、`abnormal-returns`、`of-dollars-and-data`、`unchained`）、`games` `13 -> 18`（`aftermath`、`ars-gaming`、`rpgfan`、`playstation-lifestyle`、`overkill`）；全站信号源增至 `122` 路。
- **迁移、图标与调度**：新增 [021-direct-section-feeds.sql](deploy/postgres/migrations/021-direct-section-feeds.sql)（覆盖 [020-chrome-source.sql](deploy/postgres/migrations/020-chrome-source.sql)）与 [baseline.sql](deploy/postgres/baseline.sql) 四表 CHECK 约束，于 [business-jobs.json](deploy/server/business-jobs.json) `5,11,17,23` UTC 空闲分钟补全至 `125` 项业务任务（[verify-release-runtime](deploy/server/verify-release-runtime) `125` / `127`）；顺带补全并校验全站此前缺失的 `59` 路平台图标（升级 `bun`、`torrentfreak`、`rust-blog`、`this-week-in-rust` 等为彩色图标，并将全目录 `53` 份 PNG 压缩为 WebP `632,754 B -> 87,272 B`），[source-icon.tsx](apps/web/components/source-icon.tsx) 实现全站 `122/122` 图标覆盖。
- **验证**：`20` 路来源均已在北京生产 ECS `rss-site-web-1` 实测直连 `200`（`406ms–6,053ms`，剔除超时/`403`/付费截断/断更候选）；真实 `ingestSignal` + `renderArticleContent` 一次验证 `20/20`（`313` 条目全有效、`badImageUrls: 0`，[证据文件](docs/development/evidence/direct-section-feeds-20261125.json)）；全仓 `pnpm lint`（`380` 个文件）、`check-types`（`3/3`）、`vitest`（`334 passed | 22 skipped`）、`build`（`133/133` 静态页）、`render-cron-sql.mjs`、`test-release-packaging.py`（`8/8`）及 `bash -n` 全部通过。

## 2026-11-24 RSS 抓取间隔与实例分流

- `feat/rss-cadence-balance` 将生产信号抓取统一为每 6 小时，并扩展 `rss1` 首选路由至 29 条。[开发记录](docs/development/rss-cadence-balance.md)
- 本地验证和审查问题修复完成。等待合并到 `master`，由发布流程同步 ECS 排程。[PR #116](https://github.com/ljh12138164/rss-site/pull/116)

## 2026-11-24 Chrome for Developers Blog 全文来源接入

- **分支与上游**：`rss-site` 分支 `feat/chrome-source` 基于 `origin/master`（`c963150`），配套开发文档见 [Chrome for Developers Blog 全文来源](docs/development/chrome-source.md)；自建 `RSSHub` 分支 `feat/chrome-developer-blog`（`b5a8f2a87d`，基于 `upstream/master` `0bff31a319`）已 cherry-pick 至 `master` @ `05d98dd64a` 并部署上线 `https://rss.ljhboard.cn/chrome/blog`（Vercel `success`）。
- **接入与迁移**：在 `technology` 分区注册 `chrome`（`name: 'Chrome Developers'`、`code: 'CR'`、`shortName: 'Chrome'`、`itemLimit: 20`、`rsshubPath: '/chrome/blog'`、`cronSchedule: '48 4,16 * * *'`），新增官方多色徽标 [chrome.svg](apps/web/public/source-icons/chrome.svg) 并注册至 [source-icon.tsx](apps/web/components/source-icon.tsx)，新增迁移 [020-chrome-source.sql](deploy/postgres/migrations/020-chrome-source.sql)（覆盖 [019-native-tech-feeds.sql](deploy/postgres/migrations/019-native-tech-feeds.sql)）并同步 [baseline.sql](deploy/postgres/baseline.sql)、[business-jobs.json](deploy/server/business-jobs.json)（`105` 项任务）与 [verify-release-runtime](deploy/server/verify-release-runtime)（`105` / `107`），全站更新为 `102` 个信号源。
- **验证**：公网 `https://rss.ljhboard.cn/chrome/blog`（`?limit=1` `16,894` B、默认 `20` 篇 `474,367` B、`?limit=5&format=atom` `137,951` B）均返回 `200`；真实 `parseSignalFeed` + `renderArticleContent` 验证 `20/20`（[证据文件](docs/development/evidence/chrome-local-20261124.json)，`namedAuthors: 17`、`coverImages: 19`、`maxContentHtmlBytes: 46,249`、`badImageUrls: 0`）；全仓 `pnpm lint`（`379` 个文件）、`check-types`（`3/3`）、`vitest`（`331 passed | 22 skipped`）、`build`（`113/113` 静态页）、`render-cron-sql.mjs`、`test-release-packaging.py`（`8/8`）及 `bash -n` 全部通过。

## 2026-11-23 `/nextjs/blog` 上游修复与 RSSHub 交付工作流同步

- **主站 PR 合并基线**：`rss-site` [PR #113](https://github.com/ljh12138164/rss-site/pull/113)（15 路原生全文科技源）已合并至 `master` @ `f4fe025`。
- **RSSHub 上游修复分支**：在 `RSSHub` 基于最新 `upstream/master`（`d75a3fc57a`）创建 `feat/nextjs-blog`（`8d57faea95`，已推送至 `origin/feat/nextjs-blog`）并提交上游 [PR #23992](https://github.com/DIYgod/RSSHub/pull/23992)：改用官方 `https://nextjs.org/feed.xml` + `--article-full-width` 全文抽取、清除暗色模式重复元素、解包 `/_next/image`、通过 JSX 模板把 `[role="progressbar"]` 性能基准图转为表格并内嵌 SVG 坐标标签与颜色回退、修正 `4x3` 视频尺寸为 `800x600`，同时增加同源校验 + `publicOnly: true` 与单篇失败摘要降级（代码层 `Anti Slop` / `CodeFactor` / `CodeQL` / `Lint` / `oxlint` / `Vitest` / `Docker build` 全绿，待更新 PR 模板双语标题并 Reopen 后触发自动路由测试）。
- **文档同步与踩坑记录**：更新 [docs/research/rsshub-route-candidates-and-workflow.md](docs/research/rsshub-route-candidates-and-workflow.md)，同步 `PR #113` 与 `/nextjs/blog`（`#23992`）状态，修正 CI `oxlint` 配置文件路径为 `oxlint.ci.config.ts`（并补充 `#23986` 禁用的 `Number.isFinite` / `Number.isSafeInteger` / Cheerio `.clone()` 等新规则），并在第 7 步明确记录 `scripts/workflow/test-route/identify.mjs` 对 4 个双语 `##` 标题及检查表的精确匹配红线。

## 2026-11-23 科技专区 15 路原生全文 RSS 接入与上游候选整理

- **分支与文档**：`rss-site` 分支 `feat/native-tech-feeds` 基于 `origin/master`（`fa8928d`），配套开发文档见 [docs/development/native-tech-feeds.md](docs/development/native-tech-feeds.md)，采集证据见 [docs/development/evidence/native-tech-feeds-local-20261123.json](docs/development/evidence/native-tech-feeds-local-20261123.json)。
- **新增直连来源（15 路，全部归入 `technology`）**：`rust-blog`、`go-blog`、`svelte-blog`、`typescript-blog`、`swift-blog`、`kotlin-blog`、`netflix-tech`、`meta-engineering`、`smashing-magazine`、`js-weekly`、`golang-weekly`、`this-week-in-rust`、`krebs-security`、`mit-tech-review`、`ruanyifeng`。以上均已在北京生产 ECS（`i-2ze77shgsxr3nwn6ghra`、`rss-site-web-1`）实地验证可直连返回 `200` 且经全文抽检无截断预览或短时垃圾流，未修改 `deploy/feed-relay/index.ts`。
- **评审淘汰说明**：Codex Review（`[P2]`）与用户确认后已移除 `bytebytego`（实测含 `4/20` 篇付费预览截断 `"Read more"` 条目及课程促销）与 `devto`（`dev.to/feed` 为 6–9 分钟级未过滤全站最新帖、含加密货币广告且官方无 `/top` RSS）。
- **上游调研归档**：更新 [docs/research/rsshub-route-candidates-and-workflow.md](docs/research/rsshub-route-candidates-and-workflow.md)（全站基线更新至 `101` 个信号源 / `104` 项 cron 任务），记录来自 `JackyST0/awesome-rsshub-routes` 且官方原生 Feed 仅提供摘要/缺正文的重点候选（`Supabase`、`Deno`、`Astro`、`Nuxt`、`Chrome Developer`、`Stripe`、`Spotify`、`AIHOT 日报` 等），以及已发现存在缺陷待修复的现有 RSSHub 路由（`/nextjs/blog`、`/deepmind/blog`、`/google/developers/:locale?`、`/meta/ai/blog`）。
- **迁移与调度注意**：`deploy/postgres/migrations/019-native-tech-feeds.sql` 覆盖 `018-together-source.sql` 的 CHECK 约束；新任务在 `deploy/server/business-jobs.json` 中占用 UTC `4,16 * *` 空闲分钟槽 `28–34, 37–38, 41–47`，发布时将由 `sync-business-cron --activate-unverified` 增量验证并逐个激活，待上线后按常规门禁观察各源激活状态。

## 2026-11-22 Together AI Blog 全文来源接入

- **分支与上游**：`rss-site` 分支 `feat/together-source` 基于 `origin/master`（`d126961`）；自建 `RSSHub` 分支 `feat/together-blog`（`52e78a140d`，基于 `upstream/master` `c31bc27991`）已 cherry-pick 至 `master` @ `9c942d4f77` 并部署上线 `https://rss.ljhboard.cn/together/blog`。
- **接入与迁移**：在 `ai` 分区注册 `together`（`name: 'Together AI'`、`code: 'TA'`、`shortName: 'Together'`、`itemLimit: 20`、`rsshubPath: '/together/blog'`、`cronSchedule: '10 0,6,12,18 * * *'`），新增官方三圆图标 [together.svg](apps/web/public/source-icons/together.svg) 并注册至 [source-icon.tsx](apps/web/components/source-icon.tsx)，新增迁移 `018-together-source.sql`（覆盖 `017-apple-ml-source.sql`）并同步 `baseline.sql`、`business-jobs.json`（`89` 项）与 `verify-release-runtime`（`89` / `91`），详情见 [Together AI Blog 全文来源](docs/development/together-source.md)。
- **验证**：公网 `https://rss.ljhboard.cn/together/blog`（`?limit=1`、`default 20`、`?limit=5&format=atom`）全部 HTTP `200`；真实 `ingestSignal` 入库 `20/20`（最大单篇 `54,542` B、`20/20` 独立封面且 `0` 错链，全数通过 `renderArticleContent`）；全仓 `check-types`（`3/3`）、`vitest`（`330 passed | 22 skipped`）、`build`（`97/97` 静态页）、`render-cron-sql.mjs`、`test-release-packaging.py`（`8/8`）及 `bash -n` 全部通过。

## 2026-11-21 The Decoder 采集公开全文

- 分支 `feat/the-decoder-free-articles` 基于 `origin/master` 的 `6d3ecae`。使用 RSSHub 通用过滤参数从 60 篇候选中筛选带正文 HTML 的条目，由站点按原顺序取前 30 篇。[开发记录](docs/development/the-decoder-free-articles.md)
- 线上 Feed 筛得 49 篇，采集与渲染验证 30 篇均有正文。类型检查和测试通过，代码审查没有阻塞项。[PR #110](https://github.com/ljh12138164/rss-site/pull/110) 提交至 `master`，合并上线后由正常调度刷新公开列表。

## 2026-11-21 Apple Machine Learning Research 全文来源接入

- **分支与上游**：`rss-site` 分支 `feat/apple-ml-source` 基于 `origin/master`（`6dceba7`）；自建 `RSSHub` 分支 `feat/apple-ml-research`（`473976be15`，基于 `upstream/master` `2eb5724294`）已 cherry-pick 至 `master` @ `57cd7adafd` 并部署上线 `https://rss.ljhboard.cn/apple/ml-research`。
- **接入与迁移**：在 `ai` 分区注册 `apple-ml`（`name: 'Apple ML'`、`code: 'AM'`、`itemLimit: 20`、`rsshubPath: '/apple/ml-research'`、`cronSchedule: '5 0,6,12,18 * * *'`），复用 `react-icons/si` `SiApple` 图标，在 [article-content.ts](apps/web/lib/article-content.ts)、[globals.css](apps/web/app/globals.css) 与 [feed.ts](server/api/src/ingestion/feed.ts) 支持安全 MathML 渲染并过滤 KaTeX `<annotation>` / `.katex-html` 冗余文本，新增迁移 `017-apple-ml-source.sql`（覆盖 `016-sierra-source.sql`）并同步 `baseline.sql`、`business-jobs.json`（`88` 项）与 `verify-release-runtime`（`88` / `90`），详情见 [Apple Machine Learning Research 全文来源](docs/development/apple-ml-source.md)。
- **验证**：公网 `https://rss.ljhboard.cn/apple/ml-research`（`?limit=1`、`default 20`、`/highlights?limit=1`、`/research?limit=1`）全部 HTTP `200`；真实 `ingestSignal` 入库 `20/20`（最大单篇 `31,230` B，`14/14` MathML 公式完整保留且全数通过 `renderArticleContent`）；全仓 `check-types`（`3/3`）、`vitest`（`330 passed | 22 skipped`）、`build`（`96/96` 静态页）、`render-cron-sql.mjs`、`test-release-packaging.py`（`8/8`）及 `bash -n` 全部通过。

## 2026-11-21 清理 AWS 博客作者页脚与封面提取链路

- **分支、PR 与文档**：`feat/clean-aws-blog-content`（基于 `master` `4ae962f`），已开启 [PR #107](https://github.com/ljh12138164/rss-site/pull/107)，详情见 [清理 AWS 博客作者页脚与封面提取链路](docs/development/clean-aws-blog-content.md)；无阻塞项或衍生 roadmap。
- **`rss-site` 修复**：在 [shared/openai-content.ts](shared/openai-content.ts) 的 `cleanFeedArticleHtml` 增加 `cleanAwsBlogContent`，剥离 `aws.amazon.com/.../blogs/` 文章末尾的 `blog-author-box` `<footer>` 及其前置/孤立 `About the author(s)` / `About Author(s)` / `Author Bio(s)` 标题（含 `<strong>` 内联标签）、`<hr>` 与空白段落；在 [server/api/src/ingestion/feed.ts](server/api/src/ingestion/feed.ts) 基于清洗后正文提取封面并过滤已被移除的作者头像 `<enclosure>`；补齐 [feed.test.ts](server/api/src/ingestion/feed.test.ts)（`2` 项）与 [article-content.test.ts](apps/web/lib/article-content.test.ts)（`8` 项）；同步在 [AGENTS.md](AGENTS.md) 与 [develop-with-pr/SKILL.md](.agents/skills/develop-with-pr/SKILL.md) 固化单轮 `gpt-6.2-sol` Codex review 与强制输出中英文双语上游 PR 文案规范。
- **`RSSHub` 同步修复**：`feat/amazon-blogs`（@ `4f989466a9`，基于 `upstream/master` `b8dbcf0c08`）合并为单文件 `lib/routes/amazon/blogs.tsx` 并已同步至自建 `master`，完成两轮 `gpt-6.2-sol` Codex review 闭环修复（有图缺作者框时仍以 `publicOnly: true` 并发抓页补全合著者、保留 `video/mp4` / `audio/mpeg` `<enclosure>`、规范空白并优先显式作者消除重复、在提取正文首图前清理各类作者栏同时保留后续 `References` / `Related resources` / 脚注）。
- **验证**：实测 8 个 AWS 分类 HTTP `200`（`0` 页脚、`0` 头像误抓封面），四组真实 XML 输入 `parseSignalFeed` + `renderArticleContent`（`ml`、`sec`、`storage`、`cc` 均 `20/20`、零页脚残留、零头像封面）；随后重新运行全仓 `pnpm lint`、`pnpm check-types`、`pnpm test` 与 `pnpm build` 完成最终门禁验证。

## 2026-11-20 修复北京 ECS 4 个未激活来源的采集链路

- 通过 `alibabacloud-workbench-cli` 核查北京 ECS（`i-2ze77shgsxr3nwn6ghra`）`private.business_cron_jobs`（`83/87` 已激活），确认 `aws-ml`、`import-ai`、`dwarkesh`、`chinatalk` 因直连域名遭遇 DNS 污染持续 `ECONNREFUSED`/超时而未激活。
- 基于 `upstream/master`（`79a6bed886`）切出独立 `RSSHub` 分支 `feat/amazon-blogs`（`1f86843ede`）新增 `/amazon/blogs/:category?`（通过 `build:docs`、`oxfmt`、`oxlint --type-aware`、`eslint`、`typecheck`、`lizard -C 10`、`RSSHub-docs` 构建与 `codex review`），并 cherry-pick 至自建 `master`（`67971cd6c5`）部署上线 `https://rss.ljhboard.cn/amazon/blogs/machine-learning`。
- 在 `rss-site` 分支 `feat/fix-ecs-unverified-feeds`（基于 `origin/master` `3aafdbf`）将 `chinatalk`（`/substack/subscribe/chinatalk`）、`aws-ml`（`/amazon/blogs/machine-learning`）、`import-ai`（`/substack/subscribe/importai`）、`dwarkesh`（`/substack/subscribe/dwarkesh`）由直连 `feedUrl` 切换至 `rsshubPath`，保留原 Cron 清单与迁移约束不变，详情见 [修复北京 ECS 4 个未激活来源的采集链路](docs/development/fix-ecs-unverified-feeds.md)。
- 在 ECS `rss-site-web-1` 容器内实测 4 条新 RSSHub URL 全部返回 HTTP `200`（`20` 条/源），本地 `ingestSignal` + `renderArticleContent` 全部通过（[证据文件](docs/development/evidence/fix-ecs-unverified-feeds-local-20261120.json)）。

## 2026-11-20 Sierra Blog 全文来源接入

- `rss-site` 分支 `feat/sierra-source` 基于 `origin/master`（`517d17f`）；自建 `RSSHub` 分支 `feat/sierra-blog`（`f07a8fd4ae`，基于上游 `decd2375d0`）已 cherry-pick 至 `master` @ `8e0c31ccb2` 并在 `https://rss.ljhboard.cn/sierra/blog` 上线。
- 在 `ai` 分区注册 `sierra`（`itemLimit: 20`、`cronSchedule: '0 0,6,12,18 * * *'`），新增官网矢量图标 `apps/web/public/source-icons/sierra.svg`、迁移 `016-sierra-source.sql`（覆盖 `015-elevenlabs-source.sql`）并同步 `baseline.sql`、`business-jobs.json`（`87` 项任务）与 `verify-release-runtime`（`87` / `89`），详情见 [Sierra Blog 全文来源](docs/development/sierra-source.md)。
- 公网 `https://rss.ljhboard.cn/sierra/blog`（`?limit=1`/默认/`?limit=100`）HTTP `200`，真实 `ingestSignal` 入库 `20/20`（最大单篇 `11,580` B，全数通过 `renderArticleContent`），全仓 `biome check`（`374` 文件）、`check-types`（`3/3`）、`vitest`（`324 passed | 22 skipped`）、`build`（`95/95` 页）、`render-cron-sql.mjs`、`test-release-packaging.py`（`8/8`）及 `bash -n` 全部通过。

## 2026-11-20 ElevenLabs Blog 全文来源接入

- `rss-site` 的 `feat/elevenlabs-source` 基于 `6d0e4fc`。RSSHub 的 `feat/elevenlabs-blog` 基于上游 `fd1051c4c8`。
- 官方 Feed 发现条目，RSSHub 补正文和媒体，AI 分区沿用既有采集及 PostgreSQL 自动门禁。验收见 [ElevenLabs Blog 全文来源](docs/development/elevenlabs-source.md)。
- 自建 RSSHub 的 `master` @ `d09520a4b5` 已在 Vercel 上线，公开 Feed 的 50 篇全量、默认 20 篇站点采集通过。本地全仓测试、类型和构建通过。
- [PR #104](https://github.com/ljh12138164/rss-site/pull/104) 提交至 `master`。站点合并后核对 ECS 自动试抓、Cron 和来源页。

## 2026-11-19 Modal Blog 全文来源接入

- 分支 `feat/modal-source`，基于 `origin/master` 的 `5537763`。自建 `RSSHub`（`master` @ `90cd7c7b7d`，已合并 `upstream/master` 的 `Temporal` 重构）线上 `https://rss.ljhboard.cn/modal/blog`。
- 在 `ai` 分区接入 `modal`（`itemLimit: 20`、`50 5,11,17,23 * * *`），新增 `014-modal-source.sql`；全站 `82` 个来源、`85` 项业务任务、`87` 项 `cron.job`。范围与证据见 [Modal Blog 全文来源接入](docs/development/modal-source.md)。
- 真实 `ingestSignal` 入库 `20/20`；`biome`、`check-types`、`signals` 测试、`render-cron-sql.mjs`、`bash -n` 通过。
- 下一步：推送并通过 `gh pr create` 创建合入 `master` 的 PR；合并发布后核对自动激活与页面渲染。

## 2026-11-18 候选来源原生 Feed 采集

- 分支 `feat/native-feed-ingestion`，基于 `origin/master` 的 `df22f26`。接入 28 个可直连官方 Feed 的来源，补充 Atom XHTML 解析。
- 29 条官方 Feed 的匿名探测和 507 条采集结果通过本地验证，全仓测试、类型与发布打包检查通过。范围与证据见 [候选来源原生 Feed 采集](docs/development/native-feed-ingestion.md)。
- [PR #101](https://github.com/ljh12138164/rss-site/pull/101) 提交至 `master`。合并发布后核对生产试抓、任务激活与页面渲染。

## 2026-11-18 现有 RSSHub 抓取分流

- 分支 `feat/rsshub-load-balancing`，基于 `origin/master` 的 `31a68d6`。范围和验收见 [现有 RSSHub 抓取分流](docs/development/rsshub-load-balancing.md)。
- 19 条旧路径优先走备用实例，抓取失败回主实例一次。旧路径两端各约 100 次首发请求／天。19 条路径双端公网解析通过，全仓测试与类型检查通过。
- [PR #100](https://github.com/ljh12138164/rss-site/pull/100) 提交至 `master`。合并后由现有发布流程上线。

## 2026-11-18 OpenAI Developers Blog 线上发布与回归验收

- `rss-site` [PR #98](https://github.com/ljh12138164/rss-site/pull/98) 已合并至 `master`（`1f97de9`），[CI 发布 #44252855171](https://github.com/ljh12138164/rss-site/actions/runs/44252855171) 成功完成：`sync-business-cron` 同步 `56` 项任务（`No unverified PostgreSQL Cron jobs to activate`），`listPrewarm` `58/58` 成功，`Deployment healthy: sha-1f97de9c4217215daa7587e6ffedb6ff1a5ee2fc` 与 `Verify public site` 通过。
- ECS 容器 `rss-site-web-1`（`sha-1f97de9`）、`rss-site-postgres-1`（`18.7`、`rss-site-postgres:18-cron-v1`）与 `rss-site-redis-1` 均 healthy，无遗留业务 timer；`private.business_cron_jobs = 56/56` `verified = true`、`cron.job = 58/58` `active = true`（`rss-site-openai` job id `3`，UTC `0 */2 * * *`，近 24 小时 `0` 失败，权限边界均为 `false`）。
- 在 `rss-site-web-1` 容器内通过官方回环命令 `bun server/api/src/setup/cli.mjs --loopback --json --sources openai` 触发验证并返回 `{"verified":["openai"],"failed":[]}`：批次 `0c241b95-c31b-4aed-bc08-fd952fdee90b` 成功混合入库 `30` 条（`hot_items` 排名 `1–30` 含 `openai.com: 20` + `developers.openai.com: 10`，`signal_articles` 中开发者博客 `10/10` `is_indexable = true`、`8,374–46,795` bytes）；`https://news.ljhboard.cn` `/healthz`、`/ai`、`/ai/openai`（新描述与 `30` 条文章链接，含 `OpenClaw`）、3 篇抽样开发者博客详情页（`200` / `index, follow` / `<pre>` 代码块与 `<table>` 表格）、`/feeds/openai.xml`（`10` 条）、`/feeds/ai.xml`（`140` 条）、`/sitemap/*.xml` 与浏览器端渲染检查（`0` 报错）全部通过，非敏感证据归档至 [openai-developers-production-20261118.json](docs/development/evidence/openai-developers-production-20261118.json)。

## 2026-11-18 OpenAI Developers Blog 合并接入（openai）

- 在自建 `RSSHub`（`feat/openai-developers-blog` @ `0f560af02` → `master` @ `41e91be7e`，Vercel Production 部署 `7875810449` 于 `2026-11-18T06:17:07Z` 完成，线上 `https://rss.ljhboard.cn/openai/developers/blog`）上线 `OpenAI Developers Blog` 全文路由（Astro SSR HTML 列表+详情页解析全量 `35` 篇、支持 `:lang?` 如 `zh-Hans`、跳过动态 OG 卡片封面并用 JSX 模板输出代码块/表格/图片全文），通过 `oxfmt`、`oxlint --config=.oxlintrc.ci.json`（`0/0`）、`lizard -C 10`、`eslint`、`typecheck`、`build:docs`、`RSSHub-docs` 浏览器可视化检查与 `codex review`（`gpt-6.1-sol` / `high`，无可执行缺陷）；线上实测 `?limit=1`、`?limit=20`（默认）、`?limit=100`（`35` 篇）与 `/zh-Hans?limit=5` 均返回 HTTP `200`。
- 按**方案 A**在分支 `feat/openai-developers-source` 更新 `@rss-site/signals` 既有的 `openai` 配置（`feeds: ['/openai/news?limit=20', '/openai/developers/blog?limit=20']`、`itemLimit: 30`、`description: '官方新闻与开发者工程博客，英文全文'`），复用现有 `/ai/openai` 入口、`signal-ingest-openai`（`0 */2 * * *`）与 PostgreSQL 约束，无需新增迁移或变更业务 Cron 数量（仍为 `53` 源 / `56` 任务）。
- 基于线上双 Feed 生成真实 `ingestSignal` 合并验证证据 [openai-developers-local-20261118.json](docs/development/evidence/openai-developers-local-20261118.json)（`30/30` 篇入库：`openai.com` `20` 篇 + `developers.openai.com` `10` 篇、`0` 异常图片链接、`maxContentHtmlBytes = 101,046`、`manifestMatchesRegistry: true`）；`pnpm format:check`、`pnpm lint`、`pnpm check-types`、`pnpm test`（`319 passed | 22 skipped`）、`pnpm build`（`64/64` 静态页）、`render-cron-sql.mjs` 与 `test-release-packaging.py`（`8/8`）全部通过，详情见 [openai-developers-source.md](docs/development/openai-developers-source.md)。

## 2026-11-18 vLLM Blog 线上自动激活与回归验收

- `rss-site` [PR #95](https://github.com/ljh12138164/rss-site/pull/95) 已合并至 `master`（`f363b8c`），[CI 发布 #44219484831](https://github.com/ljh12138164/rss-site/actions/runs/44219484831) 成功：`sync-business-cron --activate-unverified` 自动验证并激活 `1` 项 PostgreSQL Cron 任务，`listPrewarm` `58/58` 成功，`Verify public site` 通过。
- ECS 容器 `rss-site-web-1`（`sha-f363b8c`）、`rss-site-postgres-1`（`18.7`、`rss-site-postgres:18-cron-v1`）与 `rss-site-redis-1` 均 healthy，无遗留业务 timer；`private.business_cron_jobs = 56/56` `verified = true`、`cron.job = 58/58` `active = true`（`rss-site-vllm` job id `1260`，UTC `45 5,11,17,23 * * *`，近 24 小时 `0` 失败，权限边界均为 `false`）。
- 线上首抓批次 `31357ca8-05af-4e89-9a05-758f7a60fc9f` 成功入库 `20` 篇全文文章（`hot_items` 排名 `1–20`、`signal_articles` `20/20` `is_indexable = true`、`11,691–70,090` bytes）；`https://news.ljhboard.cn` `/ai`、`/ai/vllm`、`/source-icons/vllm.svg`（`image/svg+xml`）、3 篇抽样详情页、`/feeds/vllm.xml`（`10` 条）、`/feeds/ai.xml`（`140` 条含 `20` 条 `vllm`）、`/sitemap/0.xml` 与浏览器端渲染检查（`0` HTTP/console 错误）全部通过，非敏感证据归档至 [vllm-production-20261118.json](docs/development/evidence/vllm-production-20261118.json)。

## 2026-11-18 vLLM Blog 全文来源接入

- 在自建 `RSSHub`（`feat/vllm-blog` @ `1d4bc5c9b` → `master` @ `693346b62`，线上 `https://rss.ljhboard.cn/vllm/blog`）上线 `vLLM Blog` 全文路由（基于 `https://vllm.ai/blog/rss.xml` 并发补全正文、MathJax 公式、代码块、表格、`<video>` 与交互 `<iframe>` 图表，并跳过动态 `/og?` 文字卡片封面），通过 `oxfmt`、`oxlint --config=.oxlintrc.ci.json`（`0/0`）、`lizard -C 10`、`eslint`、`typecheck`、`build:docs`、`RSSHub-docs` 浏览器可视化验收与 `codex review`（`gpt-6.1-sol` / `high`，无可执行缺陷）。
- 将 `vllm` 接入 `rss-site` 的 `ai` 分区（全站 `53` 个来源、`ai` 分区 `15` 个来源；`cronSchedule: '45 5,11,17,23 * * *'`），新增官方矢量图标 `apps/web/public/source-icons/vllm.svg`、`012-vllm-source.sql`、`baseline.sql`、`business-jobs.json`（`56` 条业务任务）与 `verify-release-runtime` 校验计数（`56` / `58`），并标注 `011-kimi-source.sql` 被覆盖。
- 基于真实 `https://rss.ljhboard.cn/vllm/blog` 生成本地 `ingestSignal` 验证证据 [vllm-local-20261118.json](docs/development/evidence/vllm-local-20261118.json)（`20/20` 篇、`847,644` bytes、`0` 异常图片链接、`maxContentHtmlBytes = 70,090`），`biome check`、`render-cron-sql.mjs`、`test-release-packaging.py`（`8/8`）、`pnpm check-types`、`pnpm test`（`318 passed | 22 skipped`）与 `pnpm build`（`64/64` 静态页）全部通过，详情见 [vllm-source.md](docs/development/vllm-source.md)。

## 2026-11-16 Kimi Research Blog 来源接入

- 在自建 `RSSHub`（`feat/kimi-blog` @ `a6c1a5100` → `master` @ `c8477b403`，线上 `https://rss.ljhboard.cn/kimi/blog`）上线 Kimi 研究博客路由，覆盖 `kimi.com/en/blog/` 站内研究长文（含 Next.js Streaming Suspense 表格/视频与 KaTeX 数学公式）与外链开源模型发布，并通过 `oxfmt`、`oxlint --config=.oxlintrc.ci.json`（`0/0`）、`lizard -C 10`、`eslint`、`typecheck`、`build:docs` 与 3 轮 Codex Review 闭环。
- 将 `kimi` 接入 `rss-site` 的 `ai` 分区（全站 `52` 个来源、`ai` 分区 `14` 个来源；`cronSchedule: '40 5,11,17,23 * * *'`），新增官方图标 `apps/web/public/source-icons/kimi.png`、`011-kimi-source.sql`、`baseline.sql`、`business-jobs.json`（`55` 条业务任务）与 `verify-release-runtime` 校验计数（`55` / `57`），并标注 `010-80lv-source.sql` 被覆盖。
- 基于真实 `https://rss.ljhboard.cn/kimi/blog` 生成本地 `ingestSignal` 验证证据 [kimi-local-20261116.json](docs/development/evidence/kimi-local-20261116.json)（`20/20` 篇、`910,484` bytes、`0` 异常图片链接），详情见 [kimi-source.md](docs/development/kimi-source.md)。

## 2026-11-15 80 Level 线上自动激活与回归验收

- `PR #92`（`08e0f5467ffa1ce18399b7fa5e2aacab98efb151`）合并后，`Verify and deploy news`（[#43699162846](https://github.com/ljh12138164/rss-site/actions/runs/43699162846)）自动执行 `sync-business-cron --activate-unverified` 首次验证并激活 `1` 个未激活 Cron 任务（`signal-ingest-80lv` / `rss-site-80lv`），`listPrewarm` 刷新 `56/56`、`failed: 0`。
- 通过 `alibabacloud-workbench-cli` 只读核验 ECS 生产容器（`postgres 18.7` / `redis` / `web` 均 `healthy`）、`private.business_cron_jobs = 54/54 verified`、`cron.job = 56/56 active`、`ingestion_runs`（`2cd80d38-0c66-41bd-ab72-541a68e9d307`，`30` 条 `succeeded`）、`hot_items`（`30` 条 `1–30`）与 `signal_articles`（`30/30 indexable`）；实测 `https://news.ljhboard.cn` `/games`、`/games/80lv`（`30` 篇）、详情页、`/source-icons/80lv.png`（`192x192`）、`/feeds/80lv.xml`（`10` 条）、`/feeds/games.xml`（`70` 条）与 `/sitemap/0.xml` 均返回 HTTP `200`，浏览器检查无 `4xx/5xx` 或控制台错误，详情见 [80lv-source.md](docs/development/80lv-source.md) 与 [80lv-production-20261115.json](docs/development/evidence/80lv-production-20261115.json)。

## 2026-11-15 80 Level 官方文章全文来源接入

- 将 `80lv`（`80 Level`，`https://80.lv/articles/`）接入 `rss-site` 的 `games` 分区（总计 `51` 个来源、`games` 分区 `7` 个来源），拉取自建 `RSSHub`（`master` @ `dba5a9557`，线上路由 `https://rss.ljhboard.cn/80lv/articles?limit=30`）提供的全文图文内容；新增官方源图标 `apps/web/public/source-icons/80lv.png`，注册 `source-icon.tsx` 与 `apps/web/app/games/page.tsx` 元信息。
- 新增 `deploy/postgres/migrations/010-80lv-source.sql`（同步更新 `deploy/postgres/baseline.sql`，并在 `008-minimax-source.sql` 标明已被 `010-80lv-source.sql` 覆盖），在 `deploy/server/business-jobs.json` 注册 `signal-ingest-80lv`（`35 5,11,17,23 * * *`；业务任务总计 `54` 条）并更新 `deploy/server/verify-release-runtime` 预期计数（`54` / `56`）。
- 基于真实 feed `https://rss.ljhboard.cn/80lv/articles?limit=30` 生成本地 `ingestSignal` 证据 `docs/development/evidence/80lv-local-20261115.json`（`30/30` 全文、`276559` bytes、`0` 异常图片链接），通过 `biome check`、`render-cron-sql.mjs`、`test-release-packaging.py`（`8/8`）、`pnpm check-types`、`pnpm test`（`318 passed | 22 skipped`）与 `pnpm build`（`62/62` 静态页），详情见 `docs/development/80lv-source.md`。

## 2026-11-15 CI 部署未激活 Cron 任务自动试抓与增量激活（方案 A）

- Branch: `feat/auto-activate-unverified-cron`（基于 `origin/master` @ `c1d9274`，沿用原目录未新建 worktree）
- Document: [未激活 Cron 任务自动试抓与增量激活](docs/development/auto-activate-unverified-cron.md)
- Roadmap: none (no accepted follow-ups remaining)
- Objective: 在 ECS 发布链路实现**方案 A**：正常发布保持零额外 HTTP 请求且不改动存量已激活任务；当新增信号源或变更任务路径（`verified = false`）上线并确认 Web/PostgreSQL 健康、解除回滚后，由 `deploy/server/sync-business-cron --activate-unverified` 检查无残留旧定时器、通过容器本地回环调用 `cli.mjs --loopback --json` 触发采集与 `/cron/verify/:source` 核验（含 `/cron/maintenance/*`），仅激活通过验证的子集（`private.activate_verified_business_jobs(jsonb)`），单个新源上游失败时保留为禁用且不回滚健康版本；同步更新 `AGENTS.md`、`README.md`、`deploy/postgres/README.md` 与交付流程文档。
- Verification: changed-file Biome（3 文件 0 错误）、`pnpm check-types`（3/3 包）、`pnpm build`（`@rss-site/api` + `@rss-site/web` 61 路由）、`bun build cli.ts`（3 modules / `33.38 KB`）、`render-cron-sql.mjs`（`336` 行含 `activate_verified_business_jobs`）、`pnpm test`（`@rss-site/signals` 8/8、`@rss-site/api` 118/118 含 `cron.test.ts` 22/22、`@rss-site/web` 192 passed / 22 DB-Redis skipped）、WSL `bash -n` 与 `python3 -B deploy/server/test-release-packaging.py -v`（8/8 OK）均通过；本地无 `shellcheck` 且 Docker Desktop 守护进程未启动，`shellcheck` 与 `verify-release-runtime` 由 GitHub Actions PR CI 执行验证。
- Next: 更新 Graphify 图谱、提交分支改动、推送 `feat/auto-activate-unverified-cron` 并通过 `gh pr create` 创建合入 `master` 的 PR 交用户审阅 CI 与合并。

## 2026-11-15 MiniMax 与 Cohere 生产门禁激活及 RSSHub 规范沉淀

- Branch: `docs/minimax-production-evidence`（基于 `origin/master` @ `93c49fe`，沿用原目录未新建 worktree）
- Document: [MiniMax 全文来源接入](docs/development/minimax-source.md)、[Cohere 全文来源接入](docs/development/cohere-source.md)、[RSSHub 交付流程与避坑清单](docs/research/rsshub-route-candidates-and-workflow.md)
- Objective: 完成 `minimax`（`PR #89`）与 `cohere`（`PR #88`）合入上线后的 ECS 53 项全量门禁验收、生产 PostgreSQL 数据核验、全量 Cron 激活及线上公开路由验证，并将 `#23881`（Cohere）与 `#23882`（MiniMax）暴露的 CI/Review/Workbench 避坑要点写入仓库规则与开发文档。
- Verification: ECS Workbench（`--output json` 单次执行并已关闭全部会话/守护进程）完成 `53/53` 业务任务验证（`49/49` 信号采集与 `/cron/verify/:source` `verified: true` + `4/4` 维护端点 HTTP 200，`failed_count = 0`，[非敏感生产证据](docs/development/evidence/minimax-production-20261115.json)）；`minimax` 入库 `24/24`、`cohere` 入库 `20/20` 均含合法全文与时间；`private.activate_business_jobs` 执行后 `private.business_cron_jobs = 53/53 verified`、`cron.job = 55/55 active`、`failed_cron_runs_24h = 0`、`rss_site_app` 密钥/调度隔离为 `false/false`；公开 `/ai`、`/ai/minimax`、`/ai/cohere`、文章详情页及 `/feeds/{minimax,cohere,ai}.xml` 全部 HTTP 200。
- Next: 推送 `docs/minimax-production-evidence` 并通过 `gh pr create` 创建合入 `master` 的证据与规范更新 PR 交用户审阅合并；同时提示用户可同步 `ljh-project/RSSHub`（`rss1.ljhboard.cn` 备用实例当前仍在 `be81ea575`）。

## 2026-11-15 MiniMax 官方博客与新闻全文来源接入

- Branch: `feat/minimax-source`（基于 `origin/master` @ `ae35a85`，沿用原目录未新建 worktree）
- Document: [MiniMax 全文来源接入](docs/development/minimax-source.md)
- Objective: 在 `ai` 分区接入多 Feed 合并源 `minimax`（`itemLimit: 30`、并行消费自建 RSSHub `https://rss.ljhboard.cn/minimax/blog?limit=20` 与 `/minimax/news?limit=20`、复用 `SiMinimax` 图标），配套 `008-minimax-source.sql`、`baseline.sql` 与未启用 Cron 清单（`53` 项业务任务 / `55` 项 `cron.job`），并同步更新候选路由进度文档。
- Verification: 线上双路由 `ingestSignal` 实测 `24/24` 篇全通过（Blog `15` + News `9`，[非敏感证据](docs/development/evidence/minimax-local-20261115.json)）；5 个改动代码/配置/JSON 文件 Biome 校验 0 错误；`pnpm check-types`（3/3 包）、`pnpm build`（`@rss-site/api` + `@rss-site/web` 61 路由、`early-hints`、`sw.js`）、`render-cron-sql.mjs` 与 Git Bash `bash -n verify-release-runtime` 均通过；`pnpm test` 共 `314 passed | 22 skipped`（`22` 项为需本地 Docker PostgreSQL/Redis 环境的集成测试）。
- Next: 推送 `feat/minimax-source` 并通过 `gh pr create` 创建合入 `master` 的 PR，待合并并部署 ECS 后执行 `POST /cron/signals/minimax` 与生产数据门禁激活。

## 2026-11-14 Cohere 官方博客英文全文来源接入

- Branch: `feat/cohere-source`（基于 `origin/master` @ `32489cc`，沿用原目录未新建 worktree）
- Document: [Cohere 全文来源接入](docs/development/cohere-source.md)
- Objective: 在 `ai` 分区接入 `cohere`（`itemLimit: 20`、消费自建 RSSHub `https://rss.ljhboard.cn/cohere/blog?limit=20`、新增官方三色 `cohere.svg` 图标），配套 `007-cohere-source.sql`、`baseline.sql` 与未启用 Cron 清单（`52` 项业务任务 / `54` 项 `cron.job`），并同步更新候选路由与交付流程文档。
- Verification: 线上路由 `ingestSignal` 实测 `20/20` 篇全通过（[非敏感证据](docs/development/evidence/cohere-local-20261114.json)）；5 个变更/新增代码与 JSON 文件 Biome 校验 0 错误；`pnpm check-types`（3/3 包）、`pnpm build`（60/60 路由 + `early-hints` + `sw.js`）、`render-cron-sql.mjs` 与 `bash -n verify-release-runtime` 均通过；`pnpm test` 共 `314 passed | 22 skipped`（`22` 项为需本地 Docker PostgreSQL/Redis 环境的集成测试）。
- Next: 推送 `feat/cohere-source` 至 `origin` 供发起合入 `master` 的 PR（当前环境未安装 `gh` CLI），待合并并部署 ECS 后执行 `POST /cron/signals/cohere` 与生产数据门禁激活。

## 2026-11-13 品牌图标重设计与全站 UI 组件统一

- Branch: `feat/transit-icon-redesign` (targeting `master` from `9faaba9`)
- Document: [品牌图标重设计、广告清理与全站 UI 细节统一](docs/development/transit-icon-redesign.md)
- Roadmap: none (no accepted follow-ups remaining)
- Objective: 重设计 32×32 午夜蓝搪瓷品牌 SVG 与多尺寸 `favicon.ico`（`?v=2`），移除 Monetag In-Page Push 悬浮广告，建立 `apps/web/components/ui/`（React Aria Components）统一基础控件并迁移全站前台表单/标签/折叠控件，修复 PC 端频道圆点光晕、重复日报入口与子页样式细节。
- Verification: `pnpm check-types` (`3/3` 包通过)、`pnpm --filter @rss-site/web build` (`59/59` 静态页 + early hints + `sw.js`)、`pnpm test` (`@rss-site/signals` 8/8、`@rss-site/api` 114/114、`@rss-site/web` 192 passed / 22 DB-Redis skipped)、`pnpm exec biome check apps/web/app apps/web/components apps/web/public/icon.svg`（150 files 0 errors）、`impeccable detect.mjs` 无新增告警、`1028px` 深浅主题浏览器实测通过。
- Next: 推送 `feat/transit-icon-redesign` 至 `origin` 并通过 `gh pr create` 创建合入 `master` 的 PR（当前环境缺少已认证的 `gh` CLI，待完成 `gh` 安装与 `gh auth login` 后发起 PR）。

## 2026-11-13 午夜搪瓷线网中枢全站 UI 重构

- Branch: `feat/transit-ui-redesign`，基于 `origin/master`（`2aa08b7`），沿用原目录未新建 worktree
- Document: [午夜搪瓷线网中枢全站 UI 重构](docs/development/transit-ui-redesign.md)
- Roadmap: [午夜搪瓷线网中枢全站 UI 重构 roadmap](docs/roadmaps/transit-ui-redesign.md)
- Objective: 全站重构为「午夜搪瓷线网中枢」（深色 `#0B1224` 默认 / 浅色地铁白瓷 `#EEF2F7`、6 条频道线色、`216px` 桌面左线网栏 + 移动端抽屉与 4 项底部导览），统一 `/` 与 `/latest` 实时中枢，精简文案（`/humanizer-zh`）并去除多余描述、无图占位与登录/头像元素，同时修复模型评测榜按名次排序与横向标签栏裁剪问题
- Verification: 全仓 `pnpm lint`（`biome check .`，`352` 文件）、`pnpm --filter @rss-site/web check-types`、`pnpm --filter @rss-site/web build`（`59/59` 静态页面 + early hints + `sw.js`）与 `impeccable.cmd detect --json`（返回 `[]`）全部通过；`pnpm --filter @rss-site/web test` 共 `41 passed | 4 skipped (45)`、`189 passed | 22 skipped (211)`（`22` 项需数据库/Redis 跳过）；已通过 `chrome-devtools-mcp` 在桌面 `1440×900`（深/浅色）及移动 `390×844` 实测页面与抽屉交互，并完成 Standards + Spec 双轴评审
- Next: 推送 `feat/transit-ui-redesign` 至 `origin` 并通过 `gh pr create` 创建合入 `master` 的 PR 交由用户审阅合并

## 2026-11-13 Arm 全文来源接入

- Branch: `feat/arm-source`（PR #82 已合入 `master`），生产回归与验收证据分支 `docs/arm-production-evidence`（基于 `origin/master` `2aa08b7`，沿用原目录未新建 worktree）
- Document: [Arm 全文来源接入](docs/development/arm-source.md)
- Objective: 在 `technology` 分区接入单一合并源 `arm`，并行拉取自建 RSSHub `/arm/news?limit=20` 与 `/arm/blog?limit=20`（`itemLimit: 30`、复用 `SiArm` 图标），配套 `006-arm-source.sql`、`baseline.sql` 与 Cron 调度激活（`51` 项任务 / `53` 项 `cron.job`）
- Verification: PR #82 本地验证通过（[本地非敏感证据](docs/development/evidence/arm-local-20261113.json)）；ECS 生产回归 `47 / 47` 信号源与 `4 / 4` 维护端点均返回 HTTP 200，已激活 `arm`、`groq`、`hot-ranking-log-retention`、`the-decoder`，`business_cron_jobs` `51 / 51`、`cron.job` `53 / 53`（[生产非敏感证据](docs/development/evidence/arm-production-20261113.json)）
- Next: 创建并合并本证据 PR；用户自行依据生成的双语 PR 文案向上游 `DIYgod/RSSHub` 提交 `feat/arm-newsroom` -> `master` PR

## 2026-11-11 热点刷新与模型切换

- 热点每 30 分钟最多启动一轮，配套 ai-base 固定使用 3.1 Flash Lite；日报 3.8 Flash 主用、3.6 Flash 备选
- 文档：[热点刷新间隔与 Gemini 模型](docs/development/hot-ranking-flash-lite.md)
- 下一步：先更新 Gemini 网关白名单，再发布 ai-base 和 rss-site 的 `feat/hot-ranking-flash-lite` → `master`，核对真实生成记录

## 2026-11-11 生成记录读取权限

- 生产已应用 `005`，现有 `rss_site_app` 可读生成记录表，确认 2 条记录可见；临时只读角色已移除
- 将授权和发布验证交付到 `feat/hot-ranking-generation-read-access`；由用户创建并合并目标为 `master` 的 PR，后续发布自动重放授权

## 2026-11-11 热点排行 AI 生成记录

- Branch: `feat/hot-ranking-generation-records`，基于 `af00894`，配套 ai-base 同名分支叠加 PR #19
- Document: [生成记录](docs/development/hot-ranking-generation-records.md)
- Objective: 分析和拆分复核原始结果与问题码写入私有 PostgreSQL 表，复用内部鉴权，留存 7 天，写入故障不阻断排行
- Verification: Web 189 项通过，22 项按环境跳过；类型和改动文件检查通过。构建后的 Agent 经真实内部接口向隔离 PostgreSQL 写入 3 种状态，去重、读权限和过期清理通过
- Next: 用户创建两个目标为 `master` 的 PR；ai-base #19 先合入，rss-site 迁移先发布，随后发布 Agent 并核验生产记录。未部署或写生产库

## 2026-11-09 全部页热点排行

- Branch: feat/home-hot-ranking，基于7311e90，配套ai-base基于3bf42ae；均复用原目录
- Objective: 只替换/latest的今日速览，按近48小时独立来源时间衰减排行，保留分区导览与日报
- Document: [热点排行](docs/development/home-hot-ranking.md)
- Feasibility: 7天5,805篇、尾端48小时1,326篇；需要增量分析缓存及原子快照，不在页面推理
- Verification: 全仓318项通过、12项原有Redis集成跳过；新功能15项含6项真实PostgreSQL18测试通过。类型、Git文件lint、58页生产构建通过；48篇真实材料非发布试算完成，12篇进博会材料不误并、2组跨来源正确归组。1440/390、站内引用、空榜/不可用/延迟通过，修复手机网格占位
- Delivery: 用户本轮明确要求代理创建PR，已通过GitHub API创建 [rss-site #77](https://github.com/ljh12138164/rss-site/pull/77) 和 [ai-base #16](https://github.com/ljh12138164/ai-base/pull/16)，均base master；未合并或部署。样本试算不代表全量冷启动吞吐验证
- CI: ai-base #16已通过；rss-site首次330测试/构建通过，恢复演练因RLS策略引用尚未创建的应用角色而失败。已复现并前移角色创建，补恢复策略/权限断言；同一PostgreSQL18复现转绿。完整状态见#77 Checks
- Next: 确认修复后的完整CI，由用户审阅并合并；先部署ai-base接口，再部署Web和迁移003，等待首次完整统计

## 2026-11-07 事件式日报修复

- Branch: feat/daily-event-digest，基于最新 origin/master a131561，使用原目录
- Objective: 日报按事件总结并引用站内文章，移除空分区；配套排查当天生成失败
- Document: [事件式日报](docs/development/daily-event-digest.md)
- Verification: 全仓299项通过、16项服务集成跳过；类型与lint通过；58页生产构建成功；1440/390、明暗主题、键盘往期/日期导航和锚点无溢出。真实11-07冻结材料在独立Bun进程生成4条且校验通过，未发布
- Delivery: 实现18a1990已推送origin/feat/daily-event-digest，配套ai-base实现341ba80已推送同名分支；无生产部署
- Next: 由用户创建和合并到master的PR；先部署ai-base再Web，之后显式补跑失败报期

## 2026-11-06 The Decoder 生产回归与作者修复

- Branch: feat/fix-rsshub-authors，基于已部署 master 5db97d56；Document: [RSSHub 作者修复](docs/development/fix-rsshub-authors.md)
- Production: PR #74 与发布 42175990869 success；生产手动采集/鉴权数据库核验均 200，30 篇文字、日期、排名、16 图片和 4 视频逐项通过；来源/详情/归档/RSS 均 200
- Finding: 生产作者 0/30，RSSHub 使用 dc:creator；已补回退，修复前回归测试失败，修复后 API 114 项、全仓类型/lint 和实际 Feed 30/30 作者通过
- Next: 推送修复分支，由用户创建并合并 PR；部署后重新采集回填作者，再做完整来源门禁并启用 The Decoder Cron；目前新任务 inactive/unverified，旧 49 Cron active，未改调度

## 2026-11-06 The Decoder 全文来源

- Branch: feat/the-decoder-source，原目录，基于已合入 PostgreSQL Cron 的 origin/master 28c8c090
- Document: [The Decoder](docs/development/the-decoder-source.md)
- Objective: 科技分区接入自建 RSSHub 的英文全文，复用来源页、归档和详情
- State: 注册、默认禁用 Cron 清单与 PostgreSQL 来源约束迁移已实现；全仓 lint/类型和 Web 构建通过；线上 30 篇全文、日期、媒体和解析验证通过；本地来源页 200（http://127.0.0.1:3085/technology/the-decoder，session 72953）
- CI: [42175281206](https://github.com/ljh12138164/rss-site/actions/runs/42175281206) success，代码 9b91561；313 项测试全部通过、0 跳过，真实 PostgreSQL 18 镜像的 SQL 重放、48 项业务默认禁用、权限、实际 HTTP 与逻辑恢复均通过；部署步骤跳过
- Delivery: 分支已推送，[由用户创建和合并 PR](https://github.com/ljh12138164/rss-site/compare/master...feat/the-decoder-source?expand=1)；发布后完成生产数据库和全部来源验收再启用新 Cron，未操作生产或创建 PR

## 2026-11-06 PostgreSQL Cron 自动发布

- Branch: feat/postgres-cron；原目录，继承已交付测试精简和已部署采集修复
- Document: [PostgreSQL Cron](docs/development/postgres-cron.md)
- Objective: 按用户要求以 pg_cron/pg_net 替换 Python/systemd 业务调度，SQL 与计划随 CI/CD 更新
- Delivered: 44 来源与 3 维护全部验收通过，1,053 条；旧业务 Python/systemd 已撤下，47 业务 + 2 内部 Cron 共 49 active，12:00 自然调度及业务入库通过，失败记录 0
- Verification: lint、313 测试、最终 CI 与真实加密异地备份恢复通过；16 业务表及 61,735 篇文章核对，恢复后密钥权限、请求序号恢复通过；[非敏感证据](docs/development/evidence/postgres-cron-20261106.json)
- Next: 按仓库规则由用户从 feat/postgres-cron 创建并合并到 master，CI/CD 自动同步 SQL 与任务清单；[创建 PR](https://github.com/ljh12138164/rss-site/compare/master...feat/postgres-cron?expand=1)

## 2026-11-06 精简测试套件与修复 lint

- Branch: feat/simplify-test-suite；沿用原目录，继承 feat/fix-feed-upstreams
- Document: [测试精简](docs/development/simplify-test-suite.md)
- Objective: 按用户要求删除重复和展示层测试，修复全仓 lint，提交并推送可审阅分支
- Verification: Vitest 634 → 313 项，297 通过、16 项原有服务集成测试跳过；全仓 lint 无错误或警告，类型与差异检查通过；复查无阻塞项或接受的范围外跟进
- Delivery: 本地验证完成；head 为 feat/simplify-test-suite，base 为 feat/fix-feed-upstreams；由用户创建并合并 PR，上游修复合入 master 后可切换 base；未部署

## 2026-11-06 修复采集上游链路

- Branch: feat/fix-feed-upstreams；RSSHub 配套 feat/fix-stcn-antigravity-feeds，均使用原目录
- Document: [采集上游修复](docs/development/fix-feed-upstreams.md)
- 证券时报改为 Next 在 ECS 请求官网列表和正文；Antigravity 修正官网语言入口；Google AI、Simon Willison 使用仅含固定公开目标的 CF 转发器
- Antigravity 生产 dpl_BcKv7pErkoaoN2VLwcCZ1KmiPCpc READY，公开路由 HTTP 200，28 篇中文内容
- CF 已修复 redirect=error 的 Workers 兼容问题，版本 6189d483-91c1-40be-aa3a-e62ef33f9166；生产 Next 真实采集 Google 20、Antigravity 20、STCN 10、Simon 15 条，run/status/hot_items 和内容核验全部通过
- 完整 CI 42146370008 success，包含 PostgreSQL 18 镜像运行验收；镜像 9136314 已部署，Next/PostgreSQL/agent healthy，50/50 列表预热通过
- 2026-11-06 09:59:21 上海时间，44/44 来源全部验收通过，共 1,053 条；两个暂停 timer 已恢复，44 来源加 3 维护共 47 timer active；旧 Supabase Cron=0、队列=0、旧 Worker 已删除
- Delivery: 两个分支已推送；由用户分别创建并合并到 master 的 PR，保证后续常规发布包含本次修复；原迁移观察/旧库清理仍另行保留
- Regression: 实际 systemd 任务复现 STCN 10 秒超时，增加仅一次超时重试；补齐 Turbo 既有数据库变量后修复日报 JSONB 重复序列化。完整 CI 42149942016 的 634 项测试全部通过、0 跳过
- Final online: 代码 b0a0473 已部署，10:29–10:30 四路生产采集/数据库核验全部 200（9+20+20+15，共 64 条）；10:30:55 两个 systemd 实际任务均退出 0。旧 DeepSeek/Google AI 失败 unit 在 10:32 新版复跑均成功，当前业务失败 unit=0，47 timer active，三服务 healthy

## 2026-11-05 修复 PostgreSQL 镜像验收竞态

- Branch: feat/fix-postgres-runtime-readiness，原目录操作
- Document: [验收启动竞态](docs/development/fix-postgres-runtime-readiness.md)
- 镜像验收误判初始化临时 socket 服务器就绪；改为 TCP 探测及明确超时，并在失败时输出 PostgreSQL 日志
- Verification: 完整 CI 41986658759 success，PostgreSQL 18 应用角色镜像验收成功；由用户从 feat/fix-postgres-runtime-readiness 创建并合并到 master 的修复 PR

## 2026-11-05 业务 PostgreSQL 迁移（已切换，观察中）

- Branch: feat/business-postgres-migration，全部修改保留在原 rss-site 目录，不创建其他工作区
- Document: [迁移开发文档](docs/development/business-postgres-migration.md)
- 已完成：Web 原 Data API 查询转 Drizzle SQL；Next 采集/MCP/维护和内部日报接口；ai-base 改为鉴权 HTTP；PostgreSQL 18 导入与真实库行为验证；每小时 Supabase 保活已部署
- Docker: 迁移目标已按用户要求改为 PostgreSQL 18，根 compose.yaml 加入 PostgreSQL，与 Redis 同部署；内部数据库网络、独立应用凭据、外部持久化卷，发布包携带数据库镜像
- Verification: Web 429 项通过、16 跳过，API 165 项、ai-base 94 项，类型与 Web/Nest 构建通过；备份回归 7 项、ECS 调度门禁 8 项通过。用户后续明确要求跳过剩余验证，不再重复测试或镜像演练
- PostgreSQL 18 健康运行，14 张业务表行数一致；真实库验证了普通应用角色、编辑锁、采集事务、日报抢占、失效租约、原子发布和通知
- 用户选定 Supabase 私有 Storage 桶；加密备份脚本和每日北京时间 03:00 timer 已写入仓库。服务器本地加密/解密与独立 PostgreSQL 18 恢复通过，16 张表行数一致，91,040,955 字节、5 个加密分块；此验证不包含 Storage 上传
- Supabase 连接已恢复；私有 Storage 真实上传、下载、解密和独立 PostgreSQL 18 恢复全部通过，16 张表行数一致，快照 20261105T035659Z-ccb5b024f74e。每日备份 timer 已启用，切换后首份备份 20261105T062100Z-b9196791503b 成功
- 密钥已独立保存在本机受保护目录；按用户要求减少变量，备份配置仅含 SUPABASE_STORAGE_KEY，复用现有项目 URL；桶名及 Vercel 项目/团队 ID 固定，不新增变量
- 两个 Linux 镜像已构建并加载到 ECS。旧 Supabase 46 项 Cron 全部 inactive、运行中 0、pg_net 队列 0；Worker 定时任务、域名及预览已关闭，旧 Next 与 agent 已停止。受保护配置已备份到 migration/production-before-cutover
- 最终一致快照已导入（signal_articles 60,239），Compose PostgreSQL 18、Next 和 agent 已切换且健康。用户已要求跳过剩余镜像演练；最新 AGENTS 的生产来源验收门禁仍适用于启用 timer。chatgpt 不因迁移自动开启

- 用户批准暂时暂停 stcn 与 antigravity 定时器，保留来源配置和数据；其余 42/42 个来源验收通过（1,019 条），3 项维护 HTTP 200；45 个 timer 已 active，旧 Worker/Hyperdrive 已删除。完整证据见开发文档，24 小时观察与旧 Supabase 数据清理待完成


## 2026-11-04 日报总结技术方案

- Branch: feat/daily-report，rss-site 已同步 origin/master 42eb353；ai-base 在原目录快进到 origin/master 93bac43
- Objective: 用户已确认文档并要求实施；基于 ai-base 新增持久日报，Gemini 3.8 Flash 主用、GPT-OSS 120B 兜底，北京时间每天 08:00 提交
- Document: [日报总结技术方案](docs/development/daily-report.md)
- Design: ai-base已有常驻runner每30秒检查北京08:00并创建当天唯一任务，冻结材料、生成和恢复，Supabase保存成品，Web展示/daily和/daily/[date]；不新增Worker配置、令牌或公网入口
- Evidence: 两网关已追加 Gemini 3.8 Flash 白名单并部署脱敏诊断；Vercel 真实请求确认 Google 返回503/UNAVAILABLE/capacity，同凭据 Gemma 对照200；详见 ai-base/docs/research/gemini-upstream-503.md
- Editorial: 按用户补充核对 AIHOT cd424b0 的真实提示词和日报编排；文档第8节新增可执行编辑提示词、同事件合并、近期排重、事实写作示例及固定样本对照；AIHOT 日报本身按规则成刊，首版采用每日报内一次编辑调用
- Scope: 两仓均复用原目录feat/daily-report；日报协议、持久runner、双模型、内部调度、页面、发布缓存与sitemap；保留ai-base既有部署脚本改动
- Verification: API164项、Agent80项、Gateway24项、Web403项通过；Web8项Redis测试跳过，Agent4项数据库测试已另在云库通过；新增08:00前后、跨日、启动补跑、关闭开关与入库失败重试测试；两仓协议及fixture一致
- Cloud: 20261104074034与20261104075018两条迁移已应用；云库并发、租约、原子发布、通知上限验证通过；公开日报0条。GPT-OSS完整材料结构通过，仍存在倍率、最高值及相对日期事实错误，未发布草稿
- Online config: Workbench核对线上ai-base93bac43，网关地址与令牌存在；无ECS重启或业务日报部署。CF诊断版本22bc17d5-72a5-413d-b495-19011d7d2e82，Vercel诊断部署dpl_HXPaAEzHcKUPBreYgLWi89PTL3H5
- Delivery: 用户要求PR与截图供审查；桌面截图已保存docs/development/assets/daily-report-desktop.png，开发文档附两仓master...feat/daily-report创建链接。2026-11-04重新运行API181、Web403、Agent76项通过；Gateway24项通过；提交推送当前实现供草稿PR审查，按仓库规则由用户创建/合并
- Build repair: 用户提供Cloudflare日志确认AGENT_SERVICE_TOKEN未设置。撤掉整个Worker日报转发/额外Cron/新增密钥声明，恢复原有Worker配置；类型与dry-run通过。Nest内部调度替代外部触发，未更换任何令牌或重启服务
- Redis: 按用户要求复用REDIS_URL，为最新/日期详情/往期加入300秒缓存；发布先切版本再刷新Next/CDN，失败503由持久通知重试，旧查询受原子版本校验保护，Redis读取故障回源。Web416项、类型、68页生产构建、9个文件Biome通过；本地Redis未启动，12项集成待CI（新增日报4项）
- Next: 推送日报Redis增量至原feat/daily-report；上一提交89c4d69的Cloudflare检查已成功。编辑质量、Bun镜像恢复、发布/CDN整链和自然08:00生产验收仍待完成，自动开关关闭

## 2026-11-03 修正首屏缓存自动过期

- Branch: feat/keep-list-cache-warm，基于 origin/master 152a34d
- Objective: 固定 50 组首屏长期保留；采集定向刷新；服务启动及每 15 分钟补偿刷新
- Evidence: 生产 50 个版本键、0 个数据键，expired_keys=49、evicted_keys=0
- Design/Feasibility: 已复用用户确认范围，无 UI/迁移/Cron 变更；单实例 Node instrumentation 后台维护可行
- Document: [持续缓存修正](docs/development/keep-list-cache-warm.md)
- Implemented: 数据/版本/合法空列表均长期保留，旧键 PERSIST 迁移；部署预热原位替换；Node 启动及每 15 分钟后台补偿，失败有限重试，不重叠
- Verification: 真实 Redis 8 项、维护/门控 9 项、Web 全量 399 项通过；三包类型、67 页构建通过；standalone 无访客恢复缺失键，50 数据键 + 50 版本键全部 TTL=-1，约 1.72 MiB
- Final verification: 全包顺序运行 571 项通过（8+164+399），无跳过；Bun 内部 bundle 与浏览器模块边界检查通过
- Review: 无剩余阻塞项；后台补偿仅刷新 Redis，页面/CDN 仍沿用采集通知/原过期策略；无新增 roadmap
- Next: 用户从 feat/keep-list-cache-warm 创建指向 master 的 PR，经 CI 后合并上线，再验生产长期保留

## 2026-11-03 分类与平台首屏缓存

- Branch: feat/list-first-page-cache，基于已 fetch 的远端默认分支 73d83b0，独立工作树 rss-site-list-cache
- Objective: 全部分类与平台第一页共用 Redis，采集后失效/回填，部署健康检查后主动预热
- Accepted design: 当前对话已确认范围、分页行为及发布顺序，无 UI 变更、迁移或新增 Cron
- Document: [开发与验收](docs/development/list-first-page-cache.md)
- Implemented: 50 组分类/平台/Skills 首屏缓存、版本保护、采集/编辑后的失效回填及页面发布、健康检查后的内部部署预热；无 schema/Cron/UI 变更
- Verification: Web 388 项（含 Redis 7.4 真实集成 6 项）、API 164 项、Signals 8 项，三包类型、67 页生产构建、变更文件 Biome、部署打包/预热失败回滚隔离测试及语法检查通过
- Real-data evidence: 云端公开只读数据预热到临时本地 Redis 50/50 成功，约 1.72 MiB；随后 50 次读取没有新增数据库请求；本地生产模式通知/首屏/分页/HTML 均 HTTP 200
- Review: 客户端依赖边界、旧 SSR 查询晚到和 Turbo 测试环境传递问题均已解决，无未关闭阻塞项或接受的范围外跟进
- Next: 用户已合并上线 master 152a34d；短 TTL 导致数据过期，修正由 feat/keep-list-cache-warm 承接

## 2026-11-02 Accept raw Zhihu Cookie values and enable verified Cron

- Branch: feat/accept-zhihu-cookie-value, based on fetched origin/master 97377e7
- Implemented: bare z_c0 values are prefixed automatically at seed initialization; named and complete Cookie strings remain supported
- Real acceptance: existing raw Worker secret refreshed successfully, canonical Cookie persisted to Vault, Vercel production deployment READY with rss.ljhboard.cn alias, production API returned HTTP 200 / published at 17:16:16 Asia/Shanghai
- RSSHub login check: HTTP 200, code=0; Vault publish_pending=false, candidate and deployment ID cleared
- Verification: 160 API tests including workerd, API types, regenerated bindings and full Worker preview upload passed
- Native daily schedule remains 04:00 Asia/Shanghai; source flag enabled after successful acceptance, effective after branch merge/deployment
- Document: [acceptance and implementation](docs/development/accept-zhihu-cookie-value.md)
- Next: owner creates and merges PR into master; deploy normalized-seed handling and enabled daily Cron, then observe the next scheduled invocation

## 2026-11-02 Zhihu refresh runtime correction

- Branch: feat/fix-zhihu-cookie-refresh, based on fetched origin/master at 551fb75
- Confirmed cause: Workers rejects redirect=error before sending the request; separate configuration issue: Cookie value lacked z_c0= prefix
- Fixed: manual redirects with non-2xx rejection, Cookie validation before identity, and explicit configuration examples
- Evidence: Hyperdrive lock/read/second connection succeeded in authenticated cloud preview; native fetch succeeded while the original helper failed
- Verification: 154 API tests including real workerd redirect regression, API types and full preview bundle passed
- Document: [fix and verification](docs/development/fix-zhihu-cookie-refresh.md)
- Next: owner merges/deploys the fix and updates Cookie format, then complete real refresh/publication acceptance before enabling Cron

## 2026-11-02 Zhihu Cookie refresh via native Worker Cron

- Branch: feat/zhihu-cookie-refresh, based on fetched origin/master at e87ade1
- Objective: daily native Cloudflare scheduled task at 04:00 Asia/Shanghai, shared with authenticated manual maintenance endpoint
- Implemented: two-step refresh, encrypted Vault state and transaction lock, Vercel Production env update/redeployment and subsequent login verification
- Document: [development](docs/development/zhihu-cookie-refresh.md)
- Verification: 146 API tests, all workspace type checks, Worker dry-run and local workerd authentication probe passed
- Automatic execution remains disabled until real account, Vault persistence, deployment and CPU-budget verification; no production mutations made
- Delivery: verified branch pushed to origin/feat/zhihu-cookie-refresh; working tree clean
- Next: owner creates and merges PR into master, then provision Worker secrets and perform manual acceptance before enabling Cron

## 2026-10-30 首次访问加载优化与文章图表（feat/improve-cold-page-loading）

- 当前目标：从 `origin/master`（`3ae04f9`）优先优化冷文章加载，修复掘金历史 Mermaid 源码直出；用户已暂停 TLS 排查。
- 文档：`docs/development/improve-cold-page-loading.md`。用户明确同意新增 Mermaid 渲染依赖，复用现有文章界面，仅含图表时按需加载。
- 线上对照：缓存列表源站 4–11ms，公网曾 32s；问题文章源站/Nginx 约 1.2s 完整返回，公网传输曾超过 140s。当前容器健康、无 OOM，不能认定 ISR 是根因。
- 冷页基线：源站文章 MISS 7.39s/HIT 1.12s；四次串行数据库查询共约 5.54s，并发对照两阶段共约 1.76s（单次测量，受连接复用影响）。
- 已实现两阶段并发查询、共享同来源列表缓存，纳入此前已确认的 Bun `--smol` 移除；Mermaid 按需渲染兼容历史转义，保留严格安全配置、主题切换与失败回退。
- 验证：Web 97 文件 359 项测试、三包类型检查、11 个变更代码文件 Biome、Compose 配置和 diff 检查通过。真实两张流程图的桌面/移动/明暗浏览器检查通过，临时预览路由已移除。
- 构建：生产编译与 TypeScript 通过；既有列表静态预生成受本机访问 Supabase 的连接重置/超时阻断，完整镜像构建和 Linux/Bun 运行须由 PR CI 验证。尚未部署，不将独立查询对照当作修改后整页耗时。
- 交付分支：`feat/improve-cold-page-loading`；无新增 roadmap 跟进项。下一步由用户[创建指向 `master` 的 PR](https://github.com/ljh12138164/rss-site/compare/master...feat/improve-cold-page-loading?expand=1)，待 CI 通过后合并发布。

## 2026-10-30 AI 模型评测排行榜（feat/ai-leaderboard）

- 当前目标：`feat/ai-leaderboard`，基于最新 `origin/master`（`878356b`），实现 1 个独立主页面（`/leaderboard` 及 `/leaderboard/[slug]`）+ 2 处上下文引流入口（全局顶栏与 AI 分区）。
- 需求要点：
  1. 数据接入已部署的 RSSHub 生产路由 `https://rss.ljhboard.cn/aihot/leaderboard?format=json` 及 `/aihot/model/:slug`，配置 4 小时 ISR。
  2. UI 复用 `SkillLeaderboard` 架构（React Aria Components、Tab 维度切换、搜索框、列表/卡片视图切换、`rank-numeral`）。
  3. 文案全面遵循 `humanizer-zh`，使用自然干练的开发者口吻。
  4. 数据库采用 Drizzle ORM 设计 `ai_models`、`ai_model_prices`、`ai_leaderboard_ranks`、`ai_model_evidences`，并在每日 Cron 任务中仅执行对 `last_seen_at < now() - interval '90 days'` 的下架模型级联清理。
- 开发记录：`docs/development/ai-leaderboard.md`。
- 验证完成：Web 93 个测试文件 343 项测试全数通过、API 11 个测试文件 111 项测试通过、两包 TypeScript `check-types` 0 错误、Biome（12 个代码文件 0 错误 0 警告）及 `git diff --check` 全部通过。
- 交付成果：代码已提交至 `feat/ai-leaderboard`（commit `cabca0b`）并推送至 `origin/feat/ai-leaderboard`。
- 下一步：按仓库交付规则，由用户创建指向 `master` 的 Pull Request 并合并（PR 地址：https://github.com/ljh12138164/rss-site/pull/new/feat/ai-leaderboard ）。合并发布后在 Supabase 项目中执行迁移 `20261030113000_ai_leaderboard.sql`。


## 2026-10-29 Monetag 域名验证与 Service Worker 集成（feat/monetag-sw）

- 当前目标：`feat/monetag-sw`，基于最新 `origin/master`（`7a6ac29`），彻底移除 Adsterra 广告组件与相关引用；将 Monetag 域名验证与 Multitag 推送所需的 `sw.js` 逻辑整合至 Workbox 生成构建流水线。
- 开发记录：`docs/development/monetag-sw.md`。在 `generate-service-worker.mjs` 中接入 `injectMonetagSnippet` 自动在生成的 Service Worker 头部注入 Monetag 配置与脚本引入，同时删除 `adsterra-banner-320`、`adsterra-native-banner` 及 `adsterra-ads.test.tsx`。
- 验证完成：Web 90 文件 337 项测试、TypeScript `check-types`、变更文件 Biome（0 错误 0 警告）及 `git diff --check` 全部通过。
- 下一步：提交并推送 `feat/monetag-sw` 分支，由用户创建与合并指向 `master` 的 PR，部署生产后在 Monetag 页面点击“Verify”。

## 2026-10-29 导航与全局滚动条优化（feat/optimize-navigation-scrollbars）

- 当前目标：`feat/optimize-navigation-scrollbars`，消除 Windows 平台在顶部主导航与二级分类条出现的原生粗灰滚动条，并美化全站纵向滚动条。
- 开发记录：`docs/development/optimize-navigation-scrollbars.md`。在 `globals.css` 中引入 `@utility no-scrollbar` 及现代化细长自适应滚动条样式，在 `site-header.tsx` 与 `source-navigation.tsx` 中应用。
- 验证完成：Web 91 文件 340 项测试、TypeScript `check-types`、Biome（0 错误 0 警告）及 `git diff --check` 全部通过。
- 下一步：提交并推送 `feat/optimize-navigation-scrollbars` 分支，由用户创建与合并指向 `master` 的 PR。

## 2026-10-29 Adsterra 广告集成（feat/adsterra-ads）

- 当前目标：`feat/adsterra-ads`，基于最新 `origin/master`（`f742e66`），接入 Adsterra 原生横幅（Native Banner `container-dbe8d6056eda1c6cbeb39ecf76bad967`）与移动端横幅（Banner 320x50 `b2067460601c71f2427a266d44f5a43d`）。
- 开发记录：`docs/development/adsterra-ads.md`。封装客户端专用隔离渲染组件，置于文章详情页（`ArticleReader`）正文尾部与同来源文章之间，全端样式自适应，320x50 仅在移动端展示，避免污染桌面端与 SSR 崩溃。
- 验证完成：Web 91 文件 340 项测试、TypeScript `check-types`、变更文件 Biome（0 错误 0 警告）及 `git diff --check` 全部通过；无阻塞审查项。
- 下一步：提交变更并推送 `feat/adsterra-ads`，按仓库规定由用户创建与合并指向 `master` 的 Pull Request。

## 2026-10-25 详情与功能页文案去模板化（humanizer-zh）

- 当前目标：`feat/humanize-ui-copy`，基于最新 `origin/master`（`f7c8711`），按 `humanizer-zh` 与 `PRODUCT.md` 清理稍后读（`/reading-list`）、MCP 接入（`/mcp`）、关于页（`/about`）、隐私说明（`/privacy`）、AI 来源描述模板（`source-page-text.ts`）以及文章/事件详情翻译与总结卡片中的模板化套话、提示词复读与内部实现暴露。
- 开发记录：`docs/development/humanize-ui-copy.md`。保留所有事实、数字（`100 条`、`35+`）、条件限定、标题锚点与组件结构，不改动已通过 GEO 验收的官网首页正文。
- 验证完成：Web 90 文件 336 项测试、TypeScript `check-types`、变更文件 Biome（0 错误 0 警告）及 `git diff --check` 全部通过；Standards/Acceptance 审查无阻塞项或需延后的后续事项。
- 下一步：推送 `feat/humanize-ui-copy`，按 `AGENTS.md` 交付分支并由用户创建与合并指向 `master` 的 PR；本轮不直接部署生产。

## 2026-10-23 GEO 生成式引擎优化

- 当前目标：`feat/geo-optimization`，基于最新 `origin/master`（`d14f444`），修复首页 GEO 报告检出的 11 项问题（目标 90+ Grade A），文案采用 `humanizer-zh` 优化。
- 开发记录：`docs/development/geo-optimization.md`。保留现有首页视觉框架，补充 `FAQPage`/`Organization`/`Person` JSON-LD、`sameAs`、`author`、`datePublished`/`dateModified`、引用标记、真实统计表、问答式 H2/H3、署名与时间标记，并在 `/about#contact` 与 `/privacy#terms` 补齐联系与条款章节及页脚入口。
- 验证完成：Web 90 文件 336 项测试、TypeScript `check-types`、变更文件 Biome（0 警告 0 错误）及 `git diff --check` 通过；浏览器实测首页 `<main>` 空白分词 592 词（全页 617 词），1440/1280/390px 明暗主题无横向溢出，锚点与页脚均就位；Standards/Spec 审查无阻塞项或后续项。
- 已推送 `feat/geo-optimization`（提交 `a228486`）并交付 PR https://github.com/ljh12138164/rss-site/pull/52 ，目标 `master`。下一步等待 CI 检查通过后由用户合并发布，并复测线上 GEO 评分；本轮不直接部署生产。

## 2026-10-21 官网首页

- 用户确认 `/` 改为官网，通过“开始阅读”进入热点列表；主动作据此为开始阅读。
- 分支 `feat/official-homepage`，文档 `docs/development/official-homepage.md`。
- 续接已恢复 A「热点总览」选择，用户要求彩色图表；`/` 静态官网和 `/latest` 热点总览已实现。复用原组件，彩色柱图展示配置来源数，无新依赖。
- 最新定位：突出“今日热点”，主标题“今天的热点，在这里看。”；热点范围、平台和分区入口优先，阅读工具在下方，RSS 只在页尾。
- 已选 `.impeccable/mocks/decision/official-homepage-overview-v3.png`，文案以 `docs/development/official-homepage-copy.md` 为准。335 项测试和浏览器明暗/桌面手机检查通过；Webpack 编译成功，完整类型阶段受既有路由额外导出阻断（沿用审计修复路线图）。用户要求跳过页面 reviewer，已中断；用户明确要求通过 API 创建 PR，交付分支，不部署或合并。
- 已推送 `feat/official-homepage`，草稿 PR https://github.com/ljh12138164/rss-site/pull/51 ，目标 `master`。下一步处理已有构建基线并查看 CI 后再决定合并；本地 3015 Webpack 预览保留。
- 用户继续要求更换主题色，本轮采用火焰暖橙与暖中性色，明暗主题同步覆盖首页和阅读页，保留彩色图表。先前提交的干净 CI run 39582585566 已通过测试、类型、发布镜像及运行时验证；本地残留类型错误不再代表全局构建阻断。继续跳过页面 reviewer，更新同一 PR。

## 2026-10-20 Impeccable 审计修复

- 目标：`feat/impeccable-audit-fixes`，修复焦点、文章语言、44px 目标与 OpenAI 重复目录。
- 文档：`docs/development/impeccable-audit-fixes.md`；复用用户确认的审计范围与现有 UI。
- 四项修复完成，Web 333 项、变更文件 Biome、明暗主题及移动/桌面浏览器回归通过。
- 构建编译成功，但既有路由额外导出导致类型阶段失败；基线诊断一致，见开发记录及 `docs/roadmaps/impeccable-audit-fixes.md`，不能宣称生产构建通过。
- 交付分支：`feat/impeccable-audit-fixes`；PR 待用户创建。
- 下一步：按 AGENTS 由用户创建到 master 的 PR；解决既有构建问题并通过 CI 后合并。

## 2026-10-19 Local Drizzle Studio

- Objective: `feat/local-drizzle-studio`, based on latest `origin/master`; add `pnpm db:studio`.
- Document: `docs/development/local-drizzle-studio.md`. Reuse the API environment and schema,
  bind loopback only, retain Supabase migrations for schema changes.
- Verified Studio startup and HTTPS init/read HTTP 200; `hot_items` count 996. No database writes.
- API types, changed-file Biome and diff checks passed. Review has no blockers or follow-ups.
- Next: push the verified branch for the user to create and merge a PR into `master`.

## 2026-10-19 Antigravity 中文适配

- 当前目标：`feat/antigravity-chinese`，基于 `origin/master` `4438163`，用户已确认中文站点采用官方中文标题与正文。
- 开发记录：`docs/development/antigravity-chinese.md`。只切换现有来源至配套 RSSHub zh-CN 路径，不改变来源 ID、文章 URL、数据库或 Cron。
- 配套真实 Feed 已通过消费方解析：25/25 中文标题、正文、封面、日期、唯一 URL；Signals 7 项、全仓类型和变更文件 Biome 通过。
- 已交付 rss-site PR https://github.com/ljh12138164/rss-site/pull/47，配套 RSSHub https://github.com/ljh12138164/RSSHub/pull/7；CI/预览待完成。
- 下一步 CI 后回归预览；RSSHub 先部署，再发布 rss-site API 并执行生产采集/刷新回归。本轮不直接部署。

## 2026-10-19 线上回归与 Worker 刷新兼容

- 当前目标：`feat/fix-worker-revalidation`，基于 `origin/master` `0ffbe59`；记录 `docs/development/fix-worker-revalidation.md`。
- Antigravity 两仓 PR 已合并部署；生产 RSSHub 25/25 正文封面，云端迁移已应用，手动采集 20 篇成功入库。Web 来源页及正文经手动刷新恢复。
- 发现 Worker 不支持 Fetch `redirect: error`，导致所有变化后通知在发出前失败；远程预览已复现，凭据一致。改用 manual 并拒绝 3xx，保持既有安全边界。
- API 111 项测试、类型、变更文件 Biome、Worker 打包与 diff 检查通过；修复后的真实函数在 Cloudflare 远程预览刷新生产成功（1,357 ms）。数据门禁通过后启用 Antigravity Cron job 119，Vault-backed、active；尚未等待首次自然调度。
- 修复 PR https://github.com/ljh12138164/rss-site/pull/46，提交 `200c332`；CI 已启动。下一步由用户合并发布后复验正式 API 自动刷新，当前未部署此修复。

## 2026-10-19 Antigravity 官方 RSS

- 当前目标：`feat/antigravity-feed`，向 AI 分区接入 RSSHub `/google/antigravity/blog` 全文与封面并更新 PR；基于最新 `origin/master` `450cf08`。
- 官方 RSS 实测 HTTP 200、25 篇，无正文、摘要或封面。按用户要求改为配套 RSSHub 路由补抓正文和封面，采集由云端执行，不依赖用户本机代理。
- 配套 RSSHub PR https://github.com/ljh12138164/RSSHub/pull/6 已交付，真实 RSS 经本项目解析器验证 25/25 正文、封面与时间；切换路径后 Signals 测试、全仓类型和变更文件 Biome 通过。
- 开发记录：`docs/development/antigravity-feed.md`。来源配置、版本化白名单迁移和错峰 Cron 配置已实现。
- 443 项测试、全仓类型、五个变更代码文件 Biome、63 页生产构建、Worker 打包及 diff 检查通过；Standards/Spec 自审无阻塞或接受的后续事项。
- 已提交 `010254a` 并推送，交付 PR https://github.com/ljh12138164/rss-site/pull/45，目标 `master`。下一步检查 CI、评审及合并后发布门禁；本轮不部署或启用生产 Cron。

## 2026-10-17 总结流式渲染

- 当前目标：feat/summary-streaming，打通已有文章/Skill 总结卡片的渐进显示，保持 Redis/IndexedDB 仅缓存完整成功结果；配套 ai-base 同名分支。
- 原工作区的无关文档保留，使用独立工作区；沿用既有 UI，不新增页面或依赖。
- 流式、回退草稿清除、取消与完整结果缓存已完成；329 项 Web 测试、类型检查、变更文件 Biome、62 页默认生产构建通过。浏览器验证提前显示、缓存恢复、折叠/展开、失败重试及浅深色窄卡片；无审查阻塞或新增后续项。
- 已交付 Web PR：https://github.com/ljh12138164/rss-site/pull/44；配套后端 PR：https://github.com/ljh12138164/ai-base/pull/7。详见 docs/development/summary-streaming.md。下一步维护者检查 CI、评审后协调后端先上线。未授权部署或合并，本任务不部署。

## 2026-10-14 Skills 上线 PR

- 当前目标：交付 RSSHub、rss-site、ai-base 的 Skills 详情、搜索及 AI 总结 PR，沿用已确认 UI；不直接合并或部署。
- rss-site feat/skills-detail-page 已合并最新 origin/master；补齐具体 Skill CDN 通知、sitemap、正文缺失解析、Skills 超时窗口及批量 upsert。记录 docs/development/skills-detail-page.md，包含部署顺序与回退步骤。
- 官方真实 Feed 两榜各 100 条，约 2.0 / 2.5 MB，tdd 有正文；云库回滚事务验证匿名只读、去重存储、失败保留旧正文和安装量，持久迁移未应用，现有榜单仍各 100 条。
- 本机 Web 编译与类型通过，完整生产构建被既有新华/OpenAI 的 Supabase 网络超时阻断；合并前必须由 CI 构建验收。下一步：推送三仓 PR，检查 CI；按文档先 RSSHub、迁移/API/采集、Nest，最后合并自动部署 Web 的 rss-site。
- 已交付 RSSHub #5 https://github.com/ljh12138164/RSSHub/pull/5、ai-base #4 https://github.com/ljh12138164/ai-base/pull/4、rss-site #43 https://github.com/ljh12138164/rss-site/pull/43，均基于 master、可合并且未合并，CI 已启动。Web 全量 313、API 107、signals 7 项测试通过；临时真实数据/探测脚本已删除，无关研究文档保留未提交。开发快照同时被 Git 与 Docker context 忽略。下一步检查 CI 并按 PR 中上线门槛安排发布。

## 2026-10-14 外链确认弹窗跳转修复

- 当前目标：`feat/fix-outbound-dialog` 修复“继续访问”在关闭弹窗后跳到本站首页。
- 基于最新 `origin/master` `238a613`；沿用原外链弹窗设计，无 UI 或数据源变更。
- 开发记录：`docs/development/fix-outbound-dialog.md`。
- 修复已验证：先同步打开目标链接再关闭弹窗。Web 303 项测试、类型、相关 Biome 通过；真实 Chromium 验证普通/历史链接鼠标与键盘操作、单标签、安全参数和取消。
- 标准与验收审查完成，无阻塞或接受的后续事项。修复提交 `22b9135`；普通 push 与 HTTP/1.1 重试均因无法连接 GitHub 443 端口失败。
- 下一步恢复网络后推送 `feat/fix-outbound-dialog`，由用户创建并合并到 `master` 的 PR，然后按现有流程发布；本轮不部署生产。

## 2026-10-13 总结边框可见性

- 目标：feat/summary-card-border，在已合并 PR #40 后提高总结轮廓可见性；用户反馈 1px/40% 仍太淡，现改为 2px/70%，已验证完整展开态明暗截图。
- 记录：docs/development/summary-card-border.md；明暗截图和 Biome/diff 检查完成，无阻塞审查项。交付 feat/summary-card-border，由用户创建并合并到 master 的 PR，未部署。

## 2026-10-13 Folo 风格总结面板

- 用户后续要求符合项目色调：已用 text-primary、border-border、bg-muted/30 替换紫色，18 项回归、Biome 与明暗截图通过；继续推送同一 feat/summary-folo-ui 分支。
- 目标：feat/summary-folo-ui，基于 d0326c6，仅修改详情页 ArticleSummary 的卡片与标题栏。
- 记录：docs/development/summary-folo-ui.md；已完成 300 项 Web 测试、类型、Biome 与本地全状态/明暗/390px 验证；完整构建编译通过但云 REST 预渲染超时。分支交付后由用户创建并合并到 master 的 PR，以 CI 复验。未部署。

## 2026-10-13 Cloudflare 文章总结

- 最新调整：浏览器/Web/Nest 仅传 {id}，Nest Drizzle 直查 Supabase 标题与正文，Redis 30 天与并发合并迁入 Nest。少于 200 个非空白 Unicode 字符前端隐藏、后端拒绝，标题与链接地址不计入。两仓版本 v2，idb 缓存保留。用户确认移除 Nest assistant 示例。
- 当前验证：Nest 18 项、Web 300 项测试，双仓类型/相关 lint/构建通过；Supabase 实际只读抽查 10 条通过。审查的链接字数问题已修复并回归，无剩余阻塞。真实模型推理与部署未执行。
- 两仓实现已推送 feat/article-summary-agent：后端 0ee3b01，前端 411bc09。后端现有 PR https://github.com/ljh12138164/ai-base/pull/1 的描述已更新，未报告 CI 检查；前端由用户通过下方链接创建到 master 的 PR。下一步配置 Nest 可达的 REDIS_URL，协调两仓合并并验证真实模型后部署；本轮未验证真实 Redis/Cloudflare 或部署。

- 当前目标：feat/article-summary-agent，Nest DeepAgentsJS/Cloudflare Qwen 总结接口与 Web 手动入口。
- 开发记录：docs/development/article-summary-agent.md；用户已确认详情页 UI，Folo 公开调用/缓存/正文边界调研完成。
- 用户先要求调研，随后确认 idb 实现，并要求 PR 地址；交付两仓 feat/article-summary-agent 分支到 master 的 PR 创建链接。AI 生成结果（总结和翻译）缓存为 30 天，本轮不部署。
- 已有实现的验证记录：Web 294、API 100、signals 7 项测试、全仓类型及 Web 62 页生产构建通过，浏览器模拟响应验证桌面/手机、明暗主题和键盘操作。真实 Cloudflare 推理未验证。
- 用户已确认 idb 本地总结缓存，实现与验证完成：30 天期限、刷新恢复、正文/版本失效、存储降级、首次生成手动。全仓 409 项测试、Web 类型、变更文件 Biome、62 页生产构建通过；浏览器真实 IndexedDB 配模拟总结响应验证刷新/折叠/正文切换，首次生成后无新增总结请求，临时页面/服务/标签页已清理。独立审查无阻塞项和接受的后续事项。
- 交付：[rss-site PR 创建链接](https://github.com/ljh12138164/rss-site/compare/master...feat/article-summary-agent?expand=1)、[ai-base PR 创建链接](https://github.com/ljh12138164/ai-base/compare/master...feat/article-summary-agent?expand=1)。按 AGENTS，由用户创建并协调合并两仓 PR；接着配置 Nest/Web 服务端环境并验证真实 Cloudflare 调用，再部署。

## 2026-10-12 顶部导航加载条

- 分支 `feat/top-loading-bar` 基于最新 `origin/master` `955b21d`。
- 已在根布局接入 `nextjs-toploader` 3.9.17：2px 贴顶主色加载条，导航完成自动隐藏，关闭 spinner、阴影和同页锚点触发；尊重减少动态效果。
- 开发记录：`docs/development/top-loading-bar.md`。
- Web 282 项测试、类型、变更文件 Biome、62 页面生产构建、桌面/手机与明暗主题导航验证通过；独立评审无阻塞项或接受的后续事项。
- 交付：已验证的功能分支；由用户创建并合并到 `master` 的 PR，合并后发布；本轮未部署生产。

## 2026-10-12 新闻发布时间

- 用户要求新闻优先补真实日期，非法/缺失按本次抓取日北京时间00:00兜底，GitHub/Skills不改。
- 分支feat/news-publication-dates基于origin/master c780969；RSSHub独立分支feat/news-publication-dates修中新网。
- API100项、类型、Biome、Worker打包dry-run、RSSHub30条真实handler与云库迁移回滚验证通过。迁移20261012064000补6929条，尚未应用。
- 实现9ebb082已推送origin/feat/news-publication-dates；RSSHub实现5b92e29ec保留在origin/feat/news-publication-dates，文档更新d5ea281c4已推送，旧codex分支已删除。记录docs/development/news-publication-dates.md。下一步用户合并两仓库PR，先上线RSSHub验证，再部署API并执行迁移和正式采集验收；当前未部署。

## 2026-10-11 SEO 与时间轴来源

- 分支 `feat/seo-followup` 基于最新 `origin/master` 336d8a8，独立工作区保留原采集器未提交修改。
- 目标：索引资格、标题摘要、时间轴来源、历史分页、同来源内链及 sitemap 缓存。记录 `docs/development/seo-followup.md`。
- 用户已批准逐项实施，沿用现有界面和组件；不继续知乎回答抓取，不新增来源或 Cron。
- 已完成六项 Web 优化与云迁移 `20261011143000`；282 项测试、类型、Biome、真实云快照生产构建与 HTML/XML 验证通过。REST 直连构建受本机网络限制，详见开发文档。
- 时间轴与历史页通过桌面/手机、浅色/深色浏览器检查；16 个 sitemap 分片无重复或不可索引文章，热请求不重查数据库。
- 实现提交 `772bc99` 已推送 `origin/feat/seo-followup`，工作区干净。后续路线图：`docs/roadmaps/seo-followup.md`。下一步：用户创建并合并到 `master` 的 PR，再发布 Web 并复验线上；Web 当前尚未部署。CI 仅在 PR 或 master push 时触发。

## 左侧封面的紧凑文章列表

- 继续 `feat/cloudflare-blog`，记录 `docs/development/article-cover-list.md`。
- CoverImage 支持原生懒加载、尺寸/默认图配置、fallback 插槽、图片失败回退与更换 src；列表有封面时显示真实图片，无图时显示平台标志，无文章时保持空状态。
- 用户确认 TDD 仅测试封面组件；逐项 red/green 与真实浏览器事件检查完成。Web 270 项、类型、Biome 通过，真实快照构建 63/63 及产物脚本通过；云 REST 直连仍被本机网络阻断。
- 本地服务已补齐全分类真实数据快照并重启，六个分类接口各 30 条，时间轴可读；保留用户在 server/api/src/ingestion/feed.ts 的本地回退，不纳入前端提交。
- 前端提交 `48f03bf` 已推送 `origin/feat/cloudflare-blog`；下一步由用户创建并合并到 master 的 PR 后部署。本地 3000 预览服务保持启动，3011 组件检查服务已关闭。
- 后续图片点击行为：真实封面打开大图预览，标题/摘要单独跳转；平台占位不预览。用户要求直接用包，现改用 yet-another-react-lightbox 3.32.2，移除自定义弹窗，兼容现有 React 19，无额外运行 dependencies。保留 CoverImage 的懒加载/失败回退测试与接口。
- 图片懒加载复查：封面、平台/页头图片、央视视频海报与 Lightbox 图片均使用原生 lazy；点击后才挂载预览。补齐海报的 lazy/async，相关 6 项测试和 Web 类型通过。
- 首页/hover 补充：速览和分区导览复用封面与平台回退，封面预览不跳转；文章行统一圆角、内边距和柔和 hover/focus 背景。Web 271 项、类型、63 页快照构建通过，首页/来源页与390px手机视觉核验完成。

## 2026-10-10 Cloudflare Blog

- 分支 `feat/cloudflare-blog` 基于最新 `origin/master`。
- 目标：仅接入 RSSHub `/cloudflare/blog` 到科技文章与服务端 Supabase Cron 采集。
- 记录：`docs/development/cloudflare-blog.md`；无凭据上游探测 HTTP 200、20 篇全文文章。
- 本地测试和类型检查通过；API 已部署，云迁移 `20261010123000` 已应用；生产批次 `f92652dd-8b67-4f1a-aa5c-d231e9bbc1b5` 写入 20 篇全文，数据质量核验通过。
- `signal-ingest-cloudflare-blog` 已启用并核验 active/Vault，UTC `30 4,10,16,22 * * *`。
- 实现提交 `47e15bd` 已推送 `origin/feat/cloudflare-blog`。下一步：用户创建并合并到 `master` 的 PR，发布 Web 来源展示；后续 API 发布需保留新来源。
- 本地已启动并通过真实云文章快照预览（本机 Supabase REST 网络失败）；补齐 Cloudflare 标志与极客公园 GP 字母图标并验证。
- 用户确认紧凑文章列表＋左侧封面，要求先排查图片来源。记录 `docs/research/article-cover-audit.md`；发现列表未取 image_url，Cloudflare 图片 enclosure/相对地址未提取。下一步根据排查结果实施列表与必要的图片提取修复。
- 用户要求先修复本站解析器：四项新增回归测试已验证原逻辑失败；统一解析器现支持图片 enclosure 优先、正文有效图片回退及相对路径，API 89 项、类型和 Biome 通过。Worker `56c0c2dc-84d1-4a6c-9b26-0adca12073a2` 已部署；生产批次 `4c861872-5fc3-445c-a527-47a8284a8121` 将 Cloudflare 图片从 1/20 更新为文章/热点表均 20/20，原文章 ID 保留，Cron 保持 active。下一步完成左侧封面 UI；用户仍需创建并合并分支 PR。

## 2026-10-08 管理后台与内容发布

- 分支 `feat/admin-dashboard-publication` 基于最新 `origin/master` `2108484`。
- 目标：收拢内容发布步骤；优化 `/admin` 标准 dashboard；授予用户指定现有账号文章管理与采集看板角色。
- 记录：`docs/development/admin-dashboard-publication.md`。
- 账号服务器角色已更新为 `article_admin` 并复查；回滚事务验证角色可读采集记录。用户需退出并重新登录刷新凭据。
- 实现完成：标准后台布局、真实分区统计、权限刷新及文章编辑状态；采集和人工编辑共用内容发布流程。356 项测试、类型、变更文件 Biome、62 页生产构建及本地浏览器验证通过；独立审查无阻塞项。
- 代码提交 `30d63a3` 已推送到 `origin/feat/admin-dashboard-publication`。下一步由用户创建并合并到 `master` 的 PR，再发布 Web；尚未生产部署。真实账号需刷新登录会话后验收。
- 富文本增补：用户批准 Tiptap，正文支持可视化排版与源码切换；视频嵌入保留源码模式。267 项 Web 测试、类型、Biome、完整 Web 构建和手机/桌面浏览器验证通过；独立审查发现的自动改写问题已修复并复审。同一分支交付，需合并并发布后上线。

## 2026-10-02 阅读效率与采集管理

- 分支 `feat/reading-productivity` 基于最新 `origin/master`（`8cca2f9`）。
- 目标：按 roadmap 依次实现并验证个人关注页、搜索筛选、长文目录/时间/进度、管理员采集看板、组合 RSS。
- 记录：`docs/development/reading-productivity.md`；路线图：`docs/roadmaps/reading-productivity.md`。
- 五阶段代码、338 项全仓测试、浏览器操作和云端采集统计/RLS 验证已完成。云端迁移版本 `20261002053650` 已应用；无来源或 Cron 变更。
- 本机云端 REST 连接重置导致真实环境预渲染失败；公开数据快照用于本地 UI/构建验证，真实登录及部署后的连接验收仍需发布后完成。
- 功能提交 `57a94cc` 已推送到 `origin/feat/reading-productivity`；工作区检查与快照构建完成。提交钩子 pnpm 联网停滞，已使用安装好的 Biome 对全部暂存文件执行相同检查后提交。
- 下一步：用户创建、合并到 `master` 的 PR；CI 用真实环境构建，发布后补充真实管理员登录与生产验收证据。尚未部署 Web。

## 2026-10-01 Redis first-deployment fix

- Branch `feat/fix-redis-release-bundle`, based on `origin/master` `fb0965c`, matching the failed production release supplied by the user. Remote fetch failed with a connection reset.
- Root cause: the installed old deployment script cannot execute the incoming script's Redis pull before that incoming script is installed after success.
- Fix: package Redis and Web together in the existing `image.tar`; existing server loader then has both images without registry access.
- Development record: `docs/development/fix-redis-release-bundle.md`.
- Verification: both packaging regression tests, YAML parse, Bash syntax, diff checks and all 323 workspace tests passed. Independent review confirmed compatibility with the old installed loader; no blocking findings remain. Actual image save/load and production rollout remain CI/deployment checks.
- Next: commit/push, owner creates and merges PR to `master`, then deploy the fix commit.
- Fix commit `f7091ea`; push attempts failed (GitHub direct connection and local proxy TLS handshake). Retry publication when connectivity recovers. Immediate owner workaround: pull `redis:7.4-alpine` on the server with an administrator account, then rerun the failed deployment; the incoming loader will be installed after that successful release.
- Follow-up: CI fix published on `feat/fix-redis-release-bundle`, based on fetched `origin/master` `fb0965c`; unrelated local GTM commit excluded. Owner creates/merges PR against `master`. No production commands or workflow trigger in this follow-up.
- Prior authorized Workbench recovery caused an unverified deployment followed by host-wide unavailability; user later confirmed services recovered. No reboot performed. Incident evidence and resource limits recorded in `docs/development/fix-redis-release-bundle.md`.

## 2026-09-30 Redis translation result cache

- Branch `feat/redis-ai-cache` starts at latest `origin/master` (`58b6d80`).
- Objective: article/event translation results expire after seven days in Redis; share key/read/write helpers with future AI summaries.
- Development record: `docs/development/redis-ai-cache.md`.
- The existing GoogleScripts GTM test edit remains local and is excluded at the user's request.
- Verification: 23 cache-focused tests, 228 Web tests excluding the unrelated GTM file, all workspace type checks, changed-file Biome and 61-page production build passed. Bun + real Redis smoke check verified TTL 604800, hit behavior, expiration and outage fallback. Independent review closed with no blocking findings.
- Delivery: reviewable feature branch; owner creates and merges the PR against `master` after publication. CI and deployment still need to validate the full Linux container and production Redis rollout.
- Product commit: `c81ea4f`. Push is currently blocked by GitHub connection resets/TLS failures, including HTTP/1.1 and local proxy retries. Next action: retry `git push -u origin feat/redis-ai-cache`, then create and merge the PR against `master`.

## 2026-09-29 外链直接直达源站与弹窗优化（保留 /out 兼容）
 
- 分支 `feat/direct-outbound-links` 基于最新 `origin/master` 创建。
- 目标：将全站外链底层 HTML 改造为真实源站 URL，消除爬虫对 `/out` 路径的刷量污染；保留 `/out` 页面以兼容老版本；升级 `OutboundDialog` 全局弹窗拦截站外链接并在确认后直接新开标签页跳转；在 `/out` 页面屏蔽统计脚本。
- 开发记录：`docs/development/direct-outbound-links.md`。
- 验证：全仓单测 208/208 项全部通过（62 个测试文件），Turborepo 跨 3 个子包类型检查全部通过，生产构建成功生成 61/61 个页面。
- 下一步：完成代码 review 后合并或推送至远程分支。

## 2026-09-28 Deploy without GitHub Actions artifact storage

- Branch `feat/deploy-without-artifact` starts at merged `origin/master` commit `e180430`.
- Objective: restore automatic deployment after PR #31 failed at `actions/upload-artifact@v4` because the repository's artifact storage quota was exhausted.
- Development record: `docs/development/deploy-without-artifact.md`.
- Verification: YAML parsing and artifact-step check passed; local `/admin` and `/healthz` returned 200. Docker Desktop is unavailable locally, so CI will verify the image build and deploy runtime.
- Review found no blocking issues or accepted follow-ups. Next: push the branch and ask the owner to create a PR against `master`.

## 2026-09-28 Article admin and Hono RPC

- Branch `feat/article-admin` starts at `origin/master` commit `0245afd`.
- Objective: Supabase Auth protected article editor at `/admin`; move all Next `/api/*` handlers under Hono with typed browser RPC; preserve edits through ingestion.
- Development record: `docs/development/article-admin.md`.
- Verification: 295 tests, all workspace type checks, changed-file Biome, and a 61-page production build passed. Cloud trigger and RLS behavior were validated in rolled-back transactions, then migration `20260928120257_article_admin` was applied and verified. Root lint has pre-existing failures; authenticated and mobile browser flows await the owner's admin account and suitable viewport tooling.
- Review: no blocking findings or accepted follow-ups. The branch is published on GitHub; next the owner creates a PR against `master` and merges after CI. The production migration is already applied; the web deploy follows the merge.

## 2026-09-26 接入首批官方原生高信噪比信号源 (Native High-Signal Feeds)

- 当前分支 `feat/native-high-signal-sources` 基于最新 `master` 创建。
- 目标：接入首批 4 个官方原生直出 RSS/Atom 信号源（极客公园、Lil'Log、Simon Willison、触乐网），以 0 Vercel RSSHub 负载提供高品质图文全文与双语精读深度内容。
- 交付内容：
  1. `server/api/src/ingestion/feed.ts` 升级统一支持 RSS 2.0 与 Atom 1.0 标准。
  2. `@rss-site/signals` 注册 4 个官方直连源及错峰定时策略。
  3. 创建 Supabase 迁移更新四表 CHECK 约束。
  4. 补充全套单测与类型声明，执行生产准入验证门。
- 开发记录：`docs/development/native-high-signal-sources.md`。
- 下一步：升级 Feed 解析器并补全 Atom 单测。

## 2026-09-25 双语段落对照阅读与本地稍后读/历史足迹 (P1 实施)

- 当前分支 `feat/bilingual-and-reading-list` 基于 `feat/ui-ux-pro-max-polish` 创建。
- 目标：落实路线图 P1（双语段落穿插对照阅读模式、零后端负担的「稍后读」与「历史足迹」）。
- 交付内容：
  1. `ArticleTranslation` 与 `EventTranslation` 升级为「原文 / 双语对照 / 仅译文」三态切换，正文块级段落精准穿插排版。
  2. 原生 `localStorage` 零后端负担存储与响应式 Hook（书签收藏、LRU 100 历史记录）。
  3. 新增 `/reading-list` 专属管理页面及双标签视图。
  4. 全局导航 `SiteHeader` 与详情页 `ArticleReader` 联动收藏状态与已读标记。
- 路线图与开发记录：`docs/roadmaps/bilingual-and-reading-list.md` 与 `docs/development/bilingual-and-reading-list.md`。
- 下一步：实现客户端存储模块、升级双语段落组件、新增阅读列表页面并补充完整测试。

## 2026-09-25 UI/UX Pro Max 视觉重构与体验优化 (Modern Swiss-Editorial UI Polish)

- 当前分支 `feat/ui-ux-pro-max-polish` 从 `origin/master` 创建；采用 `ui-ux-pro-max-skill` 设计智能对全站核心 UI 进行现代极简报刊风（Modern Swiss-Editorial）重构。
- 覆盖交付表面：全局框架（SiteHeader、SiteShell）、首页（HomeDigest）、列表榜单（HotList、SectionLayout、SourceNavigation）、文章阅读器（ArticleReader）及全局主题/微交互（globals.css）。
- 开发记录：`docs/development/ui-ux-pro-max-polish.md`。
- 下一步：逐一实施样式与组件升级，并通过完整测试与类型检查验证。

## 2026-09-25 统一全站缓存与边缘失效 (Unify Cache Policy & Edge Revalidation)

- 当前分支 `feat/unify-cache-policy` 基于 `feat/unify-signal-readers` 创建；已将全站散落的 ISR revalidate 硬编码、HTTP 缓存头与边缘失效路径收拢至统一的配置与解析模块。
- 引入 `apps/web/lib/cache.ts` 集中管理全站 TTL；抽取 `apps/web/lib/revalidate-paths.ts` 纯函数统一失效路径推导。
- 在 `revalidate/route.ts` 中接入 `@rss-site/signals` 校验来源合法性，消除多重特例分支判断。
- 全仓单测 270/270 项全部通过（新增 4 项路径解析纯函数单测），类型检查与 Web 57/57 静态生产构建成功。
- 开发记录：`docs/development/unify-cache-policy.md`。
- 下一步：推送 `feat/unify-cache-policy`，由用户创建并合并 PR；至此四项架构深化优化全部圆满完成。

## 2026-09-25 统一热点与文章读取器 (Unify Hot Items & Article Readers)

- 当前分支 `feat/unify-signal-readers` 基于 `feat/unify-ingestion-pipeline` 创建；已将前端 `apps/web/lib/` 中重复的专区 Feed 查询与数据转换收拢为泛型读取器。
- 引入泛型 `getSectionFeeds` 与 `getSourceFeed`，消除 `hot-feed.ts` 中 150 余行机械重复的 7 组专区模板代码。
- 在 `signal-article.ts` 中通用化为 `getSignalArticle`，并通过 `@rss-site/signals` 动态派生分区。
- 保证全部既有命名函数与类型 100% 兼容。
- 全仓单测 266/266 项全部通过，3 个工作区子包类型检查通过，Web 57/57 静态页面生产构建成功。
- 开发记录：`docs/development/unify-signal-readers.md`。
- 下一步：推送 `feat/unify-signal-readers`，由用户创建并合并 PR；随后继续推进 Candidate 4（统一全站缓存与边缘失效）。

## 2026-09-25 收拢信号采集管线 (Signal Ingestion Pipeline)

- 当前分支 `feat/unify-ingestion-pipeline` 基于 `feat/unify-signal-registry` 创建；已将位于 `server/api/src/technology/` 下的历史浅模块重组为高内聚的深管道模块 `server/api/src/ingestion/`。
- 将网络截断防护、Feed 泛化解析、快照比对、事务入库和边缘失效广播收拢至 `runIngestionPipeline` 高阶协调器。
- `server/api/src/index.ts` 胶水代码由 50 余行大幅削减，直接接入深模块。
- 保持向后兼容导出与 MCP 协议接口不变。
- 全仓单测 265/265 项全部通过（新增 5 项 pipeline 协调器与流式截断防护单测），类型检查与 Web 57/57 静态生产构建通过。
- 开发记录：`docs/development/unify-ingestion-pipeline.md`。
- 下一步：推送 `feat/unify-ingestion-pipeline`，由用户创建并合并 PR；随后继续推进 Candidate 3（统一热点与文章读取器）。

## 2026-09-25 统一信号源注册中心 (Unify Signal Source Registry)

- 当前分支 `feat/unify-signal-registry` 从最新 `origin/master` 创建；已将分散在前后端 8 个浅模块中的 37 个信号源及 7 大专区元数据收拢为单一深模块 `@rss-site/signals`。
- 全字段统一并置：基础标识、前端展示、采集配置、调度任务；提供紧凑查询接口并消除跨端配置漂移。
- 保证 MCP 接口完全兼容，11 项 MCP 回归测试全部通过。
- 全仓单测 260/260 项通过，3 个工作区子包类型检查通过，Web 端 57/57 静态页面生产构建成功。
- 开发记录：`docs/development/unify-signal-registry.md`。
- 下一步：推送 `feat/unify-signal-registry` 分支，由用户创建并合并指向 `master` 的 PR；随后推进架构优化第二项（收拢信号采集管线）。

## 2026-09-15 Cloudflare Worker MCP 新闻服务与 Web 接入页面

- 当前分支 `feat/fix-home-loading-boundary`；在 Cloudflare Worker API (`server/api`) 中实现 MCP (Model Context Protocol) 规范接口。
- 支持 `get_news` 工具，支持按 `platform` 平台/分类筛选，不传参数默认返回最新的 100 条全平台热点新闻。
- 前端 (`apps/web`) 推出 `/mcp` 专属接入指南页面，包含端点一键复制、主流 AI 客户端（Codex CLI、Claude Code、Cursor、Windsurf、Claude Desktop）终端命令行一键安装与配置卡片及平台列表。
- 开发记录：`docs/development/mcp-news-service.md`。

## 2026-09-15 隔离首页列表加载边界与修复 ChatGPT sourceKey 冲突

- 当前分支 `feat/fix-home-loading-boundary` 基于最新 `origin/master`；修复从首页或路由跳转进入文章详情页时显示首页“今日热点”列表骨架的问题。
- 将首页 `page.tsx`、`loading.tsx` 及 `page.test.tsx` 移入 `(home)` 路由组，公开 URL 保持 `/` 不变，彻底消除根级 loading 对下层子路由（六栏目详情等）的祖先边界泄露。
- 排查并修复 ChatGPT 产品更新日志无数据问题：RSSHub 抓取正常（211 条）；根因是 `feed.ts` 中 `canonicalWebUrl` 抹除 GUID 哈希锚点导致 20 条日志生成相同 `sourceKey`，触发 PostgreSQL `ON CONFLICT DO UPDATE` 重复冲突回滚。新增 `canonicalSourceKey` 严格保留 Hash 锚点。
- 全仓 API 67/67、Web 160/160 测试、双方类型检查、修改范围 Biome 与 55/55 页面生产构建通过；开发记录：`docs/development/fix-home-loading-boundary.md` 与 `docs/development/chatgpt-ai-events.md`。

- 修正分支 `feat/skills-leaderboard-views` 基于最新 `origin/master`：原实现误把 `trending` 标为“最热门”、把小时级 `hot` 标为“增长最快”。
- 正确映射为“最热门”=`all-time`、“增长最快”=`trending`（24h）；RSSHub 同步补充 `all-time` 视图，本站移除 `skills-hot`。
- 用户确认两个来源每六小时更新；新增独立 `skills` section，避免混入科技文章列表。
- 页面复用现有设计系统与 React Aria Tabs；开发记录：`docs/development/skills-leaderboards.md`。
- RSSHub 与站点测试、类型检查通过；下一步推送两个分支，由现有 MR/CI 自动部署，再按生产门禁替换线上数据与 Cron。

## 2026-09-13 ChatGPT AI 事件来源

- 当前分支 `feat/chatgpt-ai-events` 基于最新 `origin/master`；新增 ChatGPT 更新日志来源，同时保留 OpenAI 综合新闻。
- 用户确认 `/ai/events` 不再包含 OpenAI 综合新闻生成的自动事件；ChatGPT、其他 AI 来源和人工事件保持对应行为。
- 真实 RSSHub Feed 已无凭据返回 HTTP 200；开发记录：`docs/development/chatgpt-ai-events.md`。
- API/Web 测试、类型和生产构建已通过；按用户要求跳过后续 UI 检查。
- SQL 与最终差异自审完成；本机 Docker 引擎不可用，pgTAP 与生产数据门禁留待部署环境执行。
- 下一步提交并推送分支，由用户按仓库规则创建并合并 PR。

## 2026-09-12 AI 事件详情加载边界

- 分支 `feat/fix-event-loading` 基于最新 `origin/master`，隔离时间轴列表 fallback，修复事件详情跳转出现列表骨架。
- 列表 page/loading 移到 `(timeline)` 路由组，公开 URL 不变，复用既有 ArticleLoading。
- Web 全量 154/154、最终定向 9/9、类型、修改文件 Biome 与 53/53 页面生产构建通过；开发记录：`docs/development/fix-event-loading.md`。下一步由用户创建 `feat/fix-event-loading` → `master` PR 并合并发布，线上慢网导航待验收。

## 2026-09-12 文章本地翻译

- 当前分支 `feat/article-translation` 基于 `feat/source-content-quality`，在 Next Node.js Route Handler 内挂载 Hono，并通过 Hono RPC 向文章页提供类型安全的英译中接口。
- 翻译引擎直接使用 `mtranserver` npm 包；单进程复用引擎与 `en_zh` 模型，不部署独立翻译服务，也不接受客户端任意文本。
- 生产 standalone 镜像改由 Bun 运行，并通过 Compose volume 持久化模型。开发记录：`docs/development/article-translation.md`。
- 当前补充英文 AI 事件详情翻译；时间轴列表保持浏览密度，不增加逐项按钮。加载文案统一为“正在翻译中”，移除模型来源说明。
- API 63/63、Web 152/152 与双方类型检查通过；英文文章和 AI 事件均经 Hono RPC 完成真实翻译与桌面交互检查。缺少 `SITE_URL` 时 robots/sitemap 安全降级，完整 Web 构建生成 53/53 个静态页面；Docker daemon 未运行，细节见开发记录。
- 下一步：完成双轴评审并推送分支，由用户创建目标为 `feat/source-content-quality` 的 PR；CI 需验证 Linux 容器内 Bun standalone。

## 2026-09-12 来源内容质量修复

- 当前分支 `feat/source-content-quality` 从 `origin/master` 创建；移除 V2EX、同花顺、Steam，改用 GLM 各模型文档链接、解码标题 entity，并保留 GitHub Blog 官方 RSS。
- 中新网视频正文修复在独立 RSSHub 分支 `codex/fix-chinanews-video-content` 完成，避免把上游路由改动混入本站仓库。
- 所有 RSSHub 来源目前都未使用 `mode=fulltext`；本轮不全局开启，因为该模式逐篇抓详情页且已在 Steam 多条请求上出现明显超时。
- 开发记录：`docs/development/source-content-quality.md`；调研证据：`docs/research/rsshub-vercel-content-quality.md`。
- API 63/63、Web 136/136 测试与双方类型检查通过；RSSHub fixture、真实视频页、类型和 lint 验证通过。下一步由用户创建 PR；生产数据迁移必须等代码部署后再应用。

## 2026-09-11 Cloudflare Worker API migration

- Current objective: migrate only `server/api` from Vercel to Cloudflare Workers on the user-selected
  `feat/fix-fullscreen-section-skeletons` branch; RSSHub, web, schema, sources, and Cron logic remain
  unchanged.
- Worker entrypoint, Hyperdrive lifecycle, Wrangler config, generated types, bounded feed reads, and
  deployment guidance are implemented. Development record:
  `docs/development/cloudflare-worker-api.md`.
- Next action: complete changed-file checks and review. Production cutover remains gated on replacing
  the placeholder Hyperdrive ID, installing Worker secrets, and verifying one real ingestion before
  Vercel is disabled.

## 2026-09-11 栏目全屏骨架修复

- 当前分支 `feat/fix-fullscreen-section-skeletons` 从最新 `origin/master` 创建；目标是修复骨架越过页面主体、吞掉全局顶栏的问题，并非加载卡死。
- 第一次给六个栏目根 loading 增加 `SiteShell` 的修复会与来源页 `SectionLayout` 形成双顶栏，已撤销。最终方案删除六个栏目根 loading，把 `Suspense` 下沉到 `PaginatedArticleFeed` 的异步文章查询内部。
- UI 不改正常页面、配色或动效；开发记录：`docs/development/fix-fullscreen-section-skeletons.md`。
- 最终组合回归 16/16、Web 全量 136 项及类型检查通过；真实 `/technology/juejin` 延迟查询验收只有一个顶栏、main、来源导航和正文骨架，无嵌套或横向溢出。
- 提交 `200c75f` 的错误实现已由 `e60d024` 覆盖并推送；最终代码编译、构建内类型检查通过，真实页面预渲染连续在不同 Supabase 来源超时，未伪报完整构建成功。下一步由用户重新发布验收。

## 2026-09-10 GitHub 中文开源排行榜

- 当前分支 `feat/github-ranking-ui` 从最新 `origin/master` 创建，修复 GitHub 仓库误入站内文章详情骨架，并把“开源排行”放到主导航“AI 时间轴”右侧。
- 用户确认默认只显示中文描述项目；RSSHub 目标路由为 `/github/trending/weekly/any/zh`，编程语言仍为任意语言。
- 榜单已显示排名、作者头像与名称、仓库名、简介、语言、Stars 和 Forks；点击经现有离站确认页进入 GitHub。
- UI Skills registry 当前不可用，沿用仓库既有视觉系统与 UI quality 清单。开发记录：`docs/development/github-ranking-ui.md`。
- API 61 项、Web 120 项测试、类型、修改范围 Biome、55/55 页面构建以及桌面/390px 手机明暗主题检查通过；全仓 lint 仍只有既有 CRLF 格式诊断。
- 提交 `d99aaf2` 已推送到 `origin/feat/github-ranking-ui`。下一步由用户创建目标为 master 的 PR；合并并部署 API 后手动重新采集 GitHub，确认云端默认快照确为中文榜，再保持现有 Cron。

## 2026-09-09 来源列表缓存恢复

- feat/fix-source-routes 修复六分区来源列表在缓存缺失后因 dynamicParams=false 抛 NoFallbackError 的问题，允许白名单来源重新生成。
- 生产构建 55/55、Web 116 测试及六来源缓存缺失 HTTP 回归通过，无效来源仍为 404。
- 记录：docs/development/fix-source-routes.md。下一步推送分支，由用户创建并合并到 master 的 PR，发布后复核线上来源页；本轮未修改生产服务。
## 2026-09-08 分区 RSS 订阅弹窗

- feat/rss-subscription-dialog 为六个分区总览与平台列表增加 RSS 订阅按钮，弹窗包含完整地址、复制反馈和三步配置说明，沿用现有 React Aria 与样式。
- Web 116 项测试、类型检查、相关 Biome 与临时 SITE_URL 下 55/55 页面生产构建通过；六分区地址、复制、关闭、桌面/手机及明暗主题已检查。浏览器拒绝复制场景仅代码检查。
- 用户授权原有 next-env.d.ts 开发类型路径修改随本需求一起提交。文档：docs/development/rss-subscription-dialog.md。
- 下一步推送分支，由用户创建并合并到 master 的 PR；没有部署或修改数据源。

## 2026-09-08 修复 GitHub Blog 与自动 AI 时间轴

- GitHub Blog 生产采集验证成功，10 篇文章；数据门禁后新增 Vault 支持的六小时 Cron，任务 108 active。
- 云端自动时间轴迁移已应用，105 篇 AI 文章回填为 105 个带来源事件；未来采集自动同步，稳定链接并防重复，保留人工事件与归档状态。
- 云端事务回归、API 61 项测试通过；服务器 Blog 数据接口返回 10 条、时间轴首屏 20 条并有下一页，缓存已刷新。
- 分支 codex/fix-content-pipelines，证据和边界见 docs/development/content-pipelines.md。

## 2026-09-08 全站详情加载边界

- 六栏目文章详情及 AI 事件详情共用带 SiteShell 的文章骨架，AI 时间轴补齐独立加载外框，修复冷导航时列表骨架铺满视口的问题。
- Web 116 项测试、类型和相关 Biome 检查通过。文档：`docs/development/detail-loading.md`；分支 `codex/fix-detail-loading`，目标 master。
- 下一步由用户创建并合并 PR，Actions 发布后验收真实慢网导航。未变更缓存、数据和部署配置。

## 2026-09-08 新闻站 Google 接入、轻量标识与服务器发布配置

- 用户确认 `news.ljhboard.cn` 并要求实现 Actions 到服务器。已新增 `.github/workflows/ci-deploy.yml`、standalone Dockerfile、单实例 PM2、Compose、SSH gate、健康检查和回滚脚本。master push 验证通过后部署，手动入口保留，PR 不部署。
- 231 字节 SVG 用于标签页和“今日热点”左侧；AdSense 复用 blog 发布商并提供 ads.txt；GA 读取 NEXT_PUBLIC_GA_ID，用户尚未给出新闻站 ID。
- 61+108 项测试和 Web 55/55 构建通过，standalone 首页/healthz/icon/ads.txt 均 200。Docker daemon 未运行，镜像和远端发布尚待 Actions 验证。
- 配置及首次服务器准备见 `docs/development/news-deployment.md`。尚未推送或实际运行 GitHub Actions；需 GitHub 参数、部署密钥和服务器一次性安装。保留既有未推送改动。

## 2026-09-08 RSSHub 日期修复已发布，完整门禁通过

- RSSHub 实际工作区为 `C:/Users/PC/Desktop/front/TEST/RSSHub`，修复分支 `codex/fix-stcn-publication-date`。证券时报直接子级日期选择器、完整日期优先解析和缓存键更新已部署：`dpl_86ZgnE7927s4NMkuGiffsF2gb23z`。
- 生产证券时报列表返回 HTTP 200，10 条全部包含有效发布时间；金十已改用 `/jin10/topic/343` 并验证 10 条真实文章落库。详细批次见 `docs/development/cloud-source-validation.md`。
- RSSHub 两项回归测试及静态检查通过；rss-site API 61、Web 108 项测试和类型检查通过；直接构建 Web 包成功生成 55/55 页面。根 Turbo 构建会过滤临时 SITE_URL，验证使用包级构建。
- 完整 36 路门禁从第一路复跑成功：710 条热点、0 个失败批次；37 个 Cron 全部 active，6 路 AI 每 2 小时、30 路其他来源每 6 小时、1 个清理任务。36 路来源任务均引用 Vault；云端 3,380 篇文章，1,281 篇有正文。
- 前端未发布，P6/P7 的公网缓存及 IndexNow 验收仍待前端上线。代码保留在现有分支，未推送；下一步按生产上线 roadmap 准备前端发布候选，沿用用户明确批准前端部署的约定。

## 2026-09-08 P6–P7 本地实现与正文生产验证

- 用户确认 API 已发布；生产 health 为 200。完整 36 路门禁复跑前 26 路成功，金十当前 4 条均无 Web URL，三次失败后安全停止；Cron 保持 25 个旧任务，0 个新任务。
- 云端现有 2,914 篇文章，805 篇保存 content_html，已确认正文 API 真正写入。
- 当前分支实现 Cloudflare 精确清除、最多 5 页预热、IndexNow key/批量通知，以及无变化采集抑制和 AI 关联事件失效。API 61、Web 107 项测试、类型检查及 55/55 页面生产构建通过。
- 下一步：确认构建，完成代码评审收口；等待金十恢复链接后从第一路重跑门禁。前端与本轮新增 API 代码仍未部署或推送。

## 2026-09-08 云迁移已完成，API 发布受作者关联阻断

- 用户要求继续接通。三条迁移已应用，SQL 文件按云端版本同步为 20260907160405 / 20260907160408 / 20260907160426；公开写权限为 0，25 个 Cron 未变。
- 本地真实社交摘要详情可读，桌面及 390px 手机无横向溢出，主题切换可用。
- API 部署 dpl_HWJqd5uWgcBwbUSnrYNMqNe6cP5F 被 Vercel 标记 BLOCKED：HEAD 作者 Vitality <vitality@kreator-inc.com> 未关联 Git 账号；CLI 登录为 ljh12138164。未改作者身份绕过限制，未手动采集或发布前端。
- 下一步等待用户确认合法提交身份或关联邮箱后重新发布 API，再验证正文落库。细节见 docs/development/article-reader.md。

## 2026-09-07 全分区阅读与正文保存（待云端接通）

- 在当前分支完成六分区 /{section}/{source}/{slug} 阅读页，列表与搜索进入站内详情；保留旧新闻 URL。
- Feed 保留 content:encoded 优先的 HTML，signal_articles 新增 content_html 迁移；正文仅在详情清洗渲染，保留标题、段落、列表、引用、代码和表格。沿用不显示图片偏好。
- Web 93 项、API 56 项测试与类型检查通过，临时 SITE_URL=http://localhost:3000 下生产构建通过。真实 GitHub Blog Feed 验证正文结构保留，未写入云端。
- 云端只读确认仍缺生命周期和正文迁移；真实详情返回 503，完整视觉验收、落库验收待接通。不擅自应用迁移、部署或重跑生产采集。
- 下一步：获得云迁移执行授权后应用前置迁移，再更新 API 并重新采集、验证正文写入及阅读页。详见 docs/development/article-reader.md 和 docs/roadmaps/article-content.md。

## 2026-09-07 今日热点头部

- 继续 feat/section-rss-feeds，共享头部改为“今日热点”，补上分类高亮与时间轴分组，默认 metadata 同步更名。
- 文章跳转原因：仅新闻分区支持站内摘要详情，其余来源进入 /out；没有第三方全文。此轮解释现状，未扩展详情模型。
- 本地首页 HTTP 200，diff 空白检查通过；Biome 和类型检查受 node_modules 缺失阻断，视觉验收待完成。见 docs/development/today-hot-header.md。

## 2026-09-07 P1–P5 补齐（本地实施，未验收）

- 用户要求逐项实现 P1–P5，并明确 AI 时间轴入口放在页面头部；已加入 SiteShell 主导航。
- `/ai/events` 时间轴与 `/ai/events/[slug]` 事件详情读取已发布真实事件；首屏 ISR、来源引用、关联事件、React Query 游标分页和一页预取。
- 新生命周期迁移 `20260907095143_complete_content_lifecycle.sql` 固定 slug、维护内容修改时间并记录删除标记；尚未应用云端。代理层用标记和公开可见性在流式正文前返回 410/404，失败返回 503。
- 增加 sitemap/robots、事件发布后受保护失效、新闻详情 ISR；薄新闻摘要设置 noindex 并排除 sitemap。搜索迁移 React Query，保留中文输入法和防抖。
- 新增人工编辑事件 CLI `pnpm --filter @rss-site/api publish:event <JSON文件>`，校验真实 AI 文章引用，事务写入后通知 Web；没有创建或发布任何事件。
- 只读云端盘点：2,208 篇文章、0 个已发布 AI 事件、25 个活跃 Cron。P1 全来源生产门禁未完成；未部署 API/前端，未启用任何新 Cron。
- 用户要求跳过测试，未测试、类型检查、构建或浏览器验收。详见 `docs/development/roadmap-p1-p5.md`；不能标记 P1–P5 全部完成。

## 2026-09-07 React Query 列表迁移

- 用户要求继续迁移；已固定安装 @tanstack/react-query 5.102.8，根 Provider + 服务端 HydrationBoundary + useInfiniteQuery 接管全部滚动列表。
- 保留一页预取，缓存按分区/来源/游标隔离，关闭无必要自动刷新，不修改 ISR 周期。
- 记录：`docs/development/react-query-lists.md`。依约未测试、未构建、未部署，P5 运行验收仍待完成。

## 2026-09-07 优先启用列表 ISR

- 用户暂停 React Query 迁移，优先实现 SEO roadmap P3。首页和 AI 列表 2 小时 ISR，其余分区及来源列表 6 小时。
- 新增 /api/revalidate 白名单鉴权接口；采集事务成功后可通知 Web，发布失败单独记录，不改变采集结果。
- 记录：`docs/development/list-page-isr.md`。未配置真实密钥或生产 URL，未测试、构建或部署，不能宣称缓存命中已验证；完整 P3 仍未完成。

## 2026-09-07 列表下一页预取

- 首页、六个分区及来源详情共用一页预取：首屏后后台取下一页，触底复用结果，显示后再预取一页。
- 当前未使用 React Query，保持 fetch + IntersectionObserver；后台失败静默，触底重试，离开页面取消请求。按约定未测试或构建。

## 2026-09-07 分区与来源滚动加载

- 六个分区总览及来源详情页接入 PaginatedArticleFeed，首屏 30 条并按范围继续加载；文章按时间，GitHub 当前榜单按排名。
- /api/articles 增加分区与来源白名单；切换来源重置列表和请求，保留重试及手动加载。
- 记录：`docs/development/section-infinite-scroll.md`。按用户要求跳过测试与构建，未部署、未推送，继续当前分支。

## 2026-09-07 首页全部文章与滚动加载

- 用户纠正首页需求：一个全站文章列表，按发布时间倒序、滚动加载，取消六分区分别展示。
- 已改用 signal_articles 首屏 30 条及 /api/articles 游标续取，保留来源链接、新闻详情和独立开源榜入口。
- 记录：`docs/development/home-all-articles.md`。用户要求跳过测试；本轮不运行测试、类型检查、构建或浏览器验收。保持本分支、不部署、不推送。

## 2026-09-07 GitHub Blog 与开源排行榜

- 当前目标：在 `feat/section-rss-feeds` 分离 GitHub Trending 排行榜与 GitHub Blog 文章；用户明确继续本分支。
- Trending 保持原始排名和已有来源 ID；Blog 使用独立 `github-blog` 与官方 `https://github.blog/feed/`。
- 开发记录：`docs/development/github-blog-ranking.md`。GitHub 分离部分通过测试、构建与独立评审；用户随后要求跳过测试，首页按截图改为大标题、说明、横向来源导航与平面列表，新增布局未测试。
- 沿用不部署、不推送、不合并约定；新来源生产门禁未执行，Cron 未添加。

## 2026-09-07 关于页原理小结

- `/about` 新增四步原理小结，手机纵排；“查看原理图”打开 Archify 生成的独立工作流图。
- 开发记录：`docs/development/about-content-flow.md`。构建、类型检查及本次 Biome 通过；图的 9/9 结构校验通过，最终自动截图遇 Chrome 超时，已通过手动浏览器检查补充确认四种桌面尺寸和明暗主题。
- 继续当前 `feat/section-rss-feeds`，不推送、不部署、不合并。

## 2026-09-07 关于、隐私与离站访问

- 在 `feat/section-rss-feeds` 添加 `/about`、`/privacy` 与页脚入口，沿用项目现有配色和风格。
- 用户确认保留离站提示，点击“继续访问”后在当前标签页访问原文。
- 开发文档：`docs/development/about-privacy-pages.md`。77 项 Web 测试、全仓类型检查、生产构建与本次 Biome 通过；桌面/390px 手机明暗主题已复核，真实 GitHub 链接确认在原标签页打开。
- 本次实现与评审完成，后续继续当前分支开发；沿用不部署、不推送、不合并约定。

## 2026-09-07 分区统一时间列表

- 六分区概览移除平台分组，按发布时间混合显示全部当前条目，连续编号、平台图标/链接与最多 240 字符简介；复用现有 RSS 正文兜底。
- 开发文档：`docs/development/section-article-list.md`。Web 77 测试、全仓类型检查、Web 构建与本次 Biome 通过；本地 /ai DOM 已验证，截图工具超时，移动端和主题像素复核待完成。
- 继续 `feat/section-rss-feeds`，不部署、推送或合并；保留用户 next-env.d.ts 修改。

## 2026-09-07 首页顺序列表与分区局部加载

- 在 `feat/section-rss-feeds` 继续实现首页编号列表与平台图标/名称，复用平台页 HotList。
- 六分区标题和平台导航移入共享布局，骨架屏只覆盖文章区；新闻详情保留独立布局。
- 开发文档：`docs/development/home-list-navigation.md`。75 项 Web 测试、全仓类型检查、生产构建、本次文件 Biome 检查及独立评审通过；全仓 lint 仍受既有 82 个未改文件的 CRLF 格式诊断影响。
- 六分区慢加载、390px 手机中断切换/前进后退、明暗主题和新闻详情独立布局已验证；保持当前分支继续开发，不部署或合并。

## 2026-09-06 跳转中间页精简

- 在 `feat/section-rss-feeds` 将 `/out` 收敛为独立信息卡，只显示 AI 热榜标识、离站安全提示、完整目标地址与“继续访问”按钮。
- 保留 URL 安全校验和无效链接返回路径；开发记录见 `docs/development/outbound-page.md`。
- 68 项 Web 测试、类型检查、生产构建与桌面/390px 手机页面检查通过，页面无横向溢出和控制台错误。

## 2026-09-06 文章时间排序与年份

- 在 `feat/section-rss-feeds` 修复文章展示顺序：来源列表、首页各分区及分区 RSS 均按发布时间从新到旧排列；无发布时间的条目置后并保留原有顺序。
- 来源列表日期补充四位年份，不修改抓取任务、数据库结构或平台排名数据。开发记录见 `docs/development/chronological-feed-dates.md`。
- 70 项 Web 测试、类型检查、生产构建、真实新华社页面与新闻 RSS 顺序检查通过；仓库全量 lint 仍受未改文件的既有 CRLF 格式诊断影响。

## 2026-09-06 来源平台图标

- 在 `feat/section-rss-feeds` 为 36 个来源增加本地图标，首页文章来源与六类来源导航复用 `SourceIcon`；不增加运行依赖或第三方页面请求。
- 桌面和 390px 手机分类页已验证图标正常加载且无页面溢出；开发记录见 `docs/development/source-platform-icons.md`。

## 2026-09-06 首页视觉细化

- 原分支 `feat/section-rss-feeds` 继续优化：首页改为响应式分区目录与独立阅读面板，增强标题栏、来源首字标识及元数据层次。
- 69 项 Web 测试、生产构建及桌面/手机明暗主题检查通过。详情见 `docs/development/home-article-list.md`。未部署，后续继续原分支。

## 2026-09-06 首页文章列表与搜索高亮

- 按用户参考图，在 `feat/section-rss-feeds` 将首页从稀疏来源面板改为六分区的紧凑文章列表，显示标题、摘要、时间和真实来源。
- 搜索命中词改为深蓝底白字。沿用现有主题和来源查询，无数据库、部署变化。
- 记录见 `docs/development/home-article-list.md`；页面、69 项 Web 测试、构建和对比度检查已通过，继续在本分支迭代。

## 2026-09-06 文章搜索与分支约定

- 用户要求现在和后续均在原本 `feat/section-rss-feeds` 分支开发，不再新建分支。已切回，搜索改动完整保留。
- 已完成 Pagefind 风格搜索弹窗，搜索标题和摘要，支持防抖、高亮、分页、加载、空态、重试和键盘操作；未部署。
- 开发记录：`docs/development/article-search.md`；全仓类型与测试、Web 构建、真实数据和桌面/手机明暗主题页面验证均通过。

## 2026-09-06 新闻详情补充

- 在 `feat/section-rss-feeds` 实现 `/news/[source]/[slug]` 与新闻总览摘要；slug 以标题和持久化 UUID 组成。
- 云端已应用 `20260906022000_allow_public_signal_article_reads`，公开角色仅能 SELECT 文章；两种公开角色均已验证新闻可读且无修改权限。
- 开发与验证记录：`docs/development/news-article-details.md`。前端尚未部署，继续留在当前分支开发。
- canonical 需要最终 `SITE_URL`；ISR、sitemap、清理后的硬 404/410 继续按既有 SEO roadmap 推进。

## Active objective

在 `feat/section-rss-feeds` 继续未上线开发：保留六个专区 RSS 输出，并完成公开页面的来源导航与口语化文案重构。

## Current state

- 当前开发分支为 `feat/section-rss-feeds`，从已合并的 `origin/master` 创建。本期只增加 Web 端只读 RSS
  Route Handler、测试与文档，不修改 Supabase schema、权限或 Cron。
- 订阅源复用 `hot_items` 与 `source_status` 公共只读查询；每个专区按来源注册表顺序输出，每个来源最多十条，
  不生成跨来源虚假排名或缺失的发布时间。
- 原 `feat/refine-content-navigation` 的 UI 提交已接入当前分支。用户已确认不显示图片、抓取时间、2H/6H
  或内部实现文案；实施记录见
  `docs/development/refine-content-navigation.md`。
- 站名采用与主分区一致的“AI 热榜”；根据最新参考图，来源选择将统一改为标题下方的水平平台导航，
  桌面可换行、移动端可横向滚动。
- 本轮只改 Web 呈现，不修改数据、Cron 或部署配置。UI Skills registry 未暴露指定指南，按
  `frontend-design`、React Aria 现状与仓库 UI quality 清单回退验收。
- 共享 `SectionOverview`、`SectionLoading` 和来源导航已接入；六个分区与 36 个来源详情使用完整平台名，
  文章图片与旧频段组件已删除。站名为“AI 热榜”，加载使用中性灰，交互强调为冷蓝。
- 最新 UI 调整用 `SourceNavigation` 取代桌面侧栏：标题下方直接显示“内容来源”和平台常用名称，AI 区为
  OpenAI、Anthropic、DeepSeek、GLM、Gemini 与 Qwen；首页和分区说明已改为日常中文。
- 全仓格式、lint、类型、API 54 项测试、Web 52 项测试与生产构建通过；首页、六个分区和 `/ai/glm` 的
  本地 HTTP 回归均为 200，未操作可见浏览器。
- 骨架屏已从低对比 `bg-muted animate-pulse` 改为亮/暗独立灰蓝底色与轻扫光，并同步水平来源页面结构；
  新增两项回归测试后 Web 为 52 项，全仓格式、lint、类型、测试和构建继续通过。

- PR #7 已合并到 `origin/master` 的 `1927e8e`。当前分支 `feat/production-launch-roadmap` 从该提交创建，
  只包含生产门禁可靠性修复、权限收敛迁移和上线文档；没有创建前端部署配置。
- 云端 Supabase 项目 `pnjsrihfpyvkhyidzgfq` 已应用财经、游戏、P1 持久化及公开权限收敛四条迁移。
  `hot_items` 与 `signal_articles` 均为 496 条，文章关联空值与来源键错配均为 0；AI 事件两表保持空表，
  没有假数据。
- 六张业务表均启用 RLS。公开角色对五张可读表只有 SELECT，对 P1 三张表没有写、删或 truncate 权限；
  `ingestion_runs` 继续完全不公开。
- 两次完整 `pnpm setup:cron` 都按安全顺序在调度前停止：第一次前 8 路成功后遇到掘金瞬时 503；第二次
  前 26 路成功后遇到金十首条空链接。云端仍为 24 路既有五小时任务和 1 个清理任务，未启用财经、游戏或
  2H/6H 新调度。
- 当前分支让 Feed 解析器跳过缺标题或 Web URL 的单个坏条目，但整份 Feed 无可用项仍失败；Cron 安装器
  只对网络异常及 502/503/504 做 1 秒、3 秒两次有限退避。
- Supabase Security Advisor 只报内部 `ingestion_runs` 无公开策略的预期 INFO；Performance Advisor 的
  两个既有外键索引与新索引未使用提示已记录，当前不做无关优化。
- 最终上线方案记录在 `docs/roadmaps/production-launch.md`：用户明确批准后才实现 Next standalone、容器内
  单实例 `pm2-runtime`、GitHub Actions 不可变镜像、受限 SSH、健康检查和自动回滚。首发不使用 PM2 cluster，
  也不修改 Cloudflare 优选 IP、DNS 或 Dashboard Cache Rules。
- 旧远端 `feat/ai-event-timeline` 基于过时数据模型且只读取 `hot_items`，不直接合并；在 SEO roadmap P2
  基于 `ai_events` 重新整合。

## Next action

在 `feat/section-rss-feeds` 继续后续未上线开发；RSS 与水平来源导航均已实现和验证，暂不发起合并或上线。

## Delivery constraint

不提交或输出 GitHub、Supabase、数据库、Vault、Cloudflare 或 Cron 密钥。不通过网页创建或合并 PR。任何新来源
必须先通过 ECS 上的 Next 采集与业务 PostgreSQL 数据验收，再启用 Cron；部分成功不得绕过[完整验证](AGENTS.md#new-signal-source-gate)。

## 2026-10-04 Workbox cache

- Branch: feat/workbox-cache, based on user-confirmed current origin/master 25ab02d.
- Objective: production SW registration, public HTML fallback, bounded static cache, self-hosted Workbox.
- Document: docs/development/workbox-cache.md.
- Verification: 342 tests, Web types/Biome, 62-page real-data production build, generated SW and real Chrome offline/update checks passed.
- Local Next production homepage registers SW and reloads offline; 13 static assets cached. Linux standalone launch remains CI/deployment validation (Windows generated links returned EPERM).
- Review complete; no accepted implementation follow-ups. No production deployment.
- Feature commit 41e855b published to origin/feat/workbox-cache.
- User explicitly requested direct master integration on 2026-10-04, overriding the usual owner-created PR workflow.
- Local master fast-forwarded to 638c8fd; merged-version regression passed (342 tests and real Chrome SW/offline/update smoke).
- Main checkout dependencies installed from verified offline cache; Web types, changed-file Biome and SW generation passed.
- Next: push master when GitHub TLS connectivity recovers, then verify the remote head. No production deployment requested.
