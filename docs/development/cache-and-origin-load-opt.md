# 缓存命中与回源负载优化

## Background

2026-12-14 对照生产 ECS（2 vCPU / 1.68 GiB RAM，Swap 1.76 GiB，load 1.50）与 Cloudflare 24 小时边缘统计发现：

- `news.ljhboard.cn/api/img` 在 24 小时内出现 `565` 次 `504` 与 `249` 次 `502`（近 2.5 小时 Nginx 日志失败率约 24%），主因是 `compose.yaml` 中 `IMGPROXY_CONCURRENCY=1` 且 `IMGPROXY_DOWNLOAD_TIMEOUT=8` 导致慢图源单线程阻塞队列。
- 近 2.5 小时 5,000 条 Nginx 回源日志中，文章详情 `410 Gone` 占 `194` 次；因 `proxy.ts` 对 `410` 返回 `Cache-Control: no-store`，爬虫重复扫描已移除/过期文章时持续回源查询 PostgreSQL。
- Cloudflare 侧海外配置规则开启了全站 `rocket_loader: true`，并在 Cache Rules 中遗漏了部分静态站与软架多语言路径（已在 Cloudflare 边缘侧同步处理）。

## Scope

- 在 `compose.yaml` 中将 `imgproxy` 并发从 `1` 恢复到 `2`，并将上游下载超时从 `8s` 收紧至 `5s`（保留 `320m` 内存硬限制与 `IMGPROXY_TIMEOUT=10`）。
- 在 `apps/web/proxy.ts` 中将已移除文章的 `410 Gone` 响应改为 `Cache-Control: public, max-age=3600, s-maxage=86400`，保持 `404` 和数据库异常 `503` 为 `no-store`。
- 补充 `apps/web/proxy.test.ts` 对 `410` 与 `404` 缓存策略的断言。

## Out of scope

- 不修改 `/md/*` Markdown 共享缓存禁令（沿用 `docs/development/detail-markdown.md` 既有决策）。
- 不修改 `/archive/*` 的 Cloudflare Managed Challenge 规则与分页逻辑。
- 不改动数据库结构、Cron 调度或前端 UI。

## Acceptance criteria

- `imgproxy` 并发为 `2`、下载超时为 `5` 秒，内存上限保持 `320m`。
- `proxy.ts` 对 `410` 返回 `Cache-Control: public, max-age=3600, s-maxage=86400` 与 `X-Robots-Tag: noindex`；`404` 和 `503` 保持 `no-store`。
- 仓库检查（`lint`、`check-types`、单元测试、Web 生产构建）全部通过。

## Feasibility

可行且零迁移风险：

- 生产实测 `rss-site-imgproxy-1` 常驻内存仅 `41 MiB / 320 MiB`，恢复 2 并发并缩短上游下载超时不会触碰容器内存上限，且可显著降低单慢图源引起的队头阻塞。
- `410` 仅在数据库明确返回已移除状态时发出（数据库不可用时走 `503` + `no-store`），匹配现有 Cloudflare HTML 缓存规则（`edge_ttl: bypass_by_default`）后可直接由边缘缓存 24 小时。

## Implementation

- `compose.yaml`：`IMGPROXY_CONCURRENCY` 调整为 `"2"`，`IMGPROXY_DOWNLOAD_TIMEOUT` 调整为 `"5"`。
- `apps/web/proxy.ts`：`status === 410` 分支使用 `Cache-Control: public, max-age=3600, s-maxage=86400`。
- `apps/web/proxy.test.ts`：验证 `410` 缓存头与 `404` `no-store` 行为。

## Verification

- `pnpm lint`（`biome check .`）：453 个文件 0 错误、0 警告。
- `pnpm check-types`：`@rss-site/signals`、`@rss-site/api`、`@rss-site/web` 3/3 通过。
- `pnpm --filter @rss-site/web exec vitest run proxy.test.ts`：2 个测试文件共 30 项通过（含 `410` 边缘缓存头与 `404`/`503` `no-store` 断言）。
- `pnpm --filter @rss-site/web build`：Next.js 生产构建、`generate-early-hints` 与 `generate-service-worker` 全部通过。
- Cloudflare 边缘侧同步实测：`rocket_loader` 海外规则已停用；`blog`/`www`/`token` 首页与 `software.ljhboard.cn` 五语种路径均已 `cf-cache-status: HIT`。

## Risks

- 若已下架文章在 24 小时内被人工恢复上架，Cloudflare 边缘可能保留旧 `410` 直到过期或手动 Purge URL；实际业务中文章过期下架后不会原地复活，风险可控。
- 本任务无额外接受的后续开发项，不单独创建空 roadmap。
