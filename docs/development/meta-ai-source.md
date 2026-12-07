# Meta AI Blog 接入 AI 分区

## Background

[Meta AI Blog](https://ai.meta.com/blog/) 发布 Meta AI 研究突破、开源模型（如 Segment Anything、DINOv3、Muse 等）与工程实践文章。上游 RSSHub 原有 `/meta/ai/blog` 路由仅返回列表 GraphQL 接口的摘要字段（近期多数条目为空字符串）、硬编码排除了部分条目、且在 `research_area` 为空时输出 `[""]` 分类。

我们在基于 `upstream/master`（`9eb89b934c`）的分支 `fix/meta-ai-blog`（提交 `9b807371db`）修复了 `/meta/ai/blog` 的全文抓取与视频还原，并同步 cherry-pick 至自建主实例 `ljh12138164/RSSHub` `master`（`2a58653932`），[`https://rss.ljhboard.cn/meta/ai/blog`](https://rss.ljhboard.cn/meta/ai/blog) 已上线可用。

## Scope

- 在 `packages/signals` 注册 `meta-ai` 至 `ai` 分区，使用自建 RSSHub 路径 `/meta/ai/blog`，单次采集上限 `12`，遵循九小时轮询节奏（`cronSchedule: '18 0,6,12,18 * * *'`，对应生产任务 `18 0-23/3 * * *`、`utcHourModulo9: 0`）。
- 复用 `SiMeta` 图标与中英文来源简介；在 `apps/web/lib/article-content.ts` 为 `https://ai.meta.com/blog/*` 放行 `ai.meta.com`、`fbcdn.net`、`fbsbx.com` 图片及视频/音频宿主媒体。
- 新增 `deploy/postgres/migrations/039-meta-ai-source.sql`，将 `034-vgc-source.sql` 改为 superseded 占位注释，同步更新 `deploy/postgres/baseline.sql`、`deploy/server/business-jobs.json` 与 `deploy/server/verify-release-runtime` 夹具。

## Out of scope

- 不新增页面或 UI 交互，沿用既有 `/ai/meta-ai`、文章阅读页与 `/feeds/meta-ai.xml`。
- 不修改现有 `technology` 分区的 `meta-engineering`（`https://engineering.fb.com/feed/`）。
- 不从工具直接向上游 `DIYgod/RSSHub` 创建或合并 PR，也不自动合并 `rss-site` PR。

## Acceptance criteria

- 自建实例 `https://rss.ljhboard.cn/meta/ai/blog?limit=1` 与默认路由（12 篇）均返回 HTTP 200 及完整正文。
- 正式 `ingestSignal` 与 `renderArticleContent` 实测 12 篇均具备唯一链接、合法 `pubDate`、非空正文，并保留 `fbcdn.net`/`fbsbx.com` 正文配图与可播放 `<video controls>`。
- `pnpm format:check`、`pnpm lint`、`pnpm check-types`、`pnpm test`、`pnpm build` 与 `render-cron-sql.mjs` 全部通过。
- 合并后由 ECS 发布门禁自动试抓、校验并增量激活 `signal-ingest-meta-ai`。

## Feasibility

可行。Meta AI Blog 列表 GraphQL 与文章详情页对匿名请求返回 HTTP 200，正文统一位于 `div._amgj`，视频存储在 `div._amg5` 与正文 `<video data-src>` 中并托管于 `fbcdn.net` / `fbsbx.com`。采用服务端域白名单 `['ai.meta.com', 'fbcdn.net', 'fbsbx.com']` 与既有 `supportsHostedMedia` 清洗规则即可安全还原图片与 `<video controls>`，无需新增依赖或设计变更。

## Implementation

- `packages/signals/src/index.ts` & `packages/signals/src/index.test.ts`：新增 `meta-ai` 源定义（`aiSources` 由 34 增至 35，总源数由 132 增至 133）并更新单测。
- `apps/web/components/source-icon.tsx`、`apps/web/messages/en.json`、`apps/web/messages/zh-CN.json`：添加 `meta-ai` 品牌图标与双语简介。
- `apps/web/lib/article-content.ts` & `apps/web/lib/article-content.test.ts`：放行 `ai.meta.com/blog/*` 的 `ai.meta.com`、`fbcdn.net`、`fbsbx.com` 图片与视频，并补充白名单隔离单测。
- `deploy/postgres/` & `deploy/server/`：新增 `039-meta-ai-source.sql`，将 `034` 改为 superseded 注释，更新 `baseline.sql`，由 `export-server-jobs.ts` 重新导出 `business-jobs.json`（含 `meta-ai` 及 137 个业务任务校验），更新 `verify-release-runtime` 夹具（137 业务任务 / 139 `cron.job`）。
- 本次无需要拆分落盘的接受范围外后续项，无需新建 roadmap。

## Verification

- 自建 RSSHub（`ljh12138164/RSSHub` `master` @ `2a58653932`，Vercel 部署状态 `success`）：
  - `https://rss.ljhboard.cn/meta/ai/blog?limit=1` 返回 HTTP 200（15,812 bytes，1 篇）。
  - `https://rss.ljhboard.cn/meta/ai/blog` 返回 HTTP 200（256,583 bytes，12 篇）。
- 正式 `ingestSignal` + `renderArticleContent` 内存全量校验（12/12 篇）：`dupCount: 0`、`invalidDates: 0`、`emptyHtml: 0`、`minTextLen: 2251`、`maxBodyBytes: 42502`、`totalImgs: 57`、`totalVideos: 23`、`blockedMediaSamples: []`。
- 本地门禁：`pnpm format:check`、`pnpm lint`、`pnpm check-types`、`pnpm test`、`pnpm build`、`CRON_SECRET=ci-cron-only node apps/web/scripts/render-cron-sql.mjs` 均通过（数据库/Redis 集成测试在 CI 完整 PostgreSQL 18 环境执行）。

## Risks

- Meta AI 官网文章页依赖 `fbcdn.net` / `fbsbx.com` 签名媒体 URL 或页面类名（`div._amgj` / `div._amg5`），若上游前端改版或签名过期，需在 RSSHub 同步适配；上线初期由 ECS 自动门禁验证通过后才会激活抓取任务。
- 备用实例 `ljh-project/RSSHub`（`rss1.ljhboard.cn`）尚未同步该提交，`meta-ai` 当前仅走主实例 `rss.ljhboard.cn`。
