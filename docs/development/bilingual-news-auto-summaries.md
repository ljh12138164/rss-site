# 新抓取新闻自动生成中英双语摘要

## Background

此前新闻区自动摘要（[news-auto-summaries.md](./news-auto-summaries.md)）仅由后台 `news-events` 任务在 `qwen3.5-9b` 上生成简体中文摘要，英文界面打开新抓取新闻时只能点击按需生成（调用外部 `ai-base` 服务）。用户希望后续**新抓取入库或改稿更新的新闻**在后台直接一次性生成中英双语（`zh-CN` 与 `en`）摘要，不回填历史已完成文章。同时 Mac 端推理模型已切换为 `MiniCPM5-15B-A2.5B`，同步更新 `news-event-model.ts` 中的模型名。

## Scope

- 将 [news-event-model.ts](../../apps/web/lib/news-event-model.ts) 的新闻模型名由 `qwen3.5-9b` 切换为 `MiniCPM5-15B-A2.5B`（`openpick-embed` 向量模型保持不变）。
- 将 [news-event-model.ts](../../apps/web/lib/news-event-model.ts) 的 `summarizeNews` 改为单次严格 `json_schema` 调用同时输出简体中文（`zh`）与英文（`en`）摘要，并将 `max_tokens` 放宽至 `800`，以 `{ "zh-CN": ..., "en": ... }` 存入现有 `private.news_article_summaries.result`（`jsonb`）。
- 在 [article-summary-result.ts](../../apps/web/lib/article-summary-result.ts) 新增 `BilingualNewsSummary`、`isBilingualNewsSummary` 与向后兼容提取器 `extractNewsSummary(value, locale)`：双语新记录按语言读取对应摘要；旧版单语 `{ overview, keyPoints, basis }` 记录在 `zh-CN` 下照常返回，在 `en` 下返回 `null`。
- 更新 [news-summary-cache.ts](../../apps/web/lib/news-summary-cache.ts) 与 `GET /api/news/summary/:id`（[hono-app.ts](../../apps/web/lib/hono-app.ts)）支持可选 `?locale=` 查询参数（默认 `zh-CN`，保持中文 Redis 键 `rss-site:news-summary:${id}:${revision}` 不变，英文使用 `rss-site:news-summary:en:${id}:${revision}`）。
- 在 [article-summary.tsx](../../apps/web/components/article-summary.tsx) 移除 `locale !== DEFAULT_LOCALE` 限制，使英文界面浏览新新闻时同样自动读取预生成摘要；若旧文章返回 `null`，保留原有的按需生成按钮作为回退。
- 更新并补充 [news-event-processing.test.ts](../../apps/web/lib/news-event-processing.test.ts)、[news-event.database.test.ts](../../apps/web/lib/news-event.database.test.ts)、[hono-app.test.ts](../../apps/web/lib/hono-app.test.ts) 与 [article-summary.interaction.test.tsx](../../apps/web/components/article-summary.interaction.test.tsx)。

## Out of scope

- 不回填或重跑历史已完成的 `private.news_article_summaries` 记录（生产存量约 1,322 条仍保留单语中文）。
- 不新增数据库迁移（`037-news-article-summaries.sql` 的 `result jsonb` 列及入库触发器已满足需求）。
- 不修改现有摘要卡片视觉布局或外部 `ai-base` 按需生成接口。

## Acceptance criteria

- 新入库或改稿触发的新闻自动摘要在单次 `MiniCPM5-15B-A2.5B` 调用内生成 `zh-CN` 与 `en` 两份摘要，缺少任一语言时判定为无效摘要并触发既有退避重试。
- `GET /api/news/summary/:id` 无 `locale` 参数时默认按 `zh-CN` 读取；`?locale=en` 返回英文摘要；非法 `locale` 返回 `400`。
- 历史单语中文行在中文界面正常展示、在英文界面返回 `null` 并支持回退点击按需生成。
- 全仓 `pnpm lint`、`pnpm check-types`、`pnpm test` 及 `pnpm --filter @rss-site/web build` 全部通过；无范围外后续事项（不新建空 roadmap）。

## Feasibility

- 已在 Mac `llm.ljhboard.cn/v1/chat/completions` 实测 `MiniCPM5-15B-A2.5B` 内联嵌套 `json_schema`（`zh` + `en`，不使用 `$ref`）：返回 HTTP `200`，耗时 `13.2s`（`198` completion tokens），远低于 `ITEM_TIMEOUT_MS = 60_000`。
- `private.news_article_summaries.result` 为无结构约束的 `jsonb`，写入双语对象无需任何表结构变更，且对旧数据完全只读兼容。

## Implementation

- [article-summary-result.ts](../../apps/web/lib/article-summary-result.ts)：定义 `BilingualNewsSummary`、`isBilingualNewsSummary` 与 `extractNewsSummary`。
- [news-event-model.ts](../../apps/web/lib/news-event-model.ts)：抽取共享 `summaryLocaleSchema`，更新 `summarizeNews` 提示词、`bilingual_news_summary` schema 与 `max_tokens: 800`。
- [news-summary-cache.ts](../../apps/web/lib/news-summary-cache.ts) & [hono-app.ts](../../apps/web/lib/hono-app.ts)：`readNewsSummary(id, locale)` 与 `newsSummaryQuery` 校验。
- [article-summary.tsx](../../apps/web/components/article-summary.tsx)：英文与中文共用自动预取分支（中文不附带 query 参数，英文传 `?locale=en`）。

## Verification

- `pnpm lint`（Biome 检查 `435` 个文件，`0` 错误）与 `pnpm check-types`（`3/3` 包：`@rss-site/signals`、`@rss-site/api`、`@rss-site/web`）全部通过。
- `pnpm test`：`@rss-site/signals` `9/9`、`@rss-site/api` `131/131`、`@rss-site/web` `291 passed | 25 skipped`（共 `431` 项通过，含 `news-event-processing.test.ts` `5/5`、`hono-app.test.ts` `11/11`、`article-summary.interaction.test.tsx` `8/8`；`25` 项为依赖外部 PostgreSQL/Redis 环境变量的集成测试，将由 GitHub Actions CI 运行）。
- `pnpm --filter @rss-site/web build`：Next.js 16.3.4 生产构建、`13/13` 静态页、`early-hints` 与 `sw.js` 全部通过。
- 实测 Mac `llm.ljhboard.cn/v1/chat/completions`（`MiniCPM5-15B-A2.5B`）返回 `bilingual_news_summary` 严格 `json_schema` 为 HTTP `200`（耗时 `13.2s`，`198` completion tokens）。

## Risks

- 生成双语摘要使单篇 `news.summarize` 输出 token 约翻倍，在定时抓取新稿集中入队时，会略微延长同批后台新闻事件回填的排队时间（但仍在 `60s` 单项超时内，且摘要队列空闲时不影响事件回填）。
- 本次变更无范围外遗留后续工作，不新建独立 roadmap。

## 2026-12-17: Baidu trend cards

Baidu hot search is a list of trend cards. In the seven-day production sample, 525 cards entered automatic summarization and all were skipped as too short. Migration 045 keeps them out of the automatic queue at ingestion, and retires only pending Baidu jobs without removing articles or completed results. Other sources, the news-event timeline, and manual summaries keep their previous behavior.
