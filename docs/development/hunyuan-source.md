# 腾讯混元 Research 接入 AI 分区

## Background

用户要求按既有新来源工作流接入腾讯混元研究。站点基于最新 `origin/master` 创建 `feat/hunyuan-source`；RSSHub 基于最新 `upstream/master` 创建 `feat/tencent-hunyuan-research`，不向上游自动创建 PR。

## Scope

- RSSHub 新增 `/tencent/hunyuan/research/:lang?`，默认中文，可切换英文，使用官网公开列表与详情接口，不依赖登录或浏览器。
- 转换正文的扩展 Markdown、公式、脚注、表格、代码、图片及自定义媒体卡片，保留作者、原文链接和官网展示日期。
- 站点注册 `hunyuan` AI 文章来源，沿用已有来源列表、归档、阅读页、图标和中英文字典约定，每六小时采集最多 20 篇。
- 更新 ECS PostgreSQL 来源约束、新装基线、迁移重放夹具及业务任务清单，合并发布后由生产门禁试抓、校验和激活。

## Out of scope

不新增界面、UI 依赖、鉴权凭据、分页参数或用户筛选，不改日报；不自动合并站点 PR，不自动向 DIYgod/RSSHub 创建 PR。

## Acceptance criteria

- 匿名真实抓取中文与英文列表，`limit=100` 不遗漏公开条目，链接唯一且可读，日期与官网一致。
- 公式、脚注和媒体在 RSS 和站内阅读清洗后保留；不输出自定义配置原文、重复标题、封面日期或脚本。
- RSSHub 文档构建、ESLint、类型、格式、CI 类型规则、复杂度、Knip 与全量真实文章检查通过。
- 站点测试、类型、构建及发布脚本验证通过，真实 Feed 经正式采集器和阅读页渲染验证。
- 自建 RSSHub 发布后实测路由，站点分支推送并通过 gh 创建目标 master 的 PR，记录 CI 与合并后生产验收边界。

## Feasibility

可行。官网 `api.hunyuan.tencent.com/api/blog/publicList` 与 `publicDetail` 匿名 POST 返回 HTTP 200。当前未过滤列表为 15 篇，均带正文（16,604–69,353 UTF-8 字节）；`needFilter=true` 只有 13 篇，会漏模型发布文章。详情的 Accept-Language 可切换英文。复用既有 Ai2 / LMSYS 页面与阅读体验，无新增设计决策或 UI Skills 审查声明。

技术重点：两类排版共用扩展 Markdown，包含十一类顶层 TOML 卡片、六类嵌套组件及数学、脚注。按内容语义转换为静态 HTML；图表保留为带原始坐标名称、单位与数值的表格。官网展示时间使用 `displayPublishTime || publishedAt`，保留接口 epoch 时间。安全 URL 校验和服务端 HTML 清洗沿用仓库实践；已查询 Modern Web Guidance 的 sanitize-untrusted-html / security 指南，不在服务端使用浏览器 Sanitizer API。

## Implementation

- 路由使用匿名官方 API，显式指定 JSON 响应类型（接口的 Content-Type 为 text），只读第一页，默认 20 篇、支持通用 `limit`，详情并发 4 并缓存处理结果。
- JSX 模板转换卡片、媒体、代码、Markdown 表格、脚注及 MathML；图表配置通过 `JSON5.parse` 读取数据，不执行上游 JavaScript。未知组件显式报错，不静默丢弃。
- 新增 `json5`、`markdown-it-footnote`、`smol-toml`、`temml` 及脚注类型依赖。保留原始 HTML 内未被 Markdown 解析的 LaTeX 文本，其他 Markdown 公式转换为原生 MathML。
- 站点沿用现有来源页和阅读页，添加官方 SVG 图标、中英描述及 `hunyuan` 注册；媒体仅放行官方 CDN，去除自动播放。只保留脚注格式的 ID，将 RSSHub 补全为原文绝对地址的脚注恢复为站内锚点。
- 新增 `032-hunyuan-source.sql`，将 `031` 改为 superseded 注释，更新新装基线与带现有混元行的迁移重放夹具；任务清单和来源注册一致，每六小时抓取一次。生产发布后的自动门禁负责验证与激活。
- 已按上游 `AGENTS.md`、PR review rules、站点规范和验收标准自审完整差异，修复了空媒体地址误指向首页、脚注引用错位和绝对脚注外跳问题。无需要另建 roadmap 的接受后续项。

## Verification

