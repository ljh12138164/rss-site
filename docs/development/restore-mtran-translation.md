# 恢复 MTran 本地翻译并修复流式异常未捕获拒绝

## Background

2026-12-15 凌晨 PR #175 将新闻站英文文章翻译由容器内 `mtranserver@4.0.33` 替换为外部 LLM（主备链路为 Mac 本地 `https://llm.ljhboard.cn/v1` 与 `https://gemini-vercel.ljhboard.cn/v1`）。上线后在 08:41 出现 `TimeoutError`（Mac 本地模型同时承担软架多语种回填且受跨网隧道延迟影响，超过 25s 超时）与 `translation upstream HTTP 503`，同时因 `getOrStartArticleStream` 未给后台 `promise` 挂拒收处理，每次流式翻译失败都会在服务端抛出 `unhandledRejection`。

用户确认恢复稳定的 `mtranserver` 本地离线翻译方案，并一并修复流式翻译失败时的未捕获拒绝问题。

## Scope

- 完整回退 PR #175（`3e7e5f9`）：恢复 `Dockerfile` 中 `mtranserver@4.0.33` 运行时与 `prepare-translation.mjs` 启动校验、恢复 `compose.yaml` 的 `mtran-data` 持久化卷、恢复 `apps/web/next.config.ts` 的 `serverExternalPackages` 配置及 `deploy/runtime.env.example`，恢复 `apps/web/lib/article-translation.ts` 与测试。
- 在 `apps/web/lib/article-translation.ts` 的 `getOrStartArticleStream` 中为后台 `promise` 添加非吞错拒收处理，避免 `translateArticleStream` 报错时触发全局 `unhandledRejection`（同时保留 `translateArticleOnce` 的异常抛给调用方）。
- 在 `apps/web/lib/article-translation.ts` 与 `apps/web/scripts/prepare-translation.mjs` 中将 `mtranserver@4.0.33` 调优为当前版本生效的最高性能配置（忽略标点全角与分句排版质量）：
  - 扩展 `apps/web/types/mtranserver.d.ts` 本地类型声明；
  - 检测本地 `records.json` 与 `en_zh/` 模型已缓存时默认开启 `enableOfflineMode: true`，跳过冷启拉取远程 `records.json` 与 `downloadModel` 磁盘 SHA-256 校验；
  - `workerIdleTimeout` 由 `300` 调整为 `604800`（7 天，且低于 32 位 `setTimeout` 上限；`0` 会立即销毁引擎），让 Bergamot WASM 与 `en_zh` 模型保持常驻；
  - 在 `import('mtranserver')` 前置 `MT_CACHE_SIZE ??= '2048'` 并传入 `cacheSize: 2048`（规避包内 `init_cache` 导入期读取默认 `cacheSize` 的问题）；
  - 设置 `maxSentenceLength: 2048`、`fullwidthZhPunctuation: false`，并去掉 `translateArticle` 末尾对已完成逐块 `renderArticleContent` 清洗结果的重复全量清洗。
- 在 `apps/web/lib/article-translation.test.ts` 中新增流式失败不产生 `unhandledRejection` 与本地缓存模型走离线/高性能参数的回归测试。

## Out of scope

- 不修改前端阅读器流式读取逻辑与 Redis 缓存键结构。
- 不改动数据库结构、Cron 调度或其它服务配置。

## Acceptance criteria

- 英文文章与 AI 事件翻译重新使用容器内 `mtranserver@4.0.33`，并以常驻引擎、离线直读、扩大语句缓存及关闭全角/长句重分等方式获得当前版本最高吞吐配置（`mtranserver` 内部 Bergamot WASM 默认已使用 `beam-size: 1`、`skip-cost: true`、`gemm-precision: int8shiftAlphaAll`）。
- `translateArticleStream` 遇到翻译报错时返回 `{ type: 'error' }` 流事件且不触发 `unhandledRejection`。
- `pnpm lint`、`pnpm check-types`、`vitest run lib/article-translation.test.ts`、`pnpm --filter @rss-site/web build` 及 `deploy/server/test-release-packaging.py` 全部通过。

## Feasibility

可直接回退且与现有生产数据卷兼容：`compose.yaml` 保留 `mtran-data:/app/data/mtran`，启动命令 `bun --smol` 与容器 `mem_limit: 1g` 保持不变。

## Implementation

- 精确回退 PR #175 的 6 个改动文件。
- `apps/web/lib/article-translation.ts`、`apps/web/types/mtranserver.d.ts`、`apps/web/scripts/prepare-translation.mjs`：补充 `void promise.catch(() => undefined)`，并将 `mtranserver` 设为离线直读 + 7 天常驻 + `2048` 缓存与长句阈值 + 关闭中文全角标点后处理，同时去除正文译文汇总阶段的重复全量 `renderArticleContent` 调用。
- `apps/web/lib/article-translation.test.ts`：新增 `unhandledRejection` 监听器断言测试及 `hasCachedModel` 离线高性能参数测试。

## Verification

- `pnpm lint`（`biome check .`）：453 个文件 0 错误、0 警告（2 条既有 `sitemap.test.ts` info）。
- `pnpm check-types`：`@rss-site/signals`、`@rss-site/api`、`@rss-site/web` 3/3 通过。
- `pnpm --filter @rss-site/web exec vitest run lib/article-translation.test.ts lib/hono-app.test.ts components/article-translation.interaction.test.tsx`：3 个测试文件 27/27 通过（其中 `article-translation.test.ts` 12/12 通过）。
- `pnpm --filter @rss-site/web build`：Next.js 生产构建、`generate-early-hints` 与 `generate-service-worker` 通过。

## Risks

- `mtranserver` 在容器启动与首次翻译时仍会在 `rss-site-web-1` 内占一部分常驻内存（当前容器限额 `1 GiB`），建议继续留意生产 Swap 水位；本任务无后续开发待办，不单独创建空 roadmap。

## 后续内存优化：按实际空闲回收

本地翻译默认在最后一个 MTran 调用结束 600 秒后回收，下一次未命中缓存的翻译会重新加载 WASM 与持久化模型。翻译活跃期间保留引擎，不改结果缓存、新闻事件 Worker 或容器限额。`mtranserver@4.0.33` 自己的定时器在翻译开始前计时；保留其原有 7 天兜底，应用在没有进行中调用时只回收原生引擎，保留已初始化的模型元数据，避免联机模式在下次翻译时重复拉取模型清单。若实测发现重载影响首个请求延迟，可在运行环境设置 `RSS_TRANSLATION_ENGINE_IDLE_SECONDS=0`，恢复只有 7 天兜底的行为。

上线前在相同模型和容器限额下，分别记录首次未缓存翻译、十分钟空闲后的内存与 Swap、随后首次未缓存翻译的耗时。内存是否立即归还操作系统取决于运行时及页面回收，不能只以定时器是否执行推算节省量。
