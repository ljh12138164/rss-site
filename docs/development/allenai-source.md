# Ai2 Research 接入 AI 分区

## 背景与范围

沿用 [LMSYS 接入](./lmsys-source.md) 的来源列表、阅读页和生产采集门禁。Ai2 原博客入口重定向至 [Research](https://allenai.org/research)。[官方 RSS](https://allenai.org/rss.xml) 可匿名读取，提供 25 条含标题、日期和摘要的文章，部分公告仅出现在 RSS 和 News 中。采用官方 RSS 发现文章，详情页补齐正文。

## 实施与验收

- RSSHub 的 `/allenai/blog` 提供正文、作者和封面，保留文章原始发布时间与链接。
- `rss-site` 注册 AI 源 `allenai`，来源页为 `/ai/allenai`，每六小时同步，每批最多 20 篇。
- 生产发布通过 PostgreSQL 迁移更新来源约束，试抓、入库校验通过后自动启用任务。

## 验证

- RSSHub `feat/allenai-blog` 基于上游 `4412dc5892`。本地 `/allenai/blog?limit=100` 返回 HTTP 200，官方 Feed 当时的 25 篇文章均有正文、作者和发布时间，链接无重复。样本保留 72 张正文图、5 个表格和 13 个 Mux 视频。[自建实例发布提交](https://github.com/ljh12138164/RSSHub/commit/71ab45a8b2)
- 用正式来源配置走抓取、解析、入库前批次和阅读页渲染。默认 20 篇均有正文、作者、日期和封面，阅读页保留 62 张正文图、5 个表格和 13 个视频链接。RSSHub 提供 Mux 嵌入，阅读页沿用外链打开方式。
- RSSHub 文档构建、类型检查、ESLint（排除生成的 `tmp/**`）、路由格式、CI lint、复杂度和 Knip 检查通过。站点全仓测试、类型检查和改动范围的 Biome 检查通过。
- 审查后无独立跟进项。上线验收由站点合并后的生产发布执行。
