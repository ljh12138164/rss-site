export const signalSectionIds = [
  'technology',
  'skills',
  'news',
  'ai',
  'social',
  'finance',
  'games'
] as const

export type SignalSectionId = (typeof signalSectionIds)[number]
export type SignalSection = SignalSectionId

export interface SignalSectionConfig {
  id: SignalSectionId
  title: string
  shortTitle: string
  description: string
  path: string
  hasArticles: boolean
  hasRss: boolean
}

export const signalSections: readonly SignalSectionConfig[] = [
  {
    id: 'ai',
    title: 'AI',
    shortTitle: 'AI',
    description: 'OpenAI、ChatGPT、Anthropic、DeepSeek、GLM、Gemini 与 Qwen 的官方动态',
    path: '/ai',
    hasArticles: true,
    hasRss: true
  },
  {
    id: 'technology',
    title: '科技',
    shortTitle: '科技',
    description: '开发者社区、开源项目与科技媒体的当前热点',
    path: '/technology',
    hasArticles: true,
    hasRss: true
  },
  {
    id: 'news',
    title: '国内新闻',
    shortTitle: '新闻',
    description: '新华社、央视、中新网、澎湃、界面、百度与国际深度新闻报道',
    path: '/news',
    hasArticles: true,
    hasRss: true
  },
  {
    id: 'social',
    title: '社交热点',
    shortTitle: '社交',
    description: '视频、问答、极客社区与数字文化平台的当前热门内容',
    path: '/social',
    hasArticles: true,
    hasRss: true
  },
  {
    id: 'finance',
    title: '财经',
    shortTitle: '财经',
    description: '市场快讯、商业新闻、宏观分析与财经媒体的当前热点',
    path: '/finance',
    hasArticles: true,
    hasRss: true
  },
  {
    id: 'games',
    title: '游戏',
    shortTitle: '游戏',
    description: '游戏媒体、深度评论、独立游戏与主机平台动态',
    path: '/games',
    hasArticles: true,
    hasRss: true
  },
  {
    id: 'skills',
    title: 'Skills 排行榜',
    shortTitle: 'Skills',
    description: '当前热门与增长最快的 AI Agent Skills',
    path: '/skills',
    hasArticles: false,
    hasRss: false
  }
] as const

