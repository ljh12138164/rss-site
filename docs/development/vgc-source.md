# Video Games Chronicle 接入游戏分区

## 背景

[Video Games Chronicle](https://www.videogameschronicle.com/) 发布游戏新闻、攻略、评测和专题。自建 RSSHub 的 [`/videogameschronicle/latest`](https://rss.ljhboard.cn/videogameschronicle/latest) 已上线，匿名访问返回 HTTP 200 和 10 篇全文。

## 范围与验收

- 通过游戏分区现有的动态路由和阅读组件提供 `/games/vgc`、文章详情和 `/feeds/vgc.xml`。复用 [80 Level](80lv-source.md) 的接入方式。
- 真实采集样本保留正文、作者、发布时间、封面、正文图和可用的视频观看链接，文章链接唯一。
- 发布验证覆盖已有 VGC 数据的 SQL 重放。合并后由 ECS 发布门禁试抓、核验与激活。
- 本次改动范围为 `rss-site` 的新源注册、阅读和发布配置。

## 可行性

现有 Feed 解析器能读取 RSSHub 输出的作者、发布时间和封面。最新一批包含 35 张官网正文图和 3 个 YouTube 嵌入。阅读页沿用站点现有的图片 URL 清洗与外链样式。

## 实现

- 注册 `vgc`、中英文来源简介和官方图标。每六小时同步最多 10 篇，任务为 `signal-ingest-vgc`。
- 允许读取 VGC 官网正文图。将采集到的 YouTube 播放器转换成带标题的观看链接。
- `034-vgc-source.sql` 扩充来源约束，`033` 改为重放占位。基线、业务任务清单与发布验证夹具同步更新。

## 验证

- 2026-12-02 匿名抓取返回 HTTP 200，响应 76,141 字节。用正式 `ingestSignal` 和阅读页清洗逻辑验证 10 篇唯一文章，作者、日期、封面及正文齐全，保留 35 张正文图和 3 个视频观看链接。最大正文为 10,321 字节。
- Biome、`pnpm check-types`、`pnpm test` 和 `pnpm build` 通过。本地 402 项测试通过，24 项 PostgreSQL 或 Redis 集成测试交由 CI。Cron SQL 生成、发布脚本语法和 8 项打包测试通过。
- 代码与验收标准复核完成。生产发布后复核 `/games/vgc`、详情、`/feeds/vgc.xml` 和 CI 激活日志。

## 风险

RSSHub 或上游临时不可用时，VGC 任务会等待下一次通过生产试抓和核验。