- 本地真实 RSSHub HTTP 200：默认中文 15 篇，`?limit=1` 为 1 篇，中文 `?limit=100` 为 15 篇，英文 `/en?limit=100` 为 13 篇；与匿名官方未过滤清单逐项一致，链接唯一、作者和日期齐全。
- 正式 Feed 解析、内存采集和站内阅读清洗覆盖全部 28 篇，正文可读，清洗前后的可见文本及媒体数量一致。中文保留 159 张图、36 个视频、3 个音频、19 张表、376 个 MathML 节点、93 个脚注链接；英文分别为 128 / 36 / 3 / 16 / 341 / 88。脱敏证据见 [本地检查](evidence/hunyuan-local-20261201.json)。内存检查不代表生产数据库验收。
- RSSHub `build:docs`、`eslint --ignore-pattern tmp/**`、`typecheck`、`knip` 通过；新增两文件的 oxfmt、CI type-aware oxlint 和 lizard `CCN <= 10` 通过。整个腾讯命名空间格式检查通过（临时归一化旧文件 CRLF 后原样还原）；全命名空间 CI oxlint 被旧 `cloud/developer/column.ts:64` 的 `no-array-reduce` 警告阻止，旧文件复杂度也超过 10，本次未改动这些文件。
- RSSHub 功能分支 `419b4f4f2e` 的 GitHub CI [Linter](https://github.com/ljh12138164/RSSHub/actions/runs/46624998893) 与 [Test](https://github.com/ljh12138164/RSSHub/actions/runs/46624999039) 全部通过，包括 Node latest/LTS、Playwright、Radar/maintainer 构建；没有创建上游 PR。生成的路由文档同时含中英文描述和语言参数说明。
- 站点 `pnpm test`：signals 9、API 131、web 260 通过，24 个依赖外部 PostgreSQL/Redis 的测试跳过；`pnpm check-types` 三包通过；`pnpm lint` 420 文件通过；`pnpm --filter @rss-site/web build` 12/12 静态页及 early hints/service worker 生成通过。
- `deploy/server/test-release-packaging.py` 在 Linux Docker 中 8 项通过。完整 PostgreSQL 18 迁移重放与部署运行时检查由 PR CI 执行。
- 浏览器验证采用真实清洗后的正文与构建产物 CSS 的独立预览，不等同完整生产来源页：1440×900 与 390×844 下图表、长公式和视频样本无页面横向溢出；图片无破损、视频有 controls 且不自动播放；真实脚注点击到 `#fn1` 并定位引用内容。
- 首次自建生产全量请求暴露 `Array buffer allocation failed`：默认第一篇成功，包含第二篇图表的 `limit=2` 和 `limit=100` 均为 HTTP 503。使用真实图表输入及单次 ArrayBuffer 64 MiB 上限，本地稳定复现调用链 `evaluateScriptData → parseScriptSource → oxc-parser raw-transfer createBuffer`。改用 JSON5 后同一检查通过（最大观察到 2 MiB 分配），7 行图表数据完整，脚本表达式被拒绝；重新检查全部中英文文章和正式 Feed 采集/阅读清洗，内容统计不变。回归脚本留在配套仓库忽略目录 `.git/`，没有在 `lib/routes/` 添加测试。
- 自建 RSSHub `master` 已按功能提交 cherry-pick 到 `6ef11a326d`，保留自建专有路由；Vercel [生产部署](https://vercel.com/ljhs-projects-b2eec59f/rss-hub/FnNUJDn9HZxyv8cQZyk1vjiDdDHY) 为 Ready，别名 `rss.ljhboard.cn` 已切换。2026-12-01 19:13 北京时间通过正式 `fetchSignalFeed` 复测线上中文 15 篇、英文 13 篇，全部通过采集/清洗检查，统计与本地一致；原失败的 `limit=2` 已恢复 HTTP 200，已有 Ai2 路由 HTTP 200。证据见 [线上 Feed 检查](evidence/hunyuan-public-feed-20261201.json)。额外创建的重复 CLI 部署在排队阶段取消，使用 Git 自动部署结果。
- 站点分支 `feat/hunyuan-source` 目标 `master`，详见 [分支 PR](https://github.com/ljh12138164/rss-site/pulls?q=is%3Apr+head%3Afeat%2Fhunyuan-source) 的 CI 检查。站点未合并，ECS Next 服务、生产 PostgreSQL 迁移、生产采集及 Cron 激活由合并后的发布工作流完成，本次未手动启用混元 Cron。
- 备用 RSSHub 仓库 `ljh-project/RSSHub` 的当前权限仅为 READ，未同步；混元来源使用主实例，不加入备用实例分流清单。

## Risks

上游自定义卡片或公开接口可能变化；新增未知块必须显式报错，避免静默丢正文。站点合并后才会执行生产数据库门禁，不能将内存采集检查记为生产验收。