// 科技 Technology (42)
export const technologySources = [
  {
    id: 'github',
    name: 'GitHub Trending',
    code: 'GH',
    shortName: '开源榜',
    description: '每周热门中文开源项目',
    section: 'technology',
    itemLimit: 30,
    rsshubPath: '/github/trending/weekly/any/zh',
    isArticle: false,
    cronSchedule: '30 0,6,12,18 * * *',
    cronJobName: 'signal-ingest-github'
  },
  {
    id: 'hacker-news',
    name: 'Hacker News',
    code: 'HN',
    shortName: 'Hacker News',
    description: '热门技术讨论',
    section: 'technology',
    itemLimit: 30,
    rsshubPath: '/hackernews',
    isArticle: true,
    cronSchedule: '35 0,6,12,18 * * *',
    cronJobName: 'signal-ingest-hacker-news'
  },
  {
    id: 'juejin',
    name: '掘金',
    code: 'JJ',
    shortName: '掘金',
    description: '本周热门文章',
    section: 'technology',
    itemLimit: 30,
    rsshubPath: '/juejin/trending/all/weekly',
    isArticle: true,
    cronSchedule: '40 0,6,12,18 * * *',
    cronJobName: 'signal-ingest-juejin'
  },
  {
    id: 'ithome',
    name: 'IT之家',
    code: 'IT',
    shortName: 'IT之家',
    description: '热门科技资讯',
    section: 'technology',
    itemLimit: 30,
    rsshubPath: '/ithome/ranking/24h',
    isArticle: true,
    cronSchedule: '50 0,6,12,18 * * *',
    cronJobName: 'signal-ingest-ithome'
  },
  {
    id: '36kr',
    name: '36氪',
    code: '36',
    shortName: '36氪',
    description: '科技与商业热门资讯',
    section: 'technology',
    itemLimit: 30,
    rsshubPath: '/36kr/hot-list/24',
    isArticle: true,
    cronSchedule: '55 0,6,12,18 * * *',
    cronJobName: 'signal-ingest-36kr'
  },
  {
    id: 'github-blog',
    name: 'GitHub Blog',
    code: 'GH',
    shortName: 'GitHub Blog',
    description: 'GitHub 官方文章与产品动态',
    section: 'technology',
    itemLimit: 30,
    feedUrl: 'https://github.blog/feed/',
    isArticle: true,
    cronSchedule: '30 3,9,15,21 * * *',
    cronJobName: 'signal-ingest-github-blog'
  },
  {
    id: 'cloudflare-blog',
    name: 'Cloudflare Blog',
    code: 'CF',
    shortName: 'Cloudflare Blog',
    description: 'Cloudflare 官方技术文章与产品动态',
    section: 'technology',
    itemLimit: 20,
    rsshubPath: '/cloudflare/blog',
    isArticle: true,
    cronSchedule: '30 4,10,16,22 * * *',
    cronJobName: 'signal-ingest-cloudflare-blog'
  },
  {
    id: 'geekpark',
    name: '极客公园',
    code: 'GP',
    shortName: '极客公园',
    description: '前沿科技商业与大模型特稿',
    section: 'technology',
    itemLimit: 30,
    feedUrl: 'http://www.geekpark.net/rss',
    isArticle: true,
    cronSchedule: '35 3,9,15,21 * * *',
    cronJobName: 'signal-ingest-geekpark'
  },
  {
    id: 'nvidia',
    name: 'NVIDIA',
    code: 'NV',
    shortName: 'NVIDIA',
    description: 'NVIDIA 官方中文技术博客与企业动态',
    section: 'technology',
    itemLimit: 30,
    feeds: [
      { rsshubPath: '/nvidia/developer/zh-CN?limit=20' },
      { feedUrl: 'https://blogs.nvidia.cn/feed/' }
    ],
    isArticle: true,
    cronSchedule: '40 4,10,16,22 * * *',
    cronJobName: 'signal-ingest-nvidia'
  },
  {
    id: 'amd',
    name: 'AMD',
    code: 'AMD',
    shortName: 'AMD',
    description: 'AMD 官方中文新闻与新闻稿',
    section: 'technology',
    itemLimit: 30,
    feeds: [{ rsshubPath: '/amd/newsroom/all/zh-CN?limit=20' }],
    isArticle: true,
    cronSchedule: '50 4,10,16,22 * * *',
    cronJobName: 'signal-ingest-amd'
  },
  {
    id: 'the-decoder',
    name: 'The Decoder',
    code: 'TD',
    shortName: 'The Decoder',
    description: 'AI 新闻与分析，英文全文',
    section: 'technology',
    itemLimit: 30,
    rsshubPath: '/the-decoder/news?limit=60&filter_description=%5E%5Cs*%3C',
    isArticle: true,
    cronSchedule: '0 5,11,17,23 * * *',
    cronJobName: 'signal-ingest-the-decoder'
  },
  {
    id: 'arm',
    name: 'Arm',
    code: 'ARM',
    shortName: 'Arm',
    description: 'Arm 官方新闻稿与技术博客，英文全文',
    section: 'technology',
    itemLimit: 30,
    feeds: [{ rsshubPath: '/arm/news?limit=20' }, { rsshubPath: '/arm/blog?limit=20' }],
    isArticle: true,
    cronSchedule: '15 5,11,17,23 * * *',
    cronJobName: 'signal-ingest-arm'
  },
  {
    id: 'wheres-your-ed-at',
    name: 'Where’s Your Ed At',
    code: 'ED',
    shortName: 'Ed Zitron',
    description: 'Ed Zitron 的科技产业评论',
    section: 'technology',
    itemLimit: 20,
    feedUrl: 'https://www.wheresyoured.at/rss/',
    isArticle: true,
    cronSchedule: '12 4,10,16,22 * * *',
    cronJobName: 'signal-ingest-wheres-your-ed-at'
  },
  {
    id: 'chinatalk',
    name: 'ChinaTalk',
    code: 'CT',
    shortName: 'ChinaTalk',
    description: '中国科技、芯片与政策分析',
    section: 'technology',
    itemLimit: 20,
    rsshubPath: '/substack/subscribe/chinatalk',
    isArticle: true,
    cronSchedule: '13 4,10,16,22 * * *',
    cronJobName: 'signal-ingest-chinatalk'
  },
  {
    id: 'trail-of-bits',
    name: 'Trail of Bits Blog',
    code: 'TB',
    shortName: 'Trail of Bits',
    description: '软件安全研究与工程实践',
    section: 'technology',
    itemLimit: 20,
    feedUrl: 'https://blog.trailofbits.com/feed/',
    isArticle: true,
    cronSchedule: '14 4,10,16,22 * * *',
    cronJobName: 'signal-ingest-trail-of-bits'
  },
  {
    id: 'big-technology',
    name: 'Big Technology',
    code: 'BT',
    shortName: 'Big Technology',
    description: '大型科技公司与产业报道',
    section: 'technology',
    itemLimit: 20,
    feedUrl: 'https://www.bigtechnology.com/feed',
    isArticle: true,
    cronSchedule: '16 4,10,16,22 * * *',
    cronJobName: 'signal-ingest-big-technology'
  },
  {
    id: 'pragmatic-engineer',
    name: 'The Pragmatic Engineer',
    code: 'PE',
    shortName: 'Pragmatic Engineer',
    description: '软件工程团队与开发实务',
    section: 'technology',
    itemLimit: 20,
    feedUrl: 'https://blog.pragmaticengineer.com/rss/',
    isArticle: true,
    cronSchedule: '17 4,10,16,22 * * *',
    cronJobName: 'signal-ingest-pragmatic-engineer'
  },
  {
    id: 'newcomer',
    name: 'Newcomer',
    code: 'NC',
    shortName: 'Newcomer',
    description: '创业公司与科技投资报道',
    section: 'technology',
    itemLimit: 20,
    feedUrl: 'https://www.newcomer.co/feed',
    isArticle: true,
    cronSchedule: '18 4,10,16,22 * * *',
    cronJobName: 'signal-ingest-newcomer'
  },
  {
    id: 'vercel',
    name: 'Vercel',
    code: 'VC',
    shortName: 'Vercel',
    description: 'Vercel 官方博客与更新日志',
    section: 'technology',
    itemLimit: 20,
    feedUrl: 'https://vercel.com/atom',
    isArticle: true,
    cronSchedule: '19 4,10,16,22 * * *',
    cronJobName: 'signal-ingest-vercel'
  },
  {
    id: 'voidzero',
    name: 'VoidZero',
    code: 'VZ',
    shortName: 'VoidZero',
    description: 'JavaScript 工具链与开源项目动态',
    section: 'technology',
    itemLimit: 20,
    feedUrl: 'https://voidzero.dev/feed.xml',
    isArticle: true,
    cronSchedule: '21 4,10,16,22 * * *',
    cronJobName: 'signal-ingest-voidzero'
  },
  {
    id: 'chips-and-cheese',
    name: 'Chips and Cheese',
    code: 'CC',
    shortName: 'Chips and Cheese',
    description: '芯片架构与性能分析',
    section: 'technology',
    itemLimit: 20,
    feedUrl: 'https://chipsandcheese.com/feed/',
    isArticle: true,
    cronSchedule: '22 4,10,16,22 * * *',
    cronJobName: 'signal-ingest-chips-and-cheese'
  },
  {
    id: 'linear',
    name: 'Linear Now',
    code: 'LN',
    shortName: 'Linear',
    description: 'Linear 产品、设计与团队实践',
    section: 'technology',
    itemLimit: 20,
    feedUrl: 'https://linear.app/rss/now.xml',
    isArticle: true,
    cronSchedule: '23 4,10,16,22 * * *',
    cronJobName: 'signal-ingest-linear'
  },
  {
    id: 'ars-technica',
    name: 'Ars Technica',
    code: 'AT',
    shortName: 'Ars Technica',
    description: 'Ars Technica 的科技与 AI 报道',
    section: 'technology',
    itemLimit: 20,
    feeds: [
      { feedUrl: 'https://arstechnica.com/information-technology/feed/' },
      { feedUrl: 'https://arstechnica.com/ai/feed/' }
    ],
    isArticle: true,
    cronSchedule: '24 4,10,16,22 * * *',
    cronJobName: 'signal-ingest-ars-technica'
  },
  {
    id: '404-media',
    name: '404 Media',
    code: '404',
    shortName: '404 Media',
    description: '独立科技调查与报道',
    section: 'technology',
    itemLimit: 20,
    feedUrl: 'https://404media.co/rss/',
    isArticle: true,
    cronSchedule: '26 4,10,16,22 * * *',
    cronJobName: 'signal-ingest-404-media'
  },
  {
    id: 'bun',
    name: 'Bun',
    code: 'BN',
    shortName: 'Bun',
    description: 'Bun 官方版本发布与更新说明',
    section: 'technology',
    itemLimit: 20,
    feedUrl: 'https://bun.com/rss.xml',
    isArticle: true,
    cronSchedule: '27 4,10,16,22 * * *',
    cronJobName: 'signal-ingest-bun'
  },
  {
    id: 'rust-blog',
    name: 'Rust Blog',
    code: 'RS',
    shortName: 'Rust',
    description: 'Rust 官方博客与版本发布动态',
    section: 'technology',
    itemLimit: 20,
    feedUrl: 'https://blog.rust-lang.org/feed.xml',
    isArticle: true,
    cronSchedule: '28 4,10,16,22 * * *',
    cronJobName: 'signal-ingest-rust-blog'
  },
  {
    id: 'go-blog',
    name: 'Go Blog',
    code: 'GO',
    shortName: 'Go',
    description: 'Go 语言官方技术博客与生态更新',
    section: 'technology',
    itemLimit: 20,
    feedUrl: 'https://go.dev/blog/feed.atom',
    isArticle: true,
    cronSchedule: '29 4,10,16,22 * * *',
    cronJobName: 'signal-ingest-go-blog'
  },
  {
    id: 'svelte-blog',
    name: 'Svelte Blog',
    code: 'SV',
    shortName: 'Svelte',
    description: 'Svelte 与 SvelteKit 官方博客动态',
    section: 'technology',
    itemLimit: 20,
    feedUrl: 'https://svelte.dev/blog/rss.xml',
    isArticle: true,
    cronSchedule: '31 4,10,16,22 * * *',
    cronJobName: 'signal-ingest-svelte-blog'
  },
  {
    id: 'typescript-blog',
    name: 'TypeScript Blog',
    code: 'TS',
    shortName: 'TypeScript',
    description: 'TypeScript 官方发布说明与语言特性解析',
    section: 'technology',
    itemLimit: 20,
    feedUrl: 'https://devblogs.microsoft.com/typescript/feed/',
    isArticle: true,
    cronSchedule: '32 4,10,16,22 * * *',
    cronJobName: 'signal-ingest-typescript-blog'
  },
  {
    id: 'swift-blog',
    name: 'Swift Blog',
    code: 'SWF',
    shortName: 'Swift',
    description: 'Swift 官方语言更新与工程博客',
    section: 'technology',
    itemLimit: 20,
    feedUrl: 'https://www.swift.org/atom.xml',
    isArticle: true,
    cronSchedule: '33 4,10,16,22 * * *',
    cronJobName: 'signal-ingest-swift-blog'
  },
  {
    id: 'kotlin-blog',
    name: 'Kotlin Blog',
    code: 'KT',
    shortName: 'Kotlin',
    description: 'Kotlin 官方博客、多平台与工具链动态',
    section: 'technology',
    itemLimit: 20,
    feedUrl: 'https://blog.jetbrains.com/kotlin/feed/',
    isArticle: true,
    cronSchedule: '34 4,10,16,22 * * *',
    cronJobName: 'signal-ingest-kotlin-blog'
  },
  {
    id: 'netflix-tech',
    name: 'Netflix Tech Blog',
    code: 'NF',
    shortName: 'Netflix',
    description: 'Netflix 工程团队架构与系统实践博客',
    section: 'technology',
    itemLimit: 20,
    feedUrl: 'https://netflixtechblog.com/feed',
    isArticle: true,
    cronSchedule: '37 4,10,16,22 * * *',
    cronJobName: 'signal-ingest-netflix-tech'
  },
  {
    id: 'meta-engineering',
    name: 'Meta Engineering',
    code: 'ME',
    shortName: 'Meta Eng',
    description: 'Meta 工程团队系统、基础设施与 AI 实践',
    section: 'technology',
    itemLimit: 20,
    feedUrl: 'https://engineering.fb.com/feed/',
    isArticle: true,
    cronSchedule: '38 4,10,16,22 * * *',
    cronJobName: 'signal-ingest-meta-engineering'
  },
  {
    id: 'smashing-magazine',
    name: 'Smashing Magazine',
    code: 'SM',
    shortName: 'Smashing',
    description: 'Web 前端工程、CSS 与交互设计长文',
    section: 'technology',
    itemLimit: 20,
    feedUrl: 'https://www.smashingmagazine.com/feed/',
    isArticle: true,
    cronSchedule: '41 4,10,16,22 * * *',
    cronJobName: 'signal-ingest-smashing-magazine'
  },
  {
    id: 'js-weekly',
    name: 'JavaScript Weekly',
    code: 'JW',
    shortName: 'JS Weekly',
    description: 'JavaScript 生态与前端工具精选周刊',
    section: 'technology',
    itemLimit: 20,
    feedUrl: 'https://javascriptweekly.com/rss/',
    isArticle: true,
    cronSchedule: '42 4,10,16,22 * * *',
    cronJobName: 'signal-ingest-js-weekly'
  },
  {
    id: 'golang-weekly',
    name: 'Golang Weekly',
    code: 'GW',
    shortName: 'Go Weekly',
    description: 'Go 语言社区开源库与工程实践周刊',
    section: 'technology',
    itemLimit: 20,
    feedUrl: 'https://golangweekly.com/rss/',
    isArticle: true,
    cronSchedule: '43 4,10,16,22 * * *',
    cronJobName: 'signal-ingest-golang-weekly'
  },
  {
    id: 'this-week-in-rust',
    name: 'This Week in Rust',
    code: 'TW',
    shortName: 'Rust Weekly',
    description: 'Rust 社区每周进展、RFC 与热门项目汇总',
    section: 'technology',
    itemLimit: 20,
    feedUrl: 'https://this-week-in-rust.org/atom.xml',
    isArticle: true,
    cronSchedule: '44 4,10,16,22 * * *',
    cronJobName: 'signal-ingest-this-week-in-rust'
  },
  {
    id: 'krebs-security',
    name: 'Krebs on Security',
    code: 'KS',
    shortName: 'Krebs',
    description: '网络安全深度调查与漏洞事件报道',
    section: 'technology',
    itemLimit: 20,
    feedUrl: 'https://krebsonsecurity.com/feed/',
    isArticle: true,
    cronSchedule: '45 4,10,16,22 * * *',
    cronJobName: 'signal-ingest-krebs-security'
  },
  {
    id: 'mit-tech-review',
    name: 'MIT Technology Review',
    code: 'MTR',
    shortName: 'MIT Tech',
    description: '麻省理工科技评论前沿科技与 AI 报道',
    section: 'technology',
    itemLimit: 20,
    feedUrl: 'https://www.technologyreview.com/feed/',
    isArticle: true,
    cronSchedule: '46 4,10,16,22 * * *',
    cronJobName: 'signal-ingest-mit-tech-review'
  },
  {
    id: 'ruanyifeng',
    name: '阮一峰科技爱好者周刊',
    code: 'RYF',
    shortName: '阮一峰',
    description: '科技爱好者周刊，记录每周值得分享的科技内容',
    section: 'technology',
    itemLimit: 20,
    feedUrl: 'https://www.ruanyifeng.com/blog/atom.xml',
    isArticle: true,
    cronSchedule: '47 4,10,16,22 * * *',
    cronJobName: 'signal-ingest-ruanyifeng'
  },
  {
    id: 'chrome',
    name: 'Chrome Developers',
    code: 'CR',
    shortName: 'Chrome',
    description: 'Chrome 官方开发者博客，涵盖 Web 平台、DevTools 与端侧 AI',
    section: 'technology',
    itemLimit: 20,
    rsshubPath: '/chrome/blog',
    isArticle: true,
    cronSchedule: '48 4,10,16,22 * * *',
    cronJobName: 'signal-ingest-chrome'
  },
  {
    id: 'supabase',
    name: 'Supabase',
    code: 'SB',
    shortName: 'Supabase',
    description: 'Supabase 官方工程博客、Postgres 深度实践与新功能发布，英文全文',
    section: 'technology',
    itemLimit: 15,
    rsshubPath: '/supabase/blog',
    isArticle: true,
    cronSchedule: '49 4,10,16,22 * * *',
    cronJobName: 'signal-ingest-supabase'
  }
] as const

