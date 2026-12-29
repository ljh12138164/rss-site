# 修复 web-nitro 迁移遗留缺陷（Umami、翻译、多语言与 404/Manifest）

## Background

2026-12-22 切换至 Go API + Bun/Nitro SSR（PR #189/#190）后，线上排查发现 6 项回归：

1. **Umami 统计采集归零**：`apps/web-nitro/src/shims/next-script.tsx` 丢弃了 `data-*` 属性且直接跳过无 `src` 的内联脚本，导致 `/stats/script.js` 拿不到 `data-website-id` 而静默退出，`window.umamiBeforeSend` 爬虫与 `/out` 过滤器也未执行。
2. **线上文章/事件翻译全部失败**：`apps/web-nitro/server/lib/mtran.ts` 将 `engine.translate('en', 'zh', text, html)` 参数顺序写反为 `engine.translate(text, 'en', 'zh', html)`；此外 `splitBlocks` 正则与前端 `splitHtmlBlocks` 不一致、误翻 `<pre>`/`<math>`、有正文时仍发送 `summary` 覆盖流式正文，且 Go API `HandleTranslateArticle` 未经 `content.SanitizeArticleHTML` 直接向 SSR 发送原始 `content_html`。
3. **站点语言切换失效与 `/following` 富文本插值缺失**：`apps/web-nitro/src/shims/next-intl.tsx` 优先读取静态 `i18n` 忽略了 `NextIntlClientProvider` 的动态 `locale`/`messages`，且 `fn.rich` 未对标签内 `{count}` 做插值。
4. **未知路径返回 HTTP 200（软 404）与 `/manifest.webmanifest` 缺失**：`apps/web-nitro/src/entry-server.tsx` 末尾缺少 `else { status = 404 }`，且未注册 `/manifest.webmanifest` 及 `<link rel="manifest">`。
5. **响应安全头重复**：Go `httpx.SecurityHeaders` 与 `entry-server.tsx` 重复写入 6 个安全响应头。
6. **总结错误文案未命中前端 i18n 映射**：Go `HandleSummarize` 返回的 `404`/`413`/`422`/`503` 文案与 `article-summary.tsx` 的 `SUMMARY_ERROR_KEYS` 不一致（线上总结服务本身不可用由配套仓库 `ai-base` 的 PR 同步修复）。

## Scope

- 修复 `apps/web-nitro/src/shims/next-script.tsx`、`apps/web-nitro/src/shims/next-intl.tsx`、`apps/web-nitro/src/components/site-language.tsx`、`apps/web-nitro/src/entry-server.tsx`。
- 修复 `apps/web-nitro/server/lib/mtran.ts` 与 `apps/web-nitro/server/routes/internal/translate/{article,event}.post.ts`。
- 修复 `apps/api-go/internal/api/api.go`、`apps/api-go/internal/feeds/feeds.go`、`apps/api-go/cmd/rss-api/main.go`。
- 补充 Go 单测与 `deploy/server/verify-release-runtime` 端到端断言（manifest、404、无重复安全头、实时翻译接口）。

## Out of scope

- `ai-base` 仓库内总结模型与 Cloudflare Workers AI 降级修复（在 `ljh12138164/ai-base` 独立 PR 中完成）。
- 保留用户工作区未跟踪的 `docs/audits/2026-12-07-sql-read-write-splitting-review.md` 与 `docs/labs/`。

## Acceptance criteria

- Umami `<script id="umami-before-send">` 与 `<script id="umami-analytics" data-website-id="..." data-before-send="umamiBeforeSend">` 正确挂载并恢复上报。
- `/api/articles/translate`（JSON 与 NDJSON）及 `/api/events/translate` 正常返回中文译文，且保留 `<pre>`/`<math>` 与双语分块对齐。
- 切换简体中文 / English 实时更新全站文案与 `useSiteLocale()`，`/following` 正确显示已关注数量。
- 未知路径返回 `404`，`/manifest.webmanifest` 返回 `200 application/manifest+json`，HTML 响应无重复安全头。
- Go 单测、前端构建、类型检查与 CI `verify` 全数通过。

## Feasibility

全部修复位于既有 Go API 与 `web-nitro` 兼容层内，无新增依赖、无数据库迁移、无基础设施变更，可行性明确。

## Implementation

- `next-script.tsx` 透传所有 `data-*` 属性并支持无 `src` 内联脚本按序同步挂载。
- `mtran.ts` 修正 `engine.translate('en', 'zh', text, html)` 参数顺序，复用 `splitHtmlBlocks` 与 `looksLikeEnglish`，跳过 `<pre>`/`<math>`，仅在无正文时翻译摘要，并在 Go 侧先执行 `content.SanitizeArticleHTML`（缓存版本升级至 `mtran-4.0.33-en-zh-v2`）。
- `next-intl.tsx` 优先采用 `NextIntlClientProvider` 提供的 `locale`/`messages`，并在 `fn.rich` 标签内容中插值标量参数；`site-language.tsx` 在 SSR 快照复用 `useInitialData()?.locale`。
- `entry-server.tsx` 补齐 `else { status = 404 }`、`<link rel="manifest" href="/manifest.webmanifest" />`，并与 `apps/web-nitro/nitro.config.ts` 一并移除与 Go `SecurityHeaders` 重复的 6 个响应头；Go API 新增 `GET /manifest.webmanifest`（含 `HEAD`）并对齐 `HandleSummarize` 错误文案。

## Verification

- `cd apps/api-go && go vet ./... && go test ./...`：通过（含新增 `TestHandleManifest`、`TestHandleSummarizeErrorMessages`）。
- `pnpm --filter @rss-site/web-nitro build`：通过（`tsc --noEmit` + Vite/Nitro build + `sw.js` 生成）。
- `pnpm check-types`、`pnpm test`：通过。
- `pnpm exec biome check`（全部改动 TS/TSX 文件）：0 error。
- Bun 自检脚本验证 `shouldTranslateHtmlBlock`、`splitHtmlBlocks`、`NextIntlClientProvider` 切换 `zh-CN`/`en` 与 `t.rich` 插值均通过。
- CI `verify-release-runtime` 覆盖 `/manifest.webmanifest`、`404`、单次 `X-Frame-Options` 与真实容器内 `POST /api/articles/translate`。

## Risks

- 无衍生跟进项（无 roadmap）。
- `POST /api/articles/translate` 在容器冷启动或大文章翻译时受 `ssr` 容器 `512m` 内存限制，需依赖 CI `verify-release-runtime` 与上线后实测确认。
