# 新闻站抓取稳定性与分片查询优化

## Background

单实例发布时观察到约一分钟的 502，根 Sitemap 也出现过 503。仓库早期的反代模板未进入六文件发布包。

## Scope

在现有频道标题区展示导读和站内延伸阅读。首页、游戏、财经和按日期早报分别描述自己的主题。优化 Sitemap 索引构建。 移除与另一站的互推。沿用移动端和桌面布局及原有加载、错误和空状态。

## Out of scope

不增加服务器规格、常驻进程或第三方付费服务。不修改 Cloudflare 防护规则。

## Acceptance criteria

匿名公开请求有成功缓存时，回源 502、503 可读，恢复后可更新。Cookie、鉴权、范围、RSC、查询串、POST 和健康检查绕过缓存。私有响应和设置 Cookie 的响应不进入共享缓存。
分片仍保持原 UUID 上下界和编号。校验失败恢复旧文件，配置未变不重载。

## Feasibility

沿用宝塔现有的 HTTP 和站点扩展 include，不覆盖证书、重定向或默认反代。宿主旧部署器严格核对六文件清单，因此沿用它调用新包内脚本的健康检查后阶段。

## Implementation

deploy-rss-site 的 --sync-news-cache 模式仅由暂存包内的同步脚本调用。普通手动 Cron 同步不触发。只管理 00-news-cache.conf、站点扩展下的 news-cache.inc 和 news-cache.conf。先备份变更文件，nginx -t 通过后平滑重载。文章索引按 64 个 UUID 范围执行 EXISTS。

匿名缓存每站 1 MiB 索引，磁盘目标 64 MiB，5 秒新鲜期。仅接受明确公开的 200 响应。原始客户端缓存头不变。发布脚本在替换进程前顺序预热主要入口。

## Verification

本地 pnpm test 通过 438 项，25 项依赖独立服务的测试交由 CI。check-types、改动范围 Biome、ShellCheck、9 项发布测试通过。临时 PostgreSQL 10 万行随机 UUID 样本中，原查询顺序扫描 28.57 ms，改后 64 次主键探测 0.83 ms。 Docker Nginx 1.30.6 模拟正常、缓存过期、503、502、恢复和绕过路径通过。测试覆盖 HTTP 行为，未做线上视觉或性能验收。

[CI 验证](https://github.com/ljh12138164/rss-site/actions/runs/48928094460)通过。GitHub Actions 已通过 PostgreSQL 18、Redis 集成验证、镜像构建和应用角色运行检查。

## Risks

首次上线先切换旧进程，再由新包安装配置，后续发布才有切换前预热。冷缓存、不同 Vary 变体和静态资源缺失仍可能报错。6 小时未使用才淘汰，持续故障下高频页面可能长时间保留旧内容。健康监测仍直接访问源站。详见[验收清单](../roadmaps/crawl-resilience.md)。