// Skills (2)
export const skillSources = [
  {
    id: 'skills-all-time',
    name: 'skills.sh 最热门',
    code: 'TOP',
    shortName: '最热门',
    description: '当前安装量领先的 Skills',
    section: 'skills',
    itemLimit: 100,
    rsshubPath: '/skills-sh/details/all-time?format=json',
    skillMetadata: true,
    isArticle: false,
    cronSchedule: '40 3,9,15,21 * * *',
    cronJobName: 'signal-ingest-skills-all-time'
  },
  {
    id: 'skills-trending',
    name: 'skills.sh 增长最快',
    code: 'UP',
    shortName: '增长最快',
    description: '过去 24 小时增长最快的 Skills',
    section: 'skills',
    itemLimit: 100,
    rsshubPath: '/skills-sh/details/trending?format=json',
    skillMetadata: true,
    isArticle: false,
    cronSchedule: '50 3,9,15,21 * * *',
    cronJobName: 'signal-ingest-skills-trending'
  }
] as const

// 新闻 News (10)
export const newsSources = [
  {
    id: 'xinhua',
    name: '新华社',
    code: 'XH',
    shortName: '新华社',
    description: '新华网新闻',
    section: 'news',
    itemLimit: 30,
    rsshubPath: '/news/xhsxw?limit=30',
    isArticle: true,
    cronSchedule: '0 1,7,13,19 * * *',
    cronJobName: 'signal-ingest-xinhua'
  },
  {
    id: 'cctv',
    name: '央视国内',
    code: 'TV',
    shortName: '央视',
    description: '央视国内新闻',
    section: 'news',
    itemLimit: 30,
    rsshubPath: '/cctv/china',
    isArticle: true,
    cronSchedule: '5 1,7,13,19 * * *',
    cronJobName: 'signal-ingest-cctv'
  },
  {
    id: 'chinanews',
    name: '中国新闻网',
    code: 'CN',
    shortName: '中新网',
    description: '中新网滚动新闻',
    section: 'news',
    itemLimit: 30,
    rsshubPath: '/chinanews?limit=30',
    isArticle: true,
    cronSchedule: '10 1,7,13,19 * * *',
    cronJobName: 'signal-ingest-chinanews'
  },
  {
    id: 'thepaper',
    name: '澎湃热榜',
    code: 'PP',
    shortName: '澎湃',
    description: '澎湃新闻热榜',
    section: 'news',
    itemLimit: 30,
    rsshubPath: '/thepaper/sidebar/hotNews',
    isArticle: true,
    cronSchedule: '15 1,7,13,19 * * *',
    cronJobName: 'signal-ingest-thepaper'
  },
  {
    id: 'jiemian',
    name: '界面中国',
    code: 'JM',
    shortName: '界面',
    description: '界面新闻中国频道',
    section: 'news',
    itemLimit: 30,
    rsshubPath: '/jiemian/lists/71',
    isArticle: true,
    cronSchedule: '20 1,7,13,19 * * *',
    cronJobName: 'signal-ingest-jiemian'
  },
  {
    id: 'baidu',
    name: '百度热搜',
    code: 'BD',
    shortName: '百度',
    description: '百度实时热搜',
    section: 'news',
    itemLimit: 30,
    rsshubPath: '/baidu/top/realtime',
    isArticle: true,
    cronSchedule: '25 1,7,13,19 * * *',
    cronJobName: 'signal-ingest-baidu'
  },
  {
    id: 'propublica',
    name: 'ProPublica',
    code: 'PB',
    shortName: 'ProPublica',
    description: '非营利调查新闻与公共利益深度报道，英文全文',
    section: 'news',
    itemLimit: 20,
    feedUrl: 'https://www.propublica.org/feeds/propublica/main',
    isArticle: true,
    cronSchedule: '1 5,11,17,23 * * *',
    cronJobName: 'signal-ingest-propublica'
  },
  {
    id: 'grist',
    name: 'Grist',
    code: 'GR',
    shortName: 'Grist',
    description: '气候、能源与环境调查新闻，英文全文',
    section: 'news',
    itemLimit: 20,
    feedUrl: 'https://grist.org/feed/',
    isArticle: true,
    cronSchedule: '2 5,11,17,23 * * *',
    cronJobName: 'signal-ingest-grist'
  },
  {
    id: 'restofworld',
    name: 'Rest of World',
    code: 'RW',
    shortName: 'Rest of World',
    description: '全球非西方世界科技、产业与社会深度报道，英文全文',
    section: 'news',
    itemLimit: 20,
    rsshubPath: '/restofworld/latest',
    isArticle: true,
    cronSchedule: '24 5,11,17,23 * * *',
    cronJobName: 'signal-ingest-restofworld'
  },
  {
    id: 'semafor',
    name: 'Semafor',
    code: 'SF',
    shortName: 'Semafor',
    description: '全球政经、科技与商业深度新闻资讯，英文全文',
    section: 'news',
    itemLimit: 20,
    feedUrl: 'https://feeds.ljhboard.cn/semafor',
    isArticle: true,
    cronSchedule: '26 5,11,17,23 * * *',
    cronJobName: 'signal-ingest-semafor'
  }
] as const

