# 全站 UI 视觉重塑与 GSAP 动效编排

## Background

`rss-site` 此前界面采用统一的 `4px` 直角边框与单层卡片样式，暗色主题偏传统仪表盘色调、首屏缺少头条聚焦层级、页面元素切换与阅读反馈缺少平滑动效。用户在保持现有亮/暗品牌色彩基因（瓷白钴蓝 / 曜石夜翠）的基础上，希望参考现代内容产品的精致度，引入 `gsap` 完成一版覆盖全局壳子、首页、频道/事件列表与文章阅读页的全站 UI 重塑。

## Scope

- 引入 `gsap`（`@rss-site/web`），新增统一的动效编排组件 [editorial-motion.tsx](../../apps/web/components/editorial-motion.tsx)（`EditorialMotion` 与阅读页顶部 `ReadingProgressBar`），聚焦于克制的首屏错峰入场（`hero-stagger`）、列表交错入场（`bento-grid`/`bento-item`）、`ScrollTrigger` 滚动显现（`reveal`）与阅读进度条，去除鼠标聚光灯与卡片 3D 倾角，严格遵守 `prefers-reduced-motion: reduce` 并在无 `window.matchMedia` 的环境中安全降级。
- 升级 [globals.css](../../apps/web/app/globals.css) 设计令牌与表面工具类：收紧至 `--radius: 0.5rem`，采用干净克制的中性画布与发丝线边框（浅色 `#f7f7f8` / `#ffffff` / `#e5e7eb`、主色 `#1d4ed8`；深色 `#0b0c0f` / `#13161c` / `rgb(255 255 255 / 9%)`、主色 `#34d399`），移除顶部环境蓝色洗光、光学高光叠层与冗余阴影，保留 `.editorial-surface` 与 `.live-signal-dot`。
- 收敛全局导航壳子与检索入口：[action-styles.ts](../../apps/web/components/action-styles.ts)、[site-shell.tsx](../../apps/web/components/site-shell.tsx)、[site-header.tsx](../../apps/web/components/site-header.tsx)（去除顶部氛围渐隐、`rounded-md` 克制圆角、去阴影、移除激活胶囊末端圆点与移动抽屉过大圆角）及 [article-search.tsx](../../apps/web/components/article-search.tsx)（触发器 `rounded-md`、弹窗 `rounded-lg`）。
- 精炼首页汇聚页：[home-digest.tsx](../../apps/web/components/home-digest.tsx)（桌面端 `lg:hidden` 隐藏重复频道胶囊条、移除卡片顶部彩色渐变条，将“各频道最新” 6 张悬浮卡片合并为统一双栏发丝线网格面板）及 [home-hot-ranking.tsx](../../apps/web/components/home-hot-ranking.tsx)（合并为 `divide-y` 发丝线列表面板，保留 `01` 头条排版尺幅与等宽编号，移除彩色侧边脊线与 3D 倾角）。
- 精炼频道列表与事件合并卡：[section-layout.tsx](../../apps/web/components/section-layout.tsx)、[source-navigation.tsx](../../apps/web/components/source-navigation.tsx)（去除图标框修饰与大胶囊来源条，改用 `rounded-md` 紧凑标签）与 [hot-list.tsx](../../apps/web/components/hot-list.tsx)（去除顶部琥珀渐变条与聚光交互）。
- 精炼阅读页与 AI 组件：[article-reader.tsx](../../apps/web/components/article-reader.tsx)（`ReadingProgressBar`、`rounded-md` 面包屑与推荐卡片）、[article-translation.tsx](../../apps/web/components/article-translation.tsx)、[article-summary.tsx](../../apps/web/components/article-summary.tsx)（移除顶部渐变条并将要点圆点徽章替换为 `01..0N` 等宽数字）及 [article-news-event.tsx](../../apps/web/components/article-news-event.tsx)。
- 新增单元测试 [editorial-motion.test.tsx](../../apps/web/components/editorial-motion.test.tsx)。

## Out of scope

- 不修改任何后端 API、PostgreSQL 迁移、Cron 任务或模型调用逻辑。
- 不新增独立页面或改变现有路由结构。

