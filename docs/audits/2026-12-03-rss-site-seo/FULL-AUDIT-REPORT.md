# RSS Site 全站 SEO 审计

**审计日期** 2026 年 12 月 3 日，北京时间

**站点** 今日热点，面向中文读者的资讯聚合、订阅和编辑专题网站。 [线上首页](https://news.ljhboard.cn/) · [后续路线图](../../roadmaps/rss-site-seo-audit-followup.md)

## 摘要

**SEO 健康分 67/100。** Google Search Console 的 URL 前缀资源只报告 1 个已收录页面，已提交的 `/sitemap.xml` 仍显示「无法抓取」。线上索引 XML 及 20 个分片可读，Bing 也曾成功读取。优先核对 Google 的实际抓取响应、修复两个关键入口，再收敛大批量转载和重复 URL 的索引策略。 [Google Sitemap 报告](https://search.google.com/search-console/sitemaps?resource_id=https%3A%2F%2Fnews.ljhboard.cn%2F) · [Bing Sitemap 报告](https://www.bing.com/webmasters/sitemaps?siteUrl=https%3A%2F%2Fnews.ljhboard.cn%2F)

| 维度 | 权重 | 评分 | 主要证据 |
| --- | ---: | ---: | --- |
| 技术 SEO | 22% | 57 | Google Sitemap 失败记录、线上关键入口 404、分片重复及栏目覆盖差异 |
| 内容质量 | 23% | 58 | 原始出处可见，转载重合度高，日报的部分主张缺少对应出处 |
| 页面优化 | 20% | 71 | 标题和 canonical 基础较全，首页别名及日期页信号重复 |
| 结构化数据 | 10% | 72 | 基础 JSON-LD 可解析，文章图像和出版者信息不足 |
| 性能 | 10% | 92 | 三个移动端模板的 Lighthouse 性能平均值，实际用户数据不足 |
| AI 搜索准备度 | 10% | 67 | 文本和来源可访问，独立可引用证据仍需补齐 |
| 图片 | 5% | 68 | 缩略图 WebP 可用，响应式候选、公开抓取及分享图仍有缺口 |

评分用于项目内排优先级，加权结果为 66.58。公开抓取技术专项得分 70，汇总评分纳入 Google 后台记录的 Sitemap 失败和核心栏目未发现后，对技术项扣 13 分。本轮枚举全部 Sitemap，主审抽查 65 个页面 URL 和 26 个图片文件，技术专项另检查 53 个 URL，样本有交集。主审第一次抓取出现 61 个完整 200、3 个 404、1 个传输中断，传输中断的 Skills 页用 curl 复测返回 200。十月的本地证据仅用于比较已知问题。

## Google、Bing 与外链

| 报告 | 观察 |
| --- | --- |
| Google 网页索引 | 11 月 30 日更新，已收录 1 个、未收录 0 个。单独检查 `/news`，报告显示 Google 无法识别该 URL，未报告引荐 Sitemap、引荐页面或最近抓取。 |
| Google Sitemap | `/sitemap.xml` 显示类型未知、「无法抓取」、发现 0 个页面。记录可见日期 10 月 23 日。审计时公开 XML 返回 200，当前真实 Googlebot 失败原因尚待用实际抓取验证和边缘日志确认。 |
| Google 搜索表现 | 9 月 9 日至 12 月 1 日，1 次点击、13 次展现、CTR 7.7%，平均排名 1.2。样本很小，查询表无数据。 |
| Google 核心网页指标 | 移动端和桌面均显示过去 90 天没有足够使用数据。 |
| Bing Sitemap | 专页显示一个已知 Sitemap，11 月 30 日读取成功，约 32,000 个已发现 URL，0 错误、0 警告。首页仍显示未发现 Sitemap 的提示，以专页的具体读取记录作为本次证据。 |
| Bing 搜索表现 | 完整报告选择「全部」，9 月 3 日至 12 月 2 日，12 次点击、236 次展现、CTR 5.08%。 |
| Bing IndexNow、外链 | IndexNow 面板有提交数据和 Cloudflare、Self 来源，公开 key 路径可访问。提交、抓取及收录是不同阶段。Bing 外链面板暂无数据。 |

查看 [Google 网页索引](https://search.google.com/search-console/index?resource_id=https%3A%2F%2Fnews.ljhboard.cn%2F)、[Google 搜索表现](https://search.google.com/search-console/performance/search-analytics?resource_id=https%3A%2F%2Fnews.ljhboard.cn%2F)、[Google CWV](https://search.google.com/search-console/core-web-vitals?resource_id=https%3A%2F%2Fnews.ljhboard.cn%2F)、[Bing 搜索表现](https://www.bing.com/webmasters/searchperf?siteUrl=https%3A%2F%2Fnews.ljhboard.cn%2F)、[Bing 外链](https://www.bing.com/webmasters/backlinks?siteUrl=https%3A%2F%2Fnews.ljhboard.cn%2F)及 [Bing IndexNow](https://www.bing.com/webmasters/indexnow?siteUrl=https%3A%2F%2Fnews.ljhboard.cn%2F)。

## 抓取、索引与 Sitemap

1. **P0 · Google 发现路径失效。** GSC 的 Sitemap 失败状态与 `/news` 的网址检查一致，给这个 URL 前缀资源带来明显的发现风险。公开请求成功只能证明审计所用网络和时间点的可达性。通过 GSC 实时测试验证索引文件及代表性分片，对照真实 Googlebot 的 Cloudflare 和源站状态，再确认是否需要重提。 [公开 Sitemap](https://news.ljhboard.cn/sitemap.xml) · [Google Sitemap 排错](https://support.google.com/webmasters/answer/7451001?hl=en)
2. **P0 · 新闻时间线正常入口命中旧 404。** 新闻频道指向 `/news/events`。无参数 GET 返回 404，`CF-Cache-Status: HIT`、`Age: 12876`，边缘缓存上限为一年。同一路由加 `?page=1` 返回 200 并绕过缓存，显示暂无事件，且没有 canonical 或临时 noindex。超界 `?page=99999` 也返回 200。先清除精确旧缓存、限制 404 缓存，再处理分页与发布规则。 [新闻频道](https://news.ljhboard.cn/news) · [无参数入口](https://news.ljhboard.cn/news/events) · [分页样例](https://news.ljhboard.cn/news/events?page=1) · [入口代码](../../../apps/web/app/news/events/page.tsx)
3. **P0 · 模型榜链接返回 404。** Claude Fable 5.2、Gemini 4 Neon、GPT-6.2 Astra 及 Sol 四个详情均复现 404，也全部出现在 `/sitemap/0.xml`。三个样例对应的 RSSHub 上游返回 503，错误指向对空值调用 `toFixed`。前端将上游失败转为 `null`，随后当成不存在处理；部分请求命中旧 404。区分可重试失败和确实不存在，修复上游并清理受影响的缓存。 [模型榜](https://news.ljhboard.cn/leaderboard) · [Sitemap 分片 0](https://news.ljhboard.cn/sitemap/0.xml) · [上游样例](https://rss.ljhboard.cn/aihot/model/claude-fable-5-2?format=json) · [详情加载代码](../../../apps/web/lib/leaderboard.ts#L211)
4. **P1 · 分片重复和索引资格不同步。** 本次 20/20 子图返回 HTTP 200，合计 39,642 条、39,611 个唯一 URL，31 个重复条目，120 条未带 lastmod，未发现无效或未来的 lastmod。技术专项的 34 个常规 Sitemap URL 样本均返回 200、有自指 canonical 和无 noindex。另测的四个模型详情属于已确认的例外。子图按可变的发布时间与 ID 排序、OFFSET 分页并分别缓存，分次生成时边界漂移是重复的一种合理解释。`/news`、`/finance` 整个栏目及来源或详情皆不在 XML；它们的栏目 URL 返回 200、有自指 canonical，四篇抽检详情允许索引。按内容资格补入有独立价值的栏目和编辑专题。尚无正式事件的时间线暂缓提交。 [Sitemap](https://news.ljhboard.cn/sitemap.xml) · [生成代码](../../../apps/web/lib/sitemap-service.ts) · [Google Sitemap 规范](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap)
5. **P1 · 较早内容的发现路径偏弱。** 首页和栏目首批内容及链接存在于服务端流式响应，六个栏目也已输出历史分页锚点。不过 `/archive` 和 `/ai/events/archive` 被 robots.txt 排除，两条归档样例在本次测试客户端还返回 Cloudflare 403。旧文章仍可通过其他内链及 Sitemap 发现。按页面用途开放合适的历史分页，并用真实 Googlebot 日志验证。HTTP 入口跳转到 HTTPS，常规页面提供安全响应头。 [站点 robots.txt](https://news.ljhboard.cn/robots.txt) · [Google 分页指南](https://developers.google.com/search/docs/specialty/ecommerce/pagination-and-incremental-page-loading)

和 10 月审计对照，三条已知的知乎链接占位、HN 仅链接、新华署名缺正文详情均已输出 `noindex, follow`。本轮 XML 也没有这三条。10 月分片均为 Cloudflare DYNAMIC，本次索引及多个 XML 样例已观察到 HIT。当前应继续提高真实 Googlebot 可达性和分片一致性。 [10 月审计](../../research/2026-10-11-seo-audit.md)

## 内容、页面模板与搜索意图

- **转载内容的主要缺口是独立价值。** 三个 RSS Site 镜像样例所选 15 个长段落，在原媒体页面都找到完全一致的文本。三个镜像仍自指 canonical 并允许索引。原媒体署名与链接已经有助于追溯；保持阅读器和订阅体验，分别制定一般网页搜索和 Google News 的索引策略，给有实质增量的内容明确的优先级。 [中新网样例一](https://www.chinanews.com.cn/hr/2026/12-03/10742280.shtml) · [中新网样例二](https://www.chinanews.com.cn/sh/2026/12-03/10742273.shtml) · [澎湃样例](https://m.thepaper.cn/newsDetail_forward_34616043) · [Google News 转载政策](https://support.google.com/news/publisher-center/answer/9520026?hl=en)
- **日报需要主张级出处。** 12 月 2 日日报一条消息同时提及 NVIDIA 发布与亚马逊 130 亿美元可转债，链接的是一份未覆盖这两项细节的行情稿。两项各有官方资料可用于补证。把自动整理说明、审核和纠错入口移到读者更容易看到的位置，涉及金融消息时优先核对日期、数字和一手来源。 [日报证据](https://news.ljhboard.cn/daily/2026-12-02) · [NVIDIA 公告](https://nvidianews.nvidia.com/news/nvidia-open-models-advance-frontier-for-enterprises-and-industries) · [亚马逊公告](https://press.aboutamazon.com/2026/12/amazon-com-inc-announces-pricing-of-13-billion-0-75-convertible-senior-notes)
- **重复落地页。** `/` 与 `/latest` 复用同一列表数据和视图，展示相同的首批内容，且各自 canonical。`/daily` 和 `/daily/2026-12-02` 的主文字一致，两个 URL 各自 canonical，日期页 H1 仍是「今日日报」。优先将纯别名收拢，并让日报入口承担历史导航。 [全部热点](https://news.ljhboard.cn/latest) · [日报入口](https://news.ljhboard.cn/daily) · [日期页](https://news.ljhboard.cn/daily/2026-12-02)
- **国际化。** 样本的根 HTML 声明 `zh-CN`，部分英文详情标记 `inLanguage: en`。前端语言切换复用原 URL，未发现独立语言集。为英文正文标正确的 `lang`，有独立且等价的语言 URL 再加 hreflang。另有少数模板在流式 fallback 和完成态各生成一个 H1，手机上完成态抽样可见一个 H1。

| 搜索意图 | 建议主入口 | 可增加的内容 |
| --- | --- | --- |
| 官方 AI 发布、新模型更新 | `/ai` | 按官方信源和产品覆盖提供稳定入口，补人核中文解读 |
| 每日精选及往期阅读 | `/daily` | 真实日历或日期归档，按主张保留一手出处 |
| 模型选型及能力比较 | `/leaderboard` | 评分方法、基准版本、原始来源、测试日期及缺失值 |
| 事件进展和事实核对 | `/news/events` | 节点时间、证据和独立进展，详情同时链接到报道和来源 |

公开检索样本只用来判断页面类型与内容深度，适合对照新闻快报、每日精选和可复核基准。没有采集关键词搜索量或稳定排名。 [AI 热榜对照](https://aihot.news/) · [模型榜方法对照](https://modelsage.cn/leaderboards) · [模型实测对照](https://shice.ai/leaderboards/overall)

## 结构化数据与图片

首页初始响应输出 WebSite、WebPage、Organization 和维护者 Person。受检普通文章有 Article、NewsArticle 或 TechArticle 与 BreadcrumbList，保留 `isBasedOn`、`citation`、来源和日期。日报有 Article 和面包屑，模型榜有 Dataset、ItemList、BreadcrumbList 和 FAQPage。`FAQPage` 在本站属于低优先级；数据与可见正文保持一致优先。JSON-LD 语法检查和模板核对覆盖本轮样本，Google 富媒体测试未执行。 [Google Article 指南](https://developers.google.com/search/docs/appearance/structured-data/article?hl=en) · [本站 schema 代码](../../../apps/web/lib/seo.ts)

33 篇普通文章均有发布日期、修改日期和来源引用，24 篇提供作者，0 篇提供 `image` 或 `publisher`。61 个完整 HTML 样本均未输出 `og:image`。有权使用且确实代表内容的图片可用作分享图和 Article 图像。保留原始作者，清楚标注本站编辑与原媒体角色。事件时间线适用 `CollectionPage`、`ItemList` 或 Article，以实际内容为准。 [Article 图像建议](https://developers.google.com/search/docs/appearance/structured-data/article?hl=en) · [Discover 图像说明](https://developers.google.com/search/docs/appearance/google-discover)

抽查的 26 个同域图片文件均返回 200，17 个 WebP、9 个 SVG。61 个完整 HTML 的 754 个图片元素中，0 个缺 alt 属性，739 个 alt 为空，0 个带 srcset，19 个缺至少一个宽高属性。空 alt 包含大量装饰缩略图或重复的来源图标，需要按角色审核。234 个图片元素指向 `/api/img`，与 robots.txt 的 `Disallow: /api/` 冲突，影响依赖该 URL 的搜索引擎抓取。Lighthouse 估算首页和新闻分别可节省约 46 KiB 和 70 KiB。 [线上 robots.txt](https://news.ljhboard.cn/robots.txt) · [Google 图片指南](https://developers.google.com/search/docs/appearance/google-images)

## 性能与移动端

使用 Lighthouse 13.7.0 和无头 Chromium，在 Windows 上模拟移动网络与 CPU，三次结果按页面单独记录。移动端实测样本的 LCP 元素均为文字，详情页优先查首屏渲染等待和客户端加载。TBT 是实验室指标，Google CWV 的 INP 尚无现场数据。 [Google CWV 指标定义](https://web.dev/articles/vitals)

| 页面 | 性能分 | LCP | CLS | TBT |
| --- | ---: | ---: | ---: | ---: |
| 首页，移动 | 95 | 2.334 s | 0 | 8.5 ms |
| 新闻频道，移动 | 92 | 2.436 s | 0 | 6 ms |
| 文章详情，移动 | 90 | 2.859 s | 0 | 4 ms |
| 首页，桌面 | 93 | 1.255 s | 0 | 0 ms |

- 在 390px 视口复现新闻首条摘要高 384px，`line-clamp-2 block` 的 `block` 覆盖了两行截断所需的 display。隔离浏览器实验仅移除该类，摘要变为 48px。320px、390px 和 1440px 样本的页面整体宽度符合视口。首页「今日日报」的点击区域实测高 16px。 [新闻移动截图](screenshots/news-mobile.png) · [组件位置](../../../apps/web/components/hot-list.tsx#L95)
- 记录了 [移动首页](screenshots/home-mobile.png)、[桌面首页](screenshots/home-desktop.png)、[桌面新闻](screenshots/news-desktop.png)和[移动详情](screenshots/detail-mobile.png)。抽样期间首页 Lighthouse 曾因 robots.txt 请求超时扣分，公开直接请求为 200，不能据此判定 robots.txt 无效。

## AI 搜索与剩余证据

- robots.txt 允许所测主流 AI 搜索爬虫，`llms.txt` 和 `llms-full.txt` 返回 200。对 MCP 页面使用 OAI-SearchBot、PerplexityBot、Claude-SearchBot 标识的模拟请求均成功。模拟面向公开响应，平台召回、引用和搜索排名仍未取证。优先发布带出处的可引用小节、评分方法与时间线事实，保持 `llms.txt` 对真实线上内容的覆盖。 [站点 llms.txt](https://news.ljhboard.cn/llms.txt) · [Google AI 搜索指南](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide)
- Google、Bing 已通过登录资源只读查看。Google 和外链 API 凭据未配置，PageSpeed 匿名 API 限流。Bing 外链面板暂无数据，Common Crawl 图谱查询在本次时间预算内未返回结果，外链规模和质量尚无法量化。Firecrawl 和 DataForSEO 扩展不可用；本次采用直接 HTTP、浏览器、Sitemap 枚举和代码交叉验证。没有可用的自动化漂移基线，历史比较使用 10 月项目报告。未取得百度站长平台、GA4 或第三方 AI 引用数据。地图、本地商家和电商模块与站点类型无关。