// AI 平台 (35)
export const aiSources = [
  {
    id: 'openai',
    name: 'OpenAI',
    code: 'OA',
    shortName: 'OpenAI',
    description: '官方新闻与开发者工程博客，英文全文',
    section: 'ai',
    itemLimit: 30,
    feeds: [
      { rsshubPath: '/openai/news?limit=20' },
      { rsshubPath: '/openai/developers/blog?limit=20' }
    ],
    isArticle: true,
    cronSchedule: '0 2,8,14,20 * * *',
    cronJobName: 'signal-ingest-openai'
  },
  {
    id: 'chatgpt',
    name: 'ChatGPT',
    code: 'CG',
    shortName: 'ChatGPT',
    description: '产品更新日志',
    section: 'ai',
    itemLimit: 20,
    rsshubPath: '/openai/chatgpt/release-notes',
    isArticle: true,
    cronSchedule: '45 0,6,12,18 * * *',
    cronJobName: 'signal-ingest-chatgpt'
  },
  {
    id: 'anthropic',
    name: 'Anthropic',
    code: 'AN',
    shortName: 'Anthropic',
    description: '官方文章与研究',
    section: 'ai',
    itemLimit: 20,
    rsshubPath: '/anthropic/news?limit=20',
    isArticle: true,
    cronSchedule: '5 2,8,14,20 * * *',
    cronJobName: 'signal-ingest-anthropic'
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    code: 'DS',
    shortName: 'DeepSeek',
    description: '官方公告',
    section: 'ai',
    itemLimit: 20,
    rsshubPath: '/deepseek/news',
    isArticle: true,
    cronSchedule: '10 2,8,14,20 * * *',
    cronJobName: 'signal-ingest-deepseek'
  },
  {
    id: 'glm',
    name: '智谱 GLM',
    code: 'GL',
    shortName: 'GLM',
    description: '模型与平台更新',
    section: 'ai',
    itemLimit: 20,
    feedUrl: 'https://docs.bigmodel.cn/cn/update/new-releases/rss.xml',
    titleFromFirstStrong: true,
    urlFromFirstAnchor: true,
    isArticle: true,
    cronSchedule: '15 0,6,12,18 * * *',
    cronJobName: 'signal-ingest-glm'
  },
  {
    id: 'google-ai',
    name: 'Google AI / Gemini',
    code: 'GM',
    shortName: 'Gemini',
    description: '官方文章',
    section: 'ai',
    itemLimit: 20,
    feedUrl: 'https://feeds.ljhboard.cn/google-ai',
    isArticle: true,
    cronSchedule: '20 0,6,12,18 * * *',
    cronJobName: 'signal-ingest-google-ai'
  },
  {
    id: 'antigravity',
    name: 'Google Antigravity',
    code: 'AG',
    shortName: 'Antigravity',
    description: 'Google Antigravity 官方博客与产品动态',
    section: 'ai',
    itemLimit: 20,
    rsshubPath: '/google/antigravity/blog/zh-CN',
    isArticle: true,
    cronSchedule: '35 4,10,16,22 * * *',
    cronJobName: 'signal-ingest-antigravity'
  },
  {
    id: 'qwen',
    name: 'Qwen',
    code: 'QW',
    shortName: 'Qwen',
    description: '官方文章与研究',
    section: 'ai',
    itemLimit: 20,
    rsshubPath: '/qwen/blog/zh-CN',
    isArticle: true,
    cronSchedule: '25 0,6,12,18 * * *',
    cronJobName: 'signal-ingest-qwen'
  },
  {
    id: 'groq',
    name: 'Groq',
    code: 'GQ',
    shortName: 'Groq',
    description: 'Groq 官方博客与新闻',
    section: 'ai',
    itemLimit: 20,
    rsshubPath: '/groq/blog',
    isArticle: true,
    cronSchedule: '51 0,6,12,18 * * *',
    cronJobName: 'signal-ingest-groq'
  },
  {
    id: 'cohere',
    name: 'Cohere',
    code: 'CO',
    shortName: 'Cohere',
    description: 'Cohere 官方博客英文全文',
    section: 'ai',
    itemLimit: 20,
    rsshubPath: '/cohere/blog?limit=20',
    isArticle: true,
    cronSchedule: '20 5,11,17,23 * * *',
    cronJobName: 'signal-ingest-cohere'
  },
  {
    id: 'minimax',
    name: 'MiniMax',
    code: 'MM',
    shortName: 'MiniMax',
    description: 'MiniMax 官方博客与新闻动态，英文全文',
    section: 'ai',
    itemLimit: 30,
    feeds: [{ rsshubPath: '/minimax/blog?limit=20' }, { rsshubPath: '/minimax/news?limit=20' }],
    isArticle: true,
    cronSchedule: '25 5,11,17,23 * * *',
    cronJobName: 'signal-ingest-minimax'
  },
  {
    id: 'kimi',
    name: 'Kimi',
    code: 'KM',
    shortName: 'Kimi',
    description: 'Kimi 官方研究博客与开源模型发布，英文全文',
    section: 'ai',
    itemLimit: 20,
    rsshubPath: '/kimi/blog',
    isArticle: true,
    cronSchedule: '40 5,11,17,23 * * *',
    cronJobName: 'signal-ingest-kimi'
  },
  {
    id: 'vllm',
    name: 'vLLM',
    code: 'VL',
    shortName: 'vLLM',
    description: 'vLLM 官方技术博客、版本发布与模型适配指南，英文全文',
    section: 'ai',
    itemLimit: 20,
    rsshubPath: '/vllm/blog',
    isArticle: true,
    cronSchedule: '45 5,11,17,23 * * *',
    cronJobName: 'signal-ingest-vllm'
  },
  {
    id: 'modal',
    name: 'Modal',
    code: 'MD',
    shortName: 'Modal',
    description: 'Modal 官方工程博客、AI 基础设施与沙箱技术，英文全文',
    section: 'ai',
    itemLimit: 20,
    rsshubPath: '/modal/blog',
    isArticle: true,
    cronSchedule: '50 5,11,17,23 * * *',
    cronJobName: 'signal-ingest-modal'
  },
  {
    id: 'elevenlabs',
    name: 'ElevenLabs',
    code: 'EL',
    shortName: 'ElevenLabs',
    description: '官方语音 AI 研究、产品动态与客户案例',
    section: 'ai',
    itemLimit: 20,
    rsshubPath: '/elevenlabs/blog',
    isArticle: true,
    cronSchedule: '55 5,11,17,23 * * *',
    cronJobName: 'signal-ingest-elevenlabs'
  },
  {
    id: 'sierra',
    name: 'Sierra',
    code: 'SR',
    shortName: 'Sierra',
    description: '企业级 AI Agent 平台官方新闻、研究与工程实践全文',
    section: 'ai',
    itemLimit: 20,
    rsshubPath: '/sierra/blog',
    isArticle: true,
    cronSchedule: '0 0,6,12,18 * * *',
    cronJobName: 'signal-ingest-sierra'
  },
  {
    id: 'apple-ml',
    name: 'Apple ML',
    code: 'AM',
    shortName: 'Apple ML',
    description: '机器学习研究博客、工程长文与论文摘要全文',
    section: 'ai',
    itemLimit: 20,
    rsshubPath: '/apple/ml-research',
    isArticle: true,
    cronSchedule: '5 0,6,12,18 * * *',
    cronJobName: 'signal-ingest-apple-ml'
  },
  {
    id: 'together',
    name: 'Together AI',
    code: 'TA',
    shortName: 'Together',
    description: 'AI 模型发布、推理工程与系统研究博客全文',
    section: 'ai',
    itemLimit: 20,
    rsshubPath: '/together/blog',
    isArticle: true,
    cronSchedule: '10 0,6,12,18 * * *',
    cronJobName: 'signal-ingest-together'
  },
  {
    id: 'huggingface',
    name: 'Hugging Face Blog',
    code: 'HF',
    shortName: 'Hugging Face',
    description: '开源模型、数据集与机器学习工程博客全文',
    section: 'ai',
    itemLimit: 20,
    rsshubPath: '/huggingface/blog',
    isArticle: true,
    cronSchedule: '12 0,6,12,18 * * *',
    cronJobName: 'signal-ingest-huggingface'
  },
  {
    id: 'lmsys',
    name: 'LMSYS Org Blog',
    code: 'LM',
    shortName: 'LMSYS',
    description: '开源 AI 基础设施、模型服务与推理优化博客全文',
    section: 'ai',
    itemLimit: 20,
    rsshubPath: '/lmsys/blog',
    isArticle: true,
    cronSchedule: '13 0,6,12,18 * * *',
    cronJobName: 'signal-ingest-lmsys'
  },
  {
    id: 'allenai',
    name: 'Ai2 Research',
    code: 'A2',
    shortName: 'Ai2',
    description: 'Ai2 开放模型、数据集与研究成果',
    section: 'ai',
    itemLimit: 20,
    rsshubPath: '/allenai/blog',
    isArticle: true,
    cronSchedule: '14 0,6,12,18 * * *',
    cronJobName: 'signal-ingest-allenai'
  },
  {
    id: 'hunyuan',
    name: '腾讯混元 Research',
    code: 'HY',
    shortName: '混元',
    description: '腾讯混元模型发布与研究文章全文',
    section: 'ai',
    itemLimit: 20,
    rsshubPath: '/tencent/hunyuan/research',
    isArticle: true,
    cronSchedule: '16 0,6,12,18 * * *',
    cronJobName: 'signal-ingest-hunyuan'
  },
  {
    id: 'liquidai',
    name: 'Liquid AI Blog',
    code: 'LQ',
    shortName: 'Liquid AI',
    description: '端侧基础模型、推理工程与研究博客全文',
    section: 'ai',
    itemLimit: 20,
    rsshubPath: '/liquidai/blog',
    isArticle: true,
    cronSchedule: '17 0,6,12,18 * * *',
    cronJobName: 'signal-ingest-liquidai'
  },
  {
    id: 'meta-ai',
    name: 'Meta AI Blog',
    code: 'MA',
    shortName: 'Meta AI',
    description: 'Meta AI 官方研究、开源模型与技术博客全文',
    section: 'ai',
    itemLimit: 12,
    rsshubPath: '/meta/ai/blog',
    isArticle: true,
    cronSchedule: '18 0,6,12,18 * * *',
    cronJobName: 'signal-ingest-meta-ai'
  },
  {
    id: 'lilian-weng',
    name: "Lil'Log",
    code: 'LW',
    shortName: "Lil'Log",
    description: '前 OpenAI 安全主管技术深度长文',
    section: 'ai',
    itemLimit: 20,
    feedUrl: 'https://lilianweng.github.io/index.xml',
    isArticle: true,
    cronSchedule: '45 3,9,15,21 * * *',
    cronJobName: 'signal-ingest-lilian-weng'
  },
  {
    id: 'simon-willison',
    name: 'Simon Willison',
    code: 'SW',
    shortName: 'Simon W',
    description: 'LLM 与 AI 开发者前沿专栏',
    section: 'ai',
    itemLimit: 20,
    feedUrl: 'https://feeds.ljhboard.cn/simon-willison',
    isArticle: true,
    cronSchedule: '55 3,9,15,21 * * *',
    cronJobName: 'signal-ingest-simon-willison'
  },
  {
    id: 'metr',
    name: 'METR',
    code: 'MT',
    shortName: 'METR',
    description: 'AI 模型能力与安全评估研究',
    section: 'ai',
    itemLimit: 20,
    feedUrl: 'https://metr.org/feed.xml',
    isArticle: true,
    cronSchedule: '1 0,6,12,18 * * *',
    cronJobName: 'signal-ingest-metr'
  },
  {
    id: 'bair',
    name: 'Berkeley AI Research',
    code: 'BR',
    shortName: 'BAIR',
    description: '伯克利人工智能研究实验室博客',
    section: 'ai',
    itemLimit: 20,
    feedUrl: 'https://bair.berkeley.edu/blog/feed.xml',
    isArticle: true,
    cronSchedule: '2 0,6,12,18 * * *',
    cronJobName: 'signal-ingest-bair'
  },
  {
    id: 'ahead-of-ai',
    name: 'Ahead of AI',
    code: 'AA',
    shortName: 'Ahead of AI',
    description: 'Sebastian Raschka 的大模型技术专栏',
    section: 'ai',
    itemLimit: 20,
    feedUrl: 'https://magazine.sebastianraschka.com/feed',
    isArticle: true,
    cronSchedule: '3 0,6,12,18 * * *',
    cronJobName: 'signal-ingest-ahead-of-ai'
  },
  {
    id: 'aws-ml',
    name: 'AWS Machine Learning Blog',
    code: 'AW',
    shortName: 'AWS ML',
    description: 'AWS 机器学习工程与实践',
    section: 'ai',
    itemLimit: 20,
    rsshubPath: '/amazon/blogs/machine-learning',
    isArticle: true,
    cronSchedule: '4 0,6,12,18 * * *',
    cronJobName: 'signal-ingest-aws-ml'
  },
  {
    id: 'redwood-research',
    name: 'Redwood Research',
    code: 'RR',
    shortName: 'Redwood',
    description: '前沿 AI 安全研究',
    section: 'ai',
    itemLimit: 20,
    feedUrl: 'https://blog.redwoodresearch.org/feed',
    isArticle: true,
    cronSchedule: '6 0,6,12,18 * * *',
    cronJobName: 'signal-ingest-redwood-research'
  },
  {
    id: 'interconnects',
    name: 'Interconnects',
    code: 'IC',
    shortName: 'Interconnects',
    description: 'Nathan Lambert 的开放模型与 AI 研究专栏',
    section: 'ai',
    itemLimit: 20,
    feedUrl: 'https://www.interconnects.ai/feed',
    isArticle: true,
    cronSchedule: '7 0,6,12,18 * * *',
    cronJobName: 'signal-ingest-interconnects'
  },
  {
    id: 'import-ai',
    name: 'Import AI',
    code: 'IA',
    shortName: 'Import AI',
    description: 'Jack Clark 的 AI 研究与政策周报',
    section: 'ai',
    itemLimit: 20,
    rsshubPath: '/substack/subscribe/importai',
    isArticle: true,
    cronSchedule: '8 0,6,12,18 * * *',
    cronJobName: 'signal-ingest-import-ai'
  },
  {
    id: 'latent-space',
    name: 'Latent Space',
    code: 'LS',
    shortName: 'Latent Space',
    description: 'AI 工程访谈与行业动态',
    section: 'ai',
    itemLimit: 20,
    feedUrl: 'https://www.latent.space/feed',
    isArticle: true,
    cronSchedule: '9 0,6,12,18 * * *',
    cronJobName: 'signal-ingest-latent-space'
  },
  {
    id: 'dwarkesh',
    name: 'Dwarkesh Patel',
    code: 'DP',
    shortName: 'Dwarkesh',
    description: 'AI、科技与研究者长访谈',
    section: 'ai',
    itemLimit: 20,
    rsshubPath: '/substack/subscribe/dwarkesh',
    isArticle: true,
    cronSchedule: '11 0,6,12,18 * * *',
    cronJobName: 'signal-ingest-dwarkesh'
  }
] as const

