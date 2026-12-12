# 新闻站发布包流式解压

## Background

ECS 的 /tmp 是 842 MiB 的 tmpfs。部署时仅压缩包就占用约 317 MiB，解出的镜像约 319 MiB，两者同时存在时内存盘使用量约 636 MiB，Swap 采样值约 1.83 GiB。 同一台小内存 ECS 在发布时出现明显换页和 I/O 等待。

## Scope

沿用 SSH 标准输入、六文件发布包及验证后的部署流程。将临时目录移至 /opt/stacks/rss-site 所在磁盘，保留新旧暂存目录的 Nginx 同步。

## Out of scope

不修改镜像内容、业务逻辑、sudo 权限或运行内存上限。

## Acceptance criteria

正确的包只解压一次且不落压缩副本。多余、重复、缺少、链接、截断的输入都必须在 docker load 之前失败。

## Feasibility

已确认 ECS 有 Python 3.13 和 gzip。使用标准库，不安装运行时依赖。临时目录权限由 mktemp -d 限定。

## Implementation

gzip 从 SSH 读取，Python 以流式 tar 模式逐个核对普通文件名，校验后仅向新建的私有目录写入，按 64 KiB 分块复制。读完剩余填充并由 pipefail 传递 gzip 校验失败。保留原有回滚与临时目录清理。

## Verification

ShellCheck、本地 Bash 与 Python 测试通过，含成功解包、缺件、重复、额外路径、符号链接和截断。新旧暂存路径与手工同步的边界也有测试。

## Risks

第一轮仍由旧脚本接包，新脚本从下一轮接包起生效。主机需保留镜像大小对应的磁盘余量。见[验收清单](../roadmaps/stream-release-bundle.md)。