## Acceptance criteria

- 全站保持亮/暗双主题完整对比度、单行标题/导航截断安全（`min-w-0` + `truncate`）、`tabular-nums` 数据对齐与无横向溢出（`1440px` 与 `390px`）。
- 全部 GSAP 动画尊重 `prefers-reduced-motion: reduce`，仅动画化合成属性并在结束后释放 `transform,opacity`，且在无 JS 或测试环境下不隐藏内容。
- 全仓 `pnpm lint`、`pnpm check-types`、`pnpm test` 与 `pnpm --filter @rss-site/web build` 全部通过；无范围外后续工作（不新建空 roadmap）。

## Feasibility

- **UI Skills MCP 说明**：当前环境未配置 UI Skills MCP 服务，故未调用外部 UI Skills MCP 查询；已依据仓库既有设计令牌、[ui-quality.md](../../.agents/skills/develop-with-pr/references/ui-quality.md)、`frontend-design`、`design-taste-frontend` 与 `impeccable`（`craft-floor.md` / `distill.md`）原则完成自审与去装饰化收敛。
- `gsap` 仅在 `'use client'` 组件内运行，且 `ScrollTrigger` 在 `useEffect` 中经 `typeof window.matchMedia === 'function'` 校验后惰性注册，兼容 Next.js 16 Turbopack SSR 与 jsdom 单测环境。

## Implementation

- 详见 Scope 所列文件。首版上线本地预览后结合用户截图反馈，按 `design-taste-frontend` 与 `impeccable/distill` 原则完成了二次去“AI 味”打磨：全面移除卡片顶部 `2px` 彩色渐变条、顶部氛围渐变洗光、聚光灯光斑与 3D 倾角、重叠阴影及桌面端重复频道胶囊栏，将零散悬浮卡片收敛为统一发丝线边框网格面板，压缩圆角与内边距噪声。

## Verification

- `pnpm lint`（Biome 检查 `437` 个文件，`0` 错误）与 `pnpm check-types`（`3/3` 包）在最终样式收敛后全部通过。
- `pnpm test`（最终代码修改后重跑）：`@rss-site/signals` `9/9`、`@rss-site/api` `131/131`、`@rss-site/web` `286 passed | 25 skipped`（含 [editorial-motion.test.tsx](../../apps/web/components/editorial-motion.test.tsx)；`25` 项为依赖外部 PostgreSQL/Redis 环境变量的集成测试，将由 GitHub Actions CI 验证）。
- `pnpm --filter @rss-site/web build`（最终代码修改后重跑）：Next.js 16.3.4 生产构建、`13/13` 静态页、`early-hints` 与 `sw.js`（`1534 bytes`）全部通过。
- 本地浏览器实渲染走查（`next dev --turbopack` @ `http://127.0.0.1:18104/`）：
  - 二次去装饰收敛后桌面端 `1440x900` 暗色主题（`html.dark`）实机截图核验通过：`#0b0c0f` 画布与 `#13161c` 统一双栏发丝线网格正常显示，所有顶部渐变色带与桌面重复频道胶囊栏已消失，`01..05` 榜单等宽数字对齐，无横向溢出。同次 `1440x900` 浅色主题（`html.light`）由浏览器子 Agent 验证无色带与溢出，但未额外保存沙盒外截图。
  - 此前首版走查已验证 `/about`、`/reading-list` 桌面端及 `390x844` 移动端抽屉交互。
  - **未完全验证的实时数据页面**：本地无业务 PostgreSQL 实例，因此 `/` 上的热门交汇榜单与 6 频道实时列表展示空态回退，`/ai`、`/news` 及具体文章阅读页未能带真实数据库数据联调渲染，需待合并部署或连接测试库后在公网复核带数据长列表与阅读进度条效果。

## Risks

- 首页头条特写卡与频道列表的真实长标题、封面图比例与事件合并卡高密度数据渲染需在合并上线后于线上环境复核最终视觉节奏；无阻塞性技术风险，无范围外遗留工作（不新建 roadmap）。