// 社交热点 Social (12)
export const socialSources = [
  {
    id: 'bilibili',
    name: '哔哩哔哩综合热门',
    code: 'BI',
    shortName: 'B 站',
    description: '全站热门视频',
    section: 'social',
    itemLimit: 30,
    rsshubPath: '/bilibili/popular/all',
    isArticle: true,
    cronSchedule: '30 1,7,13,19 * * *',
    cronJobName: 'signal-ingest-bilibili'
  },
  {
    id: 'zhihu',
    name: '知乎热榜',
    code: 'ZH',
    shortName: '知乎',
    description: '知乎热门问题',
    section: 'social',
    itemLimit: 30,
    rsshubPath: '/zhihu/hot',
    isArticle: true,
    cronSchedule: '35 1,7,13,19 * * *',
    cronJobName: 'signal-ingest-zhihu'
  },
  {
    id: 'coolapk',
    name: '酷安热榜',
    code: 'CK',
    shortName: '酷安',
    description: '数码与科技讨论',
    section: 'social',
    itemLimit: 30,
    rsshubPath: '/coolapk/hot',
    isArticle: true,
    cronSchedule: '40 1,7,13,19 * * *',
    cronJobName: 'signal-ingest-coolapk'
  },
  {
    id: 'hupu',
    name: '虎扑话题',
    code: 'HP',
    shortName: '虎扑',
    description: '热门社区话题',
    section: 'social',
    itemLimit: 30,
    rsshubPath: '/hupu/all/topic-daily',
    isArticle: true,
    cronSchedule: '45 1,7,13,19 * * *',
    cronJobName: 'signal-ingest-hupu'
  },
  {
    id: 'sspai',
    name: '少数派 Matrix',
    code: 'SP',
    shortName: '少数派',
    description: '数字生活社区文章',
    section: 'social',
    itemLimit: 30,
    rsshubPath: '/sspai/matrix',
    isArticle: true,
    cronSchedule: '50 1,7,13,19 * * *',
    cronJobName: 'signal-ingest-sspai'
  },
  {
    id: 'toutiao',
    name: '今日头条热榜',
    code: 'TT',
    shortName: '头条',
    description: '今日头条热门话题',
    section: 'social',
    itemLimit: 30,
    rsshubPath: '/toutiao/channel/news_hot',
    isArticle: true,
    cronSchedule: '55 1,7,13,19 * * *',
    cronJobName: 'signal-ingest-toutiao'
  },
  {
    id: 'ifanr',
    name: '爱范儿',
    code: 'IF',
    shortName: '爱范儿',
    description: '数字消费、产品文化与生活方式社区报道',
    section: 'social',
    itemLimit: 20,
    feedUrl: 'https://www.ifanr.com/feed',
    isArticle: true,
    cronSchedule: '3 5,11,17,23 * * *',
    cronJobName: 'signal-ingest-ifanr'
  },
  {
    id: 'appinn',
    name: '小众软件',
    code: 'AP',
    shortName: '小众软件',
    description: '实用软件推荐与数字效率工具社区',
    section: 'social',
    itemLimit: 20,
    feedUrl: 'https://www.appinn.com/feed/',
    isArticle: true,
    cronSchedule: '4 5,11,17,23 * * *',
    cronJobName: 'signal-ingest-appinn'
  },
  {
    id: 'solidot',
    name: 'Solidot',
    code: 'SD',
    shortName: 'Solidot',
    description: '中文开源、极客与互联网社区资讯',
    section: 'social',
    itemLimit: 20,
    feedUrl: 'https://www.solidot.org/index.rss',
    isArticle: true,
    cronSchedule: '5 5,11,17,23 * * *',
    cronJobName: 'signal-ingest-solidot'
  },
  {
    id: 'lifehacker',
    name: 'Lifehacker',
    code: 'LH',
    shortName: 'Lifehacker',
    description: '数字生活技巧、效率实践与消费社区指南，英文全文',
    section: 'social',
    itemLimit: 20,
    feedUrl: 'https://lifehacker.com/feed/rss',
    isArticle: true,
    cronSchedule: '6 5,11,17,23 * * *',
    cronJobName: 'signal-ingest-lifehacker'
  },
  {
    id: 'torrentfreak',
    name: 'TorrentFreak',
    code: 'TF',
    shortName: 'TorrentFreak',
    description: '数字版权、流媒体政策与 P2P 社区文化报道，英文全文',
    section: 'social',
    itemLimit: 20,
    feedUrl: 'https://torrentfreak.com/feed/',
    isArticle: true,
    cronSchedule: '7 5,11,17,23 * * *',
    cronJobName: 'signal-ingest-torrentfreak'
  },
  {
    id: 'daring-fireball',
    name: 'Daring Fireball',
    code: 'DF',
    shortName: 'Daring Fireball',
    description: '互联网生态与苹果社区观察评论，英文全文',
    section: 'social',
    itemLimit: 20,
    feedUrl: 'https://daringfireball.net/feeds/main',
    isArticle: true,
    cronSchedule: '8 5,11,17,23 * * *',
    cronJobName: 'signal-ingest-daring-fireball'
  }
] as const

