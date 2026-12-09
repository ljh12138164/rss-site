# 修复新闻事件批处理尾部超时与摘要 JSON 格式错误

## Background

Mac（Apple M4 / 16GB）当前以 `Qwen3.5-9B-Q4_K_M.gguf`（`qwen3.5-9b`）为新闻事件和自动摘要提供推理服务。排查 Arize Phoenix（`phoenix.db`）与 `bifrost` 日志发现，`news.decide` 正常耗时 P50 仅 `9.1s`（P90 `11.6s`、`>=44s` 为 `0` 次），但有大量请求在耗时 `<15s`（甚至 `175ms`、`834ms`、`4.0s`）时以 `The operation timed out.` 失败。

根因如下：
1. **批次尾部预算截断**：`processNewsEventBatch()` 使用 `90s` 批次截止时间，但循环条件仅要求 `Date.now() < deadline - 1000`，同时把 `AbortSignal.timeout(Math.min(deadline - Date.now(), 45_000))` 传给单条处理。每批末尾只剩 `1–15s` 时仍会继续领新任务并下发短超时，导致正常请求被强制中止、`failures` 计数累加、进入退避重试且接口返回 `503`。
2. **`news.summarize` 9B 慢路径与 JSON 语法错误**：长文摘要（最大 `4500` 字符）在 9B 上 P95 为 `37.4s`，少数会触及 `45s` 单条上限；另有 `35/225` 次失败因未传 `response_format` 导致漏写 `keyPoints` 闭合 `]` 或输出非 JSON 文本。

## Scope

- 调整 [news-event-processing.ts](../../apps/web/lib/news-event-processing.ts) 的批次循环准入与单条超时：保留 `90s` 准入窗口，首条之后的任务仅在剩余预算 `>= 25s` 时启动，每条任务固定使用完整 `60s` 超时（低于 `2` 分钟租约和 `180s` `pg_net` 调度超时），不再被批次剩余时间截断。
- 在 [news-event-model.ts](../../apps/web/lib/news-event-model.ts) 中为 `summarizeNews` 补充 `response_format: { type: 'json_schema', ... }` 并放宽 `max_tokens` 至 `420`，为 `decideNews` 补充 `response_format: { type: 'json_object' }`。
- 新增单元测试 [news-event-processing.test.ts](../../apps/web/lib/news-event-processing.test.ts) 覆盖上述边界。

## Out of scope

- 不回退 Mac 上的 `qwen3.5-9b` 模型权重（继续保留 9B）。
- 不修改数据库表结构、迁移或 `deploy/server/business-jobs.json` 调度配置。

## Acceptance criteria

- 批次剩余时间不足 `25s` 时平滑结束本批，不再领取注定超时的尾部任务；已启动任务拥有完整 `60s` 单条超时，不再因批次剩余时间缩短而触发 `retries`。
- `replayStoredSuggestions()` 即使耗时较长，每批仍至少处理第 1 条任务。
- `summarizeNews` 请求携带严格 `json_schema` 与 `max_tokens: 420`，`decideNews` 携带 `json_object`。
- 全仓 `pnpm lint`、`pnpm check-types`、`pnpm test` 与 Web 生产构建通过；无未解决阻塞评审项，无范围外后续工作（不新建空 roadmap）。

## Feasibility

- `pg_net` 调度超时为 `180,000ms`（[001-business-cron.sql](../../deploy/postgres/migrations/001-business-cron.sql)），Worker 租约与输入行租约均为 `2` 分钟且每条启动前续租，因此 `90s` 准入上限 + `25s` 预留 + `60s` 单条超时最坏总耗时约 `125s`，完全落在安全边界内。
- 已在 Mac `bifrost` + `llama-server`（`qwen3.5-9b`）实测 `response_format.type = 'json_schema'` 返回 HTTP `200`。

## Implementation

- [news-event-processing.ts](../../apps/web/lib/news-event-processing.ts)：引入 `BATCH_ENTRY_BUDGET_MS = 90_000`、`BATCH_MIN_REMAINING_MS = 25_000`、`ITEM_TIMEOUT_MS = 60_000`，将循环条件改为 `count < 8 && (count === 0 || Date.now() < deadline - BATCH_MIN_REMAINING_MS)`，并使用 `AbortSignal.timeout(ITEM_TIMEOUT_MS)`。
- [news-event-model.ts](../../apps/web/lib/news-event-model.ts)：`summarizeNews` 增加 `news_summary` 严格 `json_schema` 并将 `max_tokens` 调至 `420`；`decideNews` 增加 `response_format: { type: 'json_object' }`。
- [news-event-processing.test.ts](../../apps/web/lib/news-event-processing.test.ts)：验证 `25s` 剩余门槛、首条保底执行、`60s` 完整超时和请求载荷。

## Verification

- `pnpm exec biome check --write apps/web/lib/news-event-model.ts apps/web/lib/news-event-processing.ts apps/web/lib/news-event-processing.test.ts` 与全仓 `pnpm lint`（`435` 文件，`0` 错误）通过。
- `pnpm check-types`：`3/3` 包（`@rss-site/signals`、`@rss-site/api`、`@rss-site/web`）全部通过。
- `pnpm test`：`@rss-site/signals` `9/9`、`@rss-site/api` `131/131`、`@rss-site/web` `284 passed | 25 skipped`（共 `424` 项通过；含新增 `lib/news-event-processing.test.ts` `3/3`；`25` 项为依赖外部 PostgreSQL/Redis 环境变量的集成测试未在本地连接运行，将由 GitHub Actions CI 验证）。
- `pnpm --filter @rss-site/web build`：Next.js 16.3.4 生产构建、`13/13` 静态页、`early-hints` 与 `sw.js` 全部通过。
- 实测 Mac `bifrost`（`127.0.0.1:8090/v1/chat/completions`）转发 `qwen3.5-9b` 支持 `response_format.type = 'json_schema'`（HTTP `200`）。

## Risks

- 保留 `qwen3.5-9b` 时每分钟批次吞吐仍受 Mac 推理速度限制（约 `13–15 tok/s`），且生产库已有因历史超时进入指数退避的文章将在各自 `retry_at` 到期后自动恢复处理。
- 修复上线需合并至 `master` 并由部署流程发布到 ECS；若少数极长新闻在 9B 下仍超过 `60s`，再考虑切回 `qwen3.5-4b-chat`。
