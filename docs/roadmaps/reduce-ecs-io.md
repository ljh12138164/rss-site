# ECS 上线验收

依据[开发记录](../development/reduce-ecs-io.md)的生产采样和本地验证。

## Now
- 合并并低峰发布后，核对迁移 043、两项调度、容器健康及补全游标推进。对比 24 小时内待处理数量、向量 SQL 超时次数、换页速率和健康接口 P95。若积压持续增加，先恢复新闻任务每分钟运行，保留分页。
- Kuma 两个监控都请求同一内部接口。通过已登录的管理端将域名监控调整为 https://news.ljhboard.cn/，保留内部 /healthz，确认两种探测各自有成功心跳。不可直接改运行中 SQLite。

## Next
- 对比发布前后相同时间段的 sar -W、sar -u，核对连续 72 小时无资源超时。新闻域名的 CNAME 指向 cdn.ljhboard.cn，记录本身未启用代理。公网抽样首页、静态 JS 和 /api/img 返回 Cloudflare HIT，/healthz 返回 DYNAMIC 和 no-store。规则读取返回 403，保留当前访问路径。