// 财经 Finance (13)
export const financeSources = [
  {
    id: 'wallstreetcn',
    name: '华尔街见闻',
    code: 'WS',
    shortName: '见闻',
    description: '市场与商业热门文章',
    section: 'finance',
    itemLimit: 30,
    rsshubPath: '/wallstreetcn/hot/day',
    isArticle: true,
    cronSchedule: '30 2,8,14,20 * * *',
    cronJobName: 'signal-ingest-wallstreetcn'
  },
  {
    id: 'cls',
    name: '财联社',
    code: 'CL',
    shortName: '财联社',
    description: '热门财经新闻',
    section: 'finance',
    itemLimit: 30,
    rsshubPath: '/cls/hot?limit=20',
    isArticle: true,
    cronSchedule: '35 2,8,14,20 * * *',
    cronJobName: 'signal-ingest-cls'
  },
  {
    id: 'jin10',
    name: '金十数据',
    code: 'J10',
    shortName: '金十',
    description: '市场快讯',
    section: 'finance',
    itemLimit: 30,
    rsshubPath: '/jin10/topic/343',
    isArticle: true,
    cronSchedule: '40 2,8,14,20 * * *',
    cronJobName: 'signal-ingest-jin10'
  },
  {
    id: 'yicai',
    name: '第一财经',
    code: 'YC',
    shortName: '一财',
    description: '财经头条',
    section: 'finance',
    itemLimit: 30,
    rsshubPath: '/yicai/headline',
    isArticle: true,
    cronSchedule: '50 2,8,14,20 * * *',
    cronJobName: 'signal-ingest-yicai'
  },
  {
    id: 'stcn',
    name: '证券时报',
    code: 'ST',
    shortName: '证券时报',
    description: '证券市场要闻',
    section: 'finance',
    itemLimit: 30,
    feedUrl: 'https://www.stcn.com/article/list/yw.html',
    isArticle: true,
    cronSchedule: '55 2,8,14,20 * * *',
    cronJobName: 'signal-ingest-stcn'
  },
  {
    id: 'fortune',
    name: 'Fortune',
    code: 'FO',
    shortName: 'Fortune',
    description: '财富商业、科技公司与全球市场深度报道，英文全文',
    section: 'finance',
    itemLimit: 20,
    feedUrl: 'https://fortune.com/feed/',
    isArticle: true,
    cronSchedule: '9 5,11,17,23 * * *',
    cronJobName: 'signal-ingest-fortune'
  },
  {
    id: 'dl-news',
    name: 'DL News',
    code: 'DL',
    shortName: 'DL News',
    description: '全球加密金融、监管与 DeFi 机构市场报道，英文全文',
    section: 'finance',
    itemLimit: 20,
    feedUrl: 'https://www.dlnews.com/arc/outboundfeeds/rss/',
    isArticle: true,
    cronSchedule: '10 5,11,17,23 * * *',
    cronJobName: 'signal-ingest-dl-news'
  },
  {
    id: 'marginal-revolution',
    name: 'Marginal Revolution',
    code: 'MR',
    shortName: 'Marginal Rev',
    description: 'Tyler Cowen 经济学、市场制度与宏观研究专栏，英文全文',
    section: 'finance',
    itemLimit: 20,
    feedUrl: 'https://marginalrevolution.com/feed',
    isArticle: true,
    cronSchedule: '11 5,11,17,23 * * *',
    cronJobName: 'signal-ingest-marginal-revolution'
  },
  {
    id: 'ritholtz',
    name: 'The Big Picture',
    code: 'BP',
    shortName: 'Big Picture',
    description: 'Barry Ritholtz 宏观市场策略与财富管理观察，英文全文',
    section: 'finance',
    itemLimit: 20,
    feedUrl: 'https://ritholtz.com/feed/',
    isArticle: true,
    cronSchedule: '12 5,11,17,23 * * *',
    cronJobName: 'signal-ingest-ritholtz'
  },
  {
    id: 'abnormal-returns',
    name: 'Abnormal Returns',
    code: 'AR',
    shortName: 'Abnormal',
    description: '每日金融市场、量化与资产配置深度文摘，英文全文',
    section: 'finance',
    itemLimit: 20,
    feedUrl: 'https://abnormalreturns.com/feed/',
    isArticle: true,
    cronSchedule: '13 5,11,17,23 * * *',
    cronJobName: 'signal-ingest-abnormal-returns'
  },
  {
    id: 'of-dollars-and-data',
    name: 'Of Dollars And Data',
    code: 'DD',
    shortName: 'Dollars&Data',
    description: 'Nick Maggiulli 数据驱动投资、收益与个人理财长文，英文全文',
    section: 'finance',
    itemLimit: 20,
    feedUrl: 'https://ofdollarsanddata.com/feed/',
    isArticle: true,
    cronSchedule: '14 5,11,17,23 * * *',
    cronJobName: 'signal-ingest-of-dollars-and-data'
  },
  {
    id: 'unchained',
    name: 'Unchained',
    code: 'UC',
    shortName: 'Unchained',
    description: 'Laura Shin 加密货币市场、行业公司与政策深度报道，英文全文',
    section: 'finance',
    itemLimit: 20,
    feedUrl: 'https://unchainedcrypto.com/feed/',
    isArticle: true,
    cronSchedule: '16 5,11,17,23 * * *',
    cronJobName: 'signal-ingest-unchained'
  },
  {
    id: 'sherwood',
    name: 'Sherwood News',
    code: 'SN',
    shortName: 'Sherwood',
    description: 'Robinhood 旗下全球金融市场资讯与 Sherwood Snacks 每日早报，英文全文',
    section: 'finance',
    itemLimit: 30,
    feeds: [{ rsshubPath: '/sherwood/news?limit=20' }, { rsshubPath: '/sherwood/snacks?limit=10' }],
    isArticle: true,
    cronSchedule: '23 5,11,17,23 * * *',
    cronJobName: 'signal-ingest-sherwood'
  }
] as const

