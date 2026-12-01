# Liquid AI Blog 接入 AI 分区

## 来源与实现

- [Liquid AI 官方博客](https://www.liquid.ai/news)的常见 RSS 地址返回 404。上游 RSSHub [PR #24061](https://github.com/DIYgod/RSSHub/pull/24061)提供 `/liquidai/blog`，从官方 Sitemap 获取英文文章。已将该提交同步到自建主实例并发布。备用实例尚待分叉同步。
- 在站点注册 `liquidai`，沿用 AI 来源列表和阅读页，公开路径为 `/ai/liquidai`，每六小时同步最多 20 篇。
- 阅读页显示官网和专属 CDN 托管的静态配图及直接音视频资源。将文章的图片放大按钮转成普通图片容器，交互图通过原文链接查看。
- `033-liquidai-source.sql` 更新 PostgreSQL 来源约束，`032` 改为重放占位。新装基线、发布验证夹具和业务 Cron 清单同步更新。

## 发布阻塞修复

[上一生产发布](https://github.com/ljh12138164/rss-site/actions/runs/46635616311)在 256 MiB 容器中写入 4 MiB 正文时，PostgreSQL 后端被 `SIGKILL`。原有索引判定对整篇正文执行多轮正则清理，放宽正文体积后加大了该路径的内存开销。扫描超过 512 KiB 的正文改为检查最多 4,096 字符的摘要，4 MiB 正文的保存、阅读和后台编辑上限继续生效。发布夹具保留 4 MiB 写入，额外核对正常摘要与占位摘要的索引资格，并重复迁移。

## 验证

- 主实例默认、`?limit=1` 和 `?limit=100` 均返回 HTTP 200，分别为 20、1 和 71 篇。[实时 Feed](https://rss.ljhboard.cn/liquidai/blog)
- 最新 20 篇走正式抓取与渲染代码，正文、作者、日期、封面齐全。保留 91 张正文图、24 张表格、37 个交互图入口和 2 段音频。最大的入库正文为 200,174 字节。
- 合并后由生产发布门禁试抓、核验与激活任务，验收 `/ai/liquidai` 的列表、详情、RSS 和部署日志。
- 无需衍生路线图。
