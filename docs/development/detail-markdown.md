# 公开详情的 Markdown 表示

## 范围与验收
保留默认 HTML、页面导航、SEO 元数据和原有语言策略。公开详情提供独立 /md/ 地址和原地址 Accept 协商。只在 Markdown 请求处理正文，禁止按 User-Agent 替换原页面。不新增后台作业。测试 HTML → Markdown → HTML、HEAD、权重为零、错误路径、缓存隔离和下架处理。

## 实现

公开文章在原路径前加 /md，末尾加 .md。GET、HEAD 也可以在原路径显式请求 text/markdown。普通浏览器、权重相同或为零、RSC、预取、事件和日报仍按原逻辑处理。HTML 使用 alternate，Markdown 用 canonical 指回 HTML。独立地址 noindex，原地址沿用文章可索引性。未增加客户端脚本、数据库迁移或定时任务。

先校验栏目、信源、下架状态和文章，再查正文缓存。按站内正文清洗规则处理后用 markdown-for-agents 转换，摘要不会标为全文。Redis 使用专用命名空间，按正文和原地址区分，缓存 10 分钟，单条上限 128 KiB。同一进程合并并发转换。两种 Markdown 响应都禁止共享缓存。详情不进入 Nginx 列表微缓存，发布脚本为原文章追加 Vary: Accept，避免 Next.js 覆盖该维度。

## 验证

- 临时 PostgreSQL 和 Redis 下 507 项测试通过，类型检查、改动文件 Biome 和 Web 生产构建通过。
- 本地 Bun 运行 Next 生产构建，HTML → 独立 Markdown → 协商 Markdown → HEAD → HTML 正确，测试文章的正文和结构化数据保留。Windows 运行 standalone 遇到依赖链接 EPERM，Linux 镜像由 CI 的 verify-release-runtime 检查。
- Docker Nginx 1.30.6 模拟上游，配置校验通过，原路径保留 RSC 并追加 Accept。部署后还需按下文验证实际 CDN。

代码复核完成，无额外开发待办。仅凭爬虫标识不切换格式。缓存规则与公网复核属于部署步骤。

## 边缘缓存
独立地址使用单独路径，原网址协商的 Markdown 设置 no-store，不允许进入 HTML 缓存。Cloudflare 默认可能忽略 Vary。若已有按网址缓存详情的规则，需要在发布前让显式 Markdown 请求绕过边缘缓存查找和写入，保留其他 HTML 策略。Cloudflare Cache Rules 最终生效的 Bypass cache 匹配条件如下。

```
(http.host eq "news.ljhboard.cn" and any(lower(http.request.headers["accept"][*])[*] contains "text/markdown"))
```

检查边缘规则优先级。上线后从公网连续请求同一详情的 HTML、Markdown、HTML，再反序测试，确认协商时 Content-Type 正确且无 HTML 的缓存命中。独立地址验证 noindex 和规范链接。若移除功能，清除 /md/ 缓存后回退版本。