// 游戏 Games (19)
export const gameSources = [
  {
    id: '3dmgame',
    name: '3DM 游戏网',
    code: '3D',
    shortName: '3DM',
    description: '游戏新闻与新品资讯',
    section: 'games',
    itemLimit: 30,
    rsshubPath: '/3dmgame/news/game',
    isArticle: true,
    cronSchedule: '0 3,9,15,21 * * *',
    cronJobName: 'signal-ingest-3dmgame'
  },
  {
    id: 'gcores',
    name: '机核',
    code: 'GC',
    shortName: '机核',
    description: '游戏文化与编辑文章',
    section: 'games',
    itemLimit: 30,
    rsshubPath: '/gcores/news?limit=20',
    isArticle: true,
    cronSchedule: '5 3,9,15,21 * * *',
    cronJobName: 'signal-ingest-gcores'
  },
  {
    id: 'gamersky',
    name: '游民星空',
    code: 'GS',
    shortName: '游民',
    description: '热门游戏新闻',
    section: 'games',
    itemLimit: 30,
    rsshubPath: '/gamersky/news',
    isArticle: true,
    cronSchedule: '10 3,9,15,21 * * *',
    cronJobName: 'signal-ingest-gamersky'
  },
  {
    id: 'ali213',
    name: '游侠网',
    code: 'A21',
    shortName: '游侠',
    description: '游戏资讯与行业动态',
    section: 'games',
    itemLimit: 30,
    rsshubPath: '/ali213/news/new',
    isArticle: true,
    cronSchedule: '15 3,9,15,21 * * *',
    cronJobName: 'signal-ingest-ali213'
  },
  {
    id: 'indienova',
    name: 'indienova',
    code: 'IN',
    shortName: 'indienova',
    description: '独立游戏与开发者文章',
    section: 'games',
    itemLimit: 30,
    rsshubPath: '/indienova/article',
    isArticle: true,
    cronSchedule: '20 3,9,15,21 * * *',
    cronJobName: 'signal-ingest-indienova'
  },
  {
    id: 'chuapp',
    name: '触乐网',
    code: 'CA',
    shortName: '触乐',
    description: '严肃游戏人文与产业深度特稿',
    section: 'games',
    itemLimit: 30,
    feedUrl: 'http://www.chuapp.com/feed',
    isArticle: true,
    cronSchedule: '25 3,9,15,21 * * *',
    cronJobName: 'signal-ingest-chuapp'
  },
  {
    id: '80lv',
    name: '80 Level',
    code: '80',
    shortName: '80lv',
    description: '海外游戏美术、VFX、图形技术与开发者专访全文',
    section: 'games',
    itemLimit: 30,
    rsshubPath: '/80lv/articles?limit=30',
    isArticle: true,
    cronSchedule: '35 5,11,17,23 * * *',
    cronJobName: 'signal-ingest-80lv'
  },
  {
    id: 'ign',
    name: 'IGN',
    code: 'IGN',
    shortName: 'IGN',
    description: 'IGN 游戏报道与评测',
    section: 'games',
    itemLimit: 20,
    feedUrl: 'https://ign.com/rss/articles/feed?tags=games',
    isArticle: true,
    cronSchedule: '28 2,8,14,20 * * *',
    cronJobName: 'signal-ingest-ign'
  },
  {
    id: 'pc-gamer',
    name: 'PC Gamer',
    code: 'PC',
    shortName: 'PC Gamer',
    description: 'PC 游戏新闻与评测',
    section: 'games',
    itemLimit: 20,
    feedUrl: 'https://www.pcgamer.com/rss/',
    isArticle: true,
    cronSchedule: '29 2,8,14,20 * * *',
    cronJobName: 'signal-ingest-pc-gamer'
  },
  {
    id: 'playstation-blog',
    name: 'PlayStation.Blog 繁體中文',
    code: 'PS',
    shortName: 'PlayStation',
    description: 'PlayStation 官方繁体中文游戏动态',
    section: 'games',
    itemLimit: 20,
    feedUrl: 'https://blog.zh-hant.playstation.com/feed/',
    isArticle: true,
    cronSchedule: '31 2,8,14,20 * * *',
    cronJobName: 'signal-ingest-playstation-blog'
  },
  {
    id: 'xbox-wire',
    name: 'Xbox Wire',
    code: 'XB',
    shortName: 'Xbox Wire',
    description: 'Xbox 官方游戏与平台动态',
    section: 'games',
    itemLimit: 20,
    feedUrl: 'https://news.xbox.com/en-us/feed/',
    isArticle: true,
    cronSchedule: '32 2,8,14,20 * * *',
    cronJobName: 'signal-ingest-xbox-wire'
  },
  {
    id: 'gamelook',
    name: 'GameLook',
    code: 'GK',
    shortName: 'GameLook',
    description: '游戏产业报道与市场分析',
    section: 'games',
    itemLimit: 20,
    feedUrl: 'http://www.gamelook.com.cn/feed/',
    isArticle: true,
    cronSchedule: '33 2,8,14,20 * * *',
    cronJobName: 'signal-ingest-gamelook'
  },
  {
    id: 'yystv',
    name: '游研社',
    code: 'YY',
    shortName: '游研社',
    description: '游戏新闻与文化特稿',
    section: 'games',
    itemLimit: 20,
    feedUrl: 'https://www.yystv.cn/rss/feed',
    isArticle: true,
    cronSchedule: '34 2,8,14,20 * * *',
    cronJobName: 'signal-ingest-yystv'
  },
  {
    id: 'aftermath',
    name: 'Aftermath',
    code: 'AM',
    shortName: 'Aftermath',
    description: '独立编辑运营的游戏行业深度报道与评论，英文全文',
    section: 'games',
    itemLimit: 20,
    feedUrl: 'https://aftermath.site/feed',
    isArticle: true,
    cronSchedule: '17 5,11,17,23 * * *',
    cronJobName: 'signal-ingest-aftermath'
  },
  {
    id: 'ars-gaming',
    name: 'Ars Technica Gaming',
    code: 'AG',
    shortName: 'Ars Gaming',
    description: 'Ars Technica 游戏主机、PC 硬件与游戏产业专题，英文全文',
    section: 'games',
    itemLimit: 20,
    feedUrl: 'https://arstechnica.com/gaming/feed/',
    isArticle: true,
    cronSchedule: '18 5,11,17,23 * * *',
    cronJobName: 'signal-ingest-ars-gaming'
  },
  {
    id: 'rpgfan',
    name: 'RPGFan',
    code: 'RF',
    shortName: 'RPGFan',
    description: '角色扮演游戏评测、新闻与专题专栏，英文全文',
    section: 'games',
    itemLimit: 20,
    feedUrl: 'https://www.rpgfan.com/feed/',
    isArticle: true,
    cronSchedule: '19 5,11,17,23 * * *',
    cronJobName: 'signal-ingest-rpgfan'
  },
  {
    id: 'playstation-lifestyle',
    name: 'PlayStation LifeStyle',
    code: 'PL',
    shortName: 'PS LifeStyle',
    description: 'PlayStation 生态游戏资讯、评测与新游动态，英文全文',
    section: 'games',
    itemLimit: 20,
    feedUrl: 'https://www.playstationlifestyle.net/feed/',
    isArticle: true,
    cronSchedule: '21 5,11,17,23 * * *',
    cronJobName: 'signal-ingest-playstation-lifestyle'
  },
  {
    id: 'overkill',
    name: 'OVERKILL',
    code: 'OK',
    shortName: 'OVERKILL',
    description: 'Steam Deck、掌机 PC 与独立游戏深度报道，英文全文',
    section: 'games',
    itemLimit: 20,
    feedUrl: 'https://overkill.wtf/rss/',
    isArticle: true,
    cronSchedule: '22 5,11,17,23 * * *',
    cronJobName: 'signal-ingest-overkill'
  },
  {
    id: 'vgc',
    name: 'Video Games Chronicle',
    code: 'VGC',
    shortName: 'VGC',
    description: '主机与 PC 游戏新闻、攻略、评测和专题，英文全文',
    section: 'games',
    itemLimit: 10,
    rsshubPath: '/videogameschronicle/latest',
    isArticle: true,
    cronSchedule: '27 5,11,17,23 * * *',
    cronJobName: 'signal-ingest-vgc'
  }
] as const

export const signalSources = [
  ...technologySources,
  ...skillSources,
  ...newsSources,
  ...aiSources,
  ...socialSources,
  ...financeSources,
  ...gameSources
] as const

