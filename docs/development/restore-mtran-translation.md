# 恢复 MTran 本地翻译并修复流式异常未捕获拒绝

## Background

2026-12-15 凌晨 PR #175 将新闻站英文文章翻译由容器内 `mtranserver@4.0.33` 替换为外部 LLM（主备链路为 Mac 本地 `https://llm.ljhboard.cn/v1` 与 `https://gemini-vercel.ljhboard.cn/v1`）。上线后在 08:41 出现 `TimeoutError`（Mac 本地模型同时承担软架多语种回填且受跨网隧道延迟影响，超过 25s 超时）与 `translation upstream HTTP 503`，同时因 `getOrStartArticleStream` 未给后台 `promise` 挂拒收处理，每次流式翻译失败都会在服务端抛出 `unhandledRejection`。

用户确认恢复稳定的 `mtranserver` 本地离线翻译方案，并一并修复流式翻译失败时的未捕获拒绝问题。

## Scope

- 完整回退 PR #175（`3e7e5f9`）：恢复 `Dockerfile` 中 `mtranserver@4.0.33` 运行时与 `prepare-translation.mjs` 启动校验、恢复 `compose.yaml` 的 `mtran-data` 持久化卷、恢复 `apps/web/next.config.ts` 的 `serverExternalPackages` 配置及 `deploy/runtime.env.example`，恢复 `apps/web/lib/article-translation.ts` 与测试。
- 在 `apps/web/lib/article-translation.ts` 的 `getOrStartArticleStream` 中为后台 `promise` 添加非吞错拒收处理，避免 `translateArticleStream` 报错时触发全局 `unhandledRejection`（同时保留 `translateArticleOnce` 的异常抛给调用方）。
- 在 `apps/web/lib/article-translation.test.ts` 中新增流式失败不产生 `unhandledRejection` 的回归测试。

## Out of scope

- 不修改前端阅读器流式读取逻辑与 Redis 缓存键结构。
- 不改动数据库结构、Cron 调度或其它服务配置。

## Acceptance criteria

- 英文文章与 AI 事件翻译重新使用容器内 `mtranserver@4.0.33`（`cacheSize: 32`）。
- `translateArticleStream` 遇到翻译报错时返回 `{ type: 'error' }` 流事件且不触发 `unhandledRejection`。
- `pnpm lint`、`pnpm check-types`、`vitest run lib/article-translation.test.ts`、`pnpm --filter @rss-site/web build` 及 `deploy/server/test-release-packaging.py` 全部通过。

## Feasibility

可直接回退且与现有生产数据卷兼容：`compose.yaml` 保留 `mtran-data:/app/data/mtran`，启动命令 `bun --smol` 与容器 `mem_limit: 1g` 保持不变。

## Implementation

- 精确回退 PR #175 的 6 个改动文件。
- `apps/web/lib/article-translation.ts`：`getOrStartArticleStream` 内补充 `void promise.catch(() => undefined)`。
- `apps/web/lib/article-translation.test.ts`：新增 `unhandledRejection` 监听器断言测试。

## Verification

- `pnpm lint`（`biome check .`）：453 个文件 0 错误、0 警告。
- `pnpm check-types`：`@rss-site/signals`、`@rss-site/api`、`@rss-site/web` 3/3 通过。
- `pnpm --filter @rss-site/web exec vitest run lib/article-translation.test.ts`：11/11 通过（含新增流式翻译失败不触发 `unhandledRejection` 断言测试）。
- `pnpm --filter @rss-site/web build`：Next.js 生产构建、`generate-early-hints` 与 `generate-service-worker` 通过。
- `wsl python3 deploy/server/test-release-packaging.py`：11/11 通过。

## Risks

- `mtranserver` 在容器启动与首次翻译时仍会在 `rss-site-web-1` 内占一部分常驻内存（当前容器限额 `1 GiB`），建议继续留意生产 Swap 水位；本任务无后续开发待办，不单独创建空 roadmap。
