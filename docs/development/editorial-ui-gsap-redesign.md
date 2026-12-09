# 全站 UI 视觉重塑与 GSAP 动效编排

## Background

`rss-site` 此前界面采用统一的 `4px` 直角边框与单层卡片样式，暗色主题偏传统仪表盘色调、首屏缺少头条聚焦层级、页面元素切换与阅读反馈缺少平滑动效。用户在保持现有亮/暗品牌色彩基因（瓷白钴蓝 / 曜石夜翠）的基础上，希望参考现代内容产品的精致度，引入 `gsap` 完成一版覆盖全局壳子、首页、频道/事件列表与文章阅读页的全站 UI 重塑。

## Scope

- 引入 `gsap`（`@rss-site/web`），新增统一的动效编排组件 [editorial-motion.tsx](../../apps/web/components/editorial-motion.tsx)（`EditorialMotion` 与阅读页顶部 `ReadingProgressBar`），覆盖首屏错峰入场、`ScrollTrigger` 滚动显现、指针坐标聚光（`--mx/--my`）与首页头条卡克制 3D 微倾角，严格遵守 `prefers-reduced-motion: reduce` 并在无 `window.matchMedia` 的环境中安全降级。
- 升级 [globals.css](../../apps/web/app/globals.css) 设计令牌与表面工具类：保留全部现有 CSS 变量命名，将圆角基准提升至 `0.75rem`，细化曜石夜翠深色与丝光瓷白浅色层级、顶部光学高光内描边与投影、`caret-color`、`.editorial-surface`、`.spotlight-surface`、`.masthead-ambient` 与 `.live-signal-dot`。
- 重塑全局导航壳子与检索入口：[action-styles.ts](../../apps/web/components/action-styles.ts)、[site-shell.tsx](../../apps/web/components/site-shell.tsx)、[site-header.tsx](../../apps/web/components/site-header.tsx)（`232px` 侧栏、胶囊激活态、高通透毛玻璃顶栏与圆角移动抽屉）及 [article-search.tsx](../../apps/web/components/article-search.tsx)。
- 重塑首页汇聚页：[home-digest.tsx](../../apps/web/components/home-digest.tsx)（直播脉冲信号条、胶囊频道切换、6 频道 Bento 卡片顶部色带与双栏排版）及 [home-hot-ranking.tsx](../../apps/web/components/home-hot-ranking.tsx)（将热榜第 01 名升级为宽幅头条特写卡并保持第 02+ 交汇时间脊线）。
- 重塑频道列表与事件合并卡：[section-layout.tsx](../../apps/web/components/section-layout.tsx)、[source-navigation.tsx](../../apps/web/components/source-navigation.tsx)（胶囊来源筛选）与 [hot-list.tsx](../../apps/web/components/hot-list.tsx)（去除 `border-l-2` 改用顶部琥珀色渐隐发丝线与圆角列表卡片）。
- 重塑阅读页与 AI 组件：[article-reader.tsx](../../apps/web/components/article-reader.tsx)（`ReadingProgressBar`、胶囊面包屑与双列同源推荐卡）、[article-translation.tsx](../../apps/web/components/article-translation.tsx)、[article-summary.tsx](../../apps/web/components/article-summary.tsx)（带要点编号徽章的 AI 洞察卡）及 [article-news-event.tsx](../../apps/web/components/article-news-event.tsx)。
- 新增单元测试 [editorial-motion.test.tsx](../../apps/web/components/editorial-motion.test.tsx)。

## Out of scope

- 不修改任何后端 API、PostgreSQL 迁移、Cron 任务或模型调用逻辑。
- 不新增独立页面或改变现有路由结构。

## Acceptance criteria

- 全站保持亮/暗双主题完整对比度、单行标题/导航截断安全（`min-w-0` + `truncate`）、`tabular-nums` 数据对齐与无横向溢出（`1440px` 与 `390px`）。
- 全部 GSAP 动画尊重 `prefers-reduced-motion: reduce`，仅动画化合成属性并在结束后释放 `transform,opacity`，且在无 JS 或测试环境下不隐藏内容。
- 全仓 `pnpm lint`、`pnpm check-types`、`pnpm test` 与 `pnpm --filter @rss-site/web build` 全部通过；无范围外后续工作（不新建空 roadmap）。

## Feasibility

- **UI Skills MCP 说明**：当前环境未配置 UI Skills MCP 服务，故未调用外部 UI Skills MCP 查询；已依据仓库既有设计令牌、[ui-quality.md](../../.agents/skills/develop-with-pr/references/ui-quality.md)、`frontend-design` 与 `impeccable`（`craft-floor.md`）原则完成自审与实现。
- `gsap` 仅在 `'use client'` 组件内运行，且 `ScrollTrigger` 在 `useEffect` 中经 `typeof window.matchMedia === 'function'` 校验后惰性注册，兼容 Next.js 16 Turbopack SSR 与 jsdom 单测环境。

## Implementation

- 详见 Scope 所列文件。开发过程中根据实渲染走查发现移动端首页频道快捷胶囊条在桌面内核下出现细滚动条，已将该条替换为 `no-scrollbar` 以提升移动端观感。

## Verification

- `pnpm lint`（Biome 检查 `437` 个文件，`0` 错误）与 `pnpm check-types`（`3/3` 包）全部通过。
- `pnpm test`：`@rss-site/signals` `9/9`、`@rss-site/api` `131/131`、`@rss-site/web` `286 passed | 25 skipped`（含新增 [editorial-motion.test.tsx](../../apps/web/components/editorial-motion.test.tsx)；`25` 项为依赖外部 PostgreSQL/Redis 环境变量的集成测试，将由 GitHub Actions CI 验证）。
- `pnpm --filter @rss-site/web build`：Next.js 16.3.4 生产构建、`13/13` 静态页、`early-hints` 与 `sw.js` 全部通过。
- 本地浏览器实渲染走查（`next dev --turbopack` @ `127.0.0.1:18104`）：
  - 桌面端 `1440x900`（深色与浅色双主题切换）验证 `/`、`/about`、`/reading-list`：无横向溢出、左侧 `232px` 侧栏与顶栏对齐、搜索条与卡片层次清晰、GSAP 区块均达 `opacity: 1`。
  - 移动端 `390x844` 验证 `/` 与频道抽屉开合：无文档级横向溢出、顶栏与底栏 4 标签正常、`287x844` 圆角抽屉打开/关闭正常。
  - **未完全验证的实时数据页面**：本地无业务 PostgreSQL 实例，因此 `/` 上的热门交汇榜单与 6 频道实时列表展示空态回退，`/ai`、`/news` 及具体文章阅读页未能带真实数据库数据联调渲染，需待合并部署或连接测试库后在公网复核带数据长列表与阅读进度条效果。

## Risks

- 首页头条特写卡与频道列表的真实长标题、封面图比例与事件合并卡高密度数据渲染需在合并上线后于线上环境复核最终视觉节奏；无阻塞性技术风险，无范围外遗留工作（不新建 roadmap）。