export type TechnologySource = (typeof technologySources)[number]
export type TechnologySourceId = TechnologySource['id']
export type SkillSource = (typeof skillSources)[number]
export type SkillSourceId = SkillSource['id']
export type NewsSource = (typeof newsSources)[number]
export type NewsSourceId = NewsSource['id']
export type AiSource = (typeof aiSources)[number]
export type AiSourceId = AiSource['id']
export type SocialSource = (typeof socialSources)[number]
export type SocialSourceId = SocialSource['id']
export type FinanceSource = (typeof financeSources)[number]
export type FinanceSourceId = FinanceSource['id']
export type GameSource = (typeof gameSources)[number]
export type GameSourceId = GameSource['id']

export type SignalSource = (typeof signalSources)[number]
export type SignalSourceId = SignalSource['id']

export const technologyArticleSources = technologySources.filter((s) => s.isArticle)

// Maps for O(1) lookups
const sourcesById = new Map<string, SignalSource>(signalSources.map((s) => [s.id, s]))
const sectionsById = new Map<string, SignalSectionConfig>(signalSections.map((s) => [s.id, s]))

const cronSourceOrder: readonly SignalSourceId[] = [
  'openai',
  'anthropic',
  'deepseek',
  'glm',
  'google-ai',
  'qwen',
  'groq',
  'chatgpt',
  'github',
  'hacker-news',
  'juejin',
  'ithome',
  '36kr',
  'xinhua',
  'cctv',
  'chinanews',
  'thepaper',
  'jiemian',
  'baidu',
  'bilibili',
  'zhihu',
  'coolapk',
  'hupu',
  'sspai',
  'toutiao',
  'wallstreetcn',
  'cls',
  'jin10',
  'yicai',
  'stcn',
  '3dmgame',
  'gcores',
  'gamersky',
  'ali213',
  'indienova',
  'github-blog',
  'skills-all-time',
  'skills-trending',
  'geekpark',
  'chuapp',
  'lilian-weng',
  'simon-willison',
  'cloudflare-blog',
  'antigravity',
  'nvidia',
  'amd',
  'the-decoder',
  'arm',
  'cohere',
  'minimax',
  '80lv',
  'kimi',
  'vllm',
  'metr',
  'bair',
  'ahead-of-ai',
  'aws-ml',
  'redwood-research',
  'interconnects',
  'import-ai',
  'latent-space',
  'dwarkesh',
  'wheres-your-ed-at',
  'chinatalk',
  'trail-of-bits',
  'big-technology',
  'pragmatic-engineer',
  'newcomer',
  'vercel',
  'voidzero',
  'chips-and-cheese',
  'linear',
  'ars-technica',
  '404-media',
  'bun',
  'ign',
  'pc-gamer',
  'playstation-blog',
  'xbox-wire',
  'gamelook',
  'yystv',
  'modal',
  'elevenlabs',
  'sierra',
  'apple-ml',
  'together',
  'huggingface',
  'lmsys',
  'allenai',
  'hunyuan',
  'liquidai',
  'meta-ai',
  'rust-blog',
  'go-blog',
  'svelte-blog',
  'typescript-blog',
  'swift-blog',
  'kotlin-blog',
  'netflix-tech',
  'meta-engineering',
  'smashing-magazine',
  'js-weekly',
  'golang-weekly',
  'this-week-in-rust',
  'krebs-security',
  'mit-tech-review',
  'ruanyifeng',
  'chrome',
  'propublica',
  'grist',
  'ifanr',
  'appinn',
  'solidot',
  'lifehacker',
  'torrentfreak',
  'daring-fireball',
  'fortune',
  'dl-news',
  'marginal-revolution',
  'ritholtz',
  'abnormal-returns',
  'of-dollars-and-data',
  'unchained',
  'aftermath',
  'ars-gaming',
  'rpgfan',
  'playstation-lifestyle',
  'overkill',
  'vgc',
  'sherwood',
  'restofworld',
  'semafor',
  'supabase'
] as const

// Cron jobs
export const SIGNAL_CRON_JOBS = cronSourceOrder.map((id) => {
  const source = sourcesById.get(id)
  if (!source) throw new Error(`Missing cron source: ${id}`)
  return {
    source: source.id,
    name: source.cronJobName,
    schedule: source.cronSchedule
  }
})

// Query interfaces
export function isSignalSourceId(id: string): id is SignalSourceId {
  return sourcesById.has(id)
}

export function isSignalSectionId(id: string): id is SignalSectionId {
  return sectionsById.has(id)
}

export function isTechnologySourceId(id: string): id is TechnologySourceId {
  return sourcesById.get(id)?.section === 'technology'
}

export function isSkillSourceId(id: string): id is SkillSourceId {
  return sourcesById.get(id)?.section === 'skills'
}

export function isNewsSourceId(id: string): id is NewsSourceId {
  return sourcesById.get(id)?.section === 'news'
}

export function isAiSourceId(id: string): id is AiSourceId {
  return sourcesById.get(id)?.section === 'ai'
}

export function isSocialSourceId(id: string): id is SocialSourceId {
  return sourcesById.get(id)?.section === 'social'
}

export function isFinanceSourceId(id: string): id is FinanceSourceId {
  return sourcesById.get(id)?.section === 'finance'
}

export function isGameSourceId(id: string): id is GameSourceId {
  return sourcesById.get(id)?.section === 'games'
}

export function getTechnologySource(id: TechnologySourceId): TechnologySource {
  const source = sourcesById.get(id)
  if (source?.section !== 'technology') throw new Error(`Unknown technology source: ${id}`)
  return source as TechnologySource
}

export function getSkillSource(id: SkillSourceId): SkillSource {
  const source = sourcesById.get(id)
  if (source?.section !== 'skills') throw new Error(`Unknown skill source: ${id}`)
  return source as SkillSource
}

export function getNewsSource(id: NewsSourceId): NewsSource {
  const source = sourcesById.get(id)
  if (source?.section !== 'news') throw new Error(`Unknown news source: ${id}`)
  return source as NewsSource
}

export function getAiSource(id: AiSourceId): AiSource {
  const source = sourcesById.get(id)
  if (source?.section !== 'ai') throw new Error(`Unknown AI source: ${id}`)
  return source as AiSource
}

export function getSocialSource(id: SocialSourceId): SocialSource {
  const source = sourcesById.get(id)
  if (source?.section !== 'social') throw new Error(`Unknown social source: ${id}`)
  return source as SocialSource
}

export function getFinanceSource(id: FinanceSourceId): FinanceSource {
  const source = sourcesById.get(id)
  if (source?.section !== 'finance') throw new Error(`Unknown finance source: ${id}`)
  return source as FinanceSource
}

export function getGameSource(id: GameSourceId): GameSource {
  const source = sourcesById.get(id)
  if (source?.section !== 'games') throw new Error(`Unknown game source: ${id}`)
  return source as GameSource
}

export function getSignalSource(id: string): SignalSource {
  const source = sourcesById.get(id)
  if (!source) throw new Error(`Unknown signal source: ${id}`)
  return source
}

export function findSignalSource(id: string): SignalSource | undefined {
  return sourcesById.get(id)
}

export function getSignalSection(id: string): SignalSectionConfig {
  const section = sectionsById.get(id)
  if (!section) throw new Error(`Unknown signal section: ${id}`)
  return section
}

export function findSignalSection(id: string): SignalSectionConfig | undefined {
  return sectionsById.get(id)
}

export function listSignalSections(): readonly SignalSectionConfig[] {
  return signalSections
}

export function listSignalSources(filter?: {
  section?: SignalSectionId
  isArticle?: boolean
}): readonly SignalSource[] {
  if (!filter) return signalSources
  return signalSources.filter((s) => {
    if (filter.section && s.section !== filter.section) return false
    if (filter.isArticle !== undefined && s.isArticle !== filter.isArticle) return false
    return true
  })
}

export function listSignalCronJobs(): ReadonlyArray<{
  source: SignalSourceId
  name: string
  schedule: string
}> {
  return SIGNAL_CRON_JOBS
}

export function resolveSignalFeedUrl(source: SignalSource, rsshubBaseUrl: string): string {
  const feed = 'feeds' in source ? source.feeds[0] : source
  return 'feedUrl' in feed ? feed.feedUrl : `${rsshubBaseUrl}${feed.rsshubPath}`
}

export function resolveSignalFeedUrls(source: SignalSource, rsshubBaseUrl: string): string[] {
  return 'feeds' in source
    ? source.feeds.map((feed) =>
        'feedUrl' in feed ? feed.feedUrl : `${rsshubBaseUrl}${feed.rsshubPath}`
      )
    : [resolveSignalFeedUrl(source, rsshubBaseUrl)]
}
