# 公网 IP 试用部署

本目录用于 Ubuntu + Docker Compose 的独立服务器试用环境。正式配置启用私有文件存储、AES256 加密、版本控制、ClamAV 扫描和审计；应用与路径式 S3 共用一个公网 IP 的 HTTPS 443 入口。微信入口保持关闭，服务器数据库与本机数据库分别保存业务数据，不自动同步。

## 2026-11-12 场地工作流与图片保存

当前应用源码`a15e488ca8c8a733e64ea57c8b34b3810973b26a`已部署主站及H5，包含分步建模、自选机位、PNG保存及私有返回图恢复。现有渲染任务上限10保持，未新增收费验证调用；用户授权的“温德姆酒店”已另建共享底图。备份恢复、制品和验证边界见[发布记录](../../docs/发布记录-20261112-场地工作流与图片保存.md)。

## 2026-11-11 场地识图与GPU渲染（历史）

该轮业务源码`8f9715cc0dba4b0e422e6d215e04e9e4b59761e5`更新主站及H5，V55、严格TLS、制品摘要和新接口安全边界验证通过。首张真实FC样例成功，当时真实CU待核对，新增渲染任务上限暂设为0。备份、首次误报回退、最终验证及跨电脑开发见[该轮发布记录](../../docs/发布记录-20261111-场地识图与云渲染.md)。

## 2026-10-20 可视化配置、表格与赛事控制台发布

已发布应用源码 `cc9c4e1293cf07b309bf567e01d3ccc8f1c5f460`，包含企业报名页设计及版本发布、场地二维编辑与三维预览、表单清理、自定义表格模板、材料包排版、赛事控制台与独立双屏，以及原版完整登录 Logo。主站与 H5 静态包分别构建，公开报名地址继续使用 `https://h5.vdian.cc/hwpx/`；H5 网关补齐拼图绑定 Cookie 的认证子路径。

后端和网关镜像为 `runshang/backend:visual-20261020-cc9c4e1`、`runshang/web:visual-20261020-cc9c4e1`。存储和扫描器保留原引擎，分别用 `runshang/seaweedfs:4.48-curl-20261020`、`runshang/clamav:1.5.4-curl-20261020` 补齐 curl 安全修复；数据库和 Redis 镜像及容器保留。V36—V38 向前迁移完成，旧业务数据摘要一致，真实加密备份恢复核验及异机副本检查通过。六镜像无尚未处置的高危或严重告警；既有 libxml2 二进制回补判定及中低危原始记录保留，不能表述为全部零告警。

线上八组只读及隔离样本检查通过，主站和 H5 独立浏览器均确认新 Logo 与拼图 Cookie 路径。完整发布过程、索引方法、首次挂载顺序误判回退及边界见 [20261020 发布记录](../../docs/发布记录-20261020-可视化配置与赛事优化.md)。受限证据位于服务器 `deployments/visual-forms-races-20261020-cc9c4e1/`，不将业务备份、运行凭据或 Cookie 提交源码仓库。

## 2026-10-17 H5 报名签到入口修复

已发布 [H5 入口](https://h5.vdian.cc/hwpx/)，专用静态文件从自有 HTTPS 域名的 `/h5-assets/` 加载，业务 API、微信回调和会话保持在 H5 的 `/hwpx/` 下。后端及网关镜像分别为 `runshang/backend:h5-20261017-2`、`runshang/web:h5-20261017-2`；只替换原 JAR 中的 `PublicEntryLinks` 和 `ProductionConfiguration`，其余 JAR 条目、依赖、已发布迁移及原后台前端保持原内容，没有执行迁移或重建数据服务。运行 JAR SHA-256 为 `77d0e03ae32288d53ce08652d30a690a262b6cdfb16ffd3dc26d8baaa9a22859`。

真实线上报名、签到页面加载及刷新、静态模块跨域加载、CSRF 来源校验、授权跳转和 `/hwpx/` 下的 Secure/HttpOnly 会话已确认正常，授权回调地址为 `https://h5.vdian.cc/hwpx/api/v1/public/wechat/callback`。检查仅读取现有活动、发起授权跳转，没有模拟微信身份或写入报名签到记录；当时所有现有活动均已过报名截止与签到开放时段，真实手机微信授权及提交仍待本人实扫确认。加密备份及失败回退记录保存在服务器受限目录，最终交付记录为 `deployments/h5-20261017-3/`。部署方式见 [H5 子目录部署](../../docs/H5子目录部署.md)。

## 2026-10-17 源码整合（早于本次入口发布）

本机及完整项目仓库同步应用仓库 `codex/ui-h5-release-20261016` 的提交 `aff638be8449a9b603622da4f8bef3ca0ad1bf40`，包含新版工作区、活动中心、外观设置及 H5 固定子目录支持。原赛事查看授权、软删除与相关测试继续保留，已发布 V1—V35 迁移未改动，新版新增 V36 项目类型数据迁移；同时归档下面的独立 8080 网关配置。本次是源码同步及提交，不作为新应用已部署或真实微信授权已通过的依据。H5 配套发布步骤及 2026-10-16 的检查结果见 [H5 子目录部署](../../docs/H5子目录部署.md)。

整合后保留赛事导航第五项，并修复同一成绩版本下查看管理授权未刷新的问题。类型检查、根目录与 H5 生产构建通过；前端 141 项单元测试、后端公共链接/微信身份/赛事规则 27 项测试、桌面和手机赛事/外观 36 项浏览器测试及 H5 子目录 2 项测试全部通过。浏览器业务接口使用隔离夹具，覆盖动画直达与重播、双屏同步、权限变化、子目录刷新和报名入口路径，不能替代服务器真实微信授权联调。

## 2026-10-15 技术部域名回源入口

按用户明确要求新增独立 HTTP 8080 前端网关，供技术部将已有微信授权域名的 HTTPS 请求转发过来。配置为 [Caddyfile.wechat-proxy](Caddyfile.wechat-proxy) 和 [compose.wechat-proxy.yml](compose.wechat-proxy.yml)，只新增 `wechat-proxy` 服务，复用当前已验收的网关镜像，以严格校验证书的 HTTPS 连接转发至现有网关。前端页面、`/api`、私有文件、防嵌入及权限规则继续沿用现有入口。

2026-10-15 该服务已在服务器启动：8080 监听、首页与原 HTTPS 首页内容一致、匿名 API 拒绝、敏感路径拒绝、Secure Cookie 和原有六个容器及配置未变均已验证。当时外网直连 8080 超时，主机和 Docker 已允许该端口，抓包未发现外部探测请求抵达；该轮未标记公网接入完成。维护机证据位于 `.tools/wechat-proxy-20261015/`，服务器受限记录位于 `deployments/wechat-proxy-20261015/`。后续日期的公网与 H5 检查记录见上文链接，不能把不同时间的结果混为同一轮验收。

服务器目录下的独立启动命令如下；不得用此操作重建全部业务服务或发布后端内部端口：

```bash
docker compose --env-file .env -f compose.yml -f compose.wechat-proxy.yml -p runshang-server-trial up -d --no-deps --no-build --pull never wechat-proxy
```

取得技术部完整 HTTPS 入口及转发出口 IP 后，再配置报名公共地址、跨域白名单和必要的路径适配，按其出口 IP 收紧 8080 的云侧来源规则，并完成真实微信授权联调。当前不修改公众号配置、回调地址或会话安全策略；HTTP IP 入口用于回源接入测试，正式用户继续通过 HTTPS 访问。需要撤销新增入口时，只停止并移除 `wechat-proxy` 服务，保留原业务容器、卷和 HTTPS 入口。

## 2026-10-13 安全修复部署约定

本次发布保留赛事大屏功能，修复手机短屏导航，并升级到 Spring Boot 4.0.8、Framework 7.0.9。JSON 2 桥接保留既有日期与审计序列化约定；会话仍采用 `RUNSHANG_SESSION`、HttpOnly、Secure 和 SameSite=Lax。六个镜像标签以 [.env.example](.env.example) 为准，迁移服务与业务后端使用同一镜像。下方较早日期的版本与验收记录均为历史资料。

当前线上应用对应源码提交 `25bac60ffcb1717f8a0bced1224625e54b8d5eb4`，实际 JAR SHA-256 为 `f846684a516c235f95e00d6fd31d5454a476da8d97dd0f9861e03adcb0033a44`。服务器受限记录在 `deployments/five-gates-20261013-25bac60/`，包含原配置、发布前后完整加密备份、精确镜像导入核对、原始 SBOM/告警与线上只读验收；维护机另存完整备份及独立恢复密钥，不提交业务资料。

发布必须核对实际 JAR、实际镜像和真实文件流程。`scripts/audit-runtime-dependencies.py` 检查所有运行 JAR 及内嵌 Maven 坐标；镜像门禁导出精确镜像文件系统，按实体安装数据库补全 SPDX，并保留原始告警。任何查询失败、包库存不完整或尚未处置的高危告警均阻断。ClamAV 的 libxml2 同 ABI 回补须同时匹配源码补丁与实际库 SHA，不能修改 APK 版本消警。后续引擎更新须重新检查官方非 root 入口、病毒库更新、正常文件及病毒文件拒绝行为。

```powershell
# 清单只含 images 下 postgres/redis/storage/backend/web/clamav 六项的 tag、id，不包含运行凭据。
./scripts/check-release-images.ps1 -ImageManifest /secure/release-images.json -OutputDirectory /secure/new-image-scan
```

异机演练须使用完整加密备份、独立恢复密钥和通过可信通道核对的 SHA。提前离线导入备份配置引用的原镜像，并准备 Python 3.12+、cryptography、单独的病毒库源卷及 JDK 21；目标目录和项目名必须是新的。工具保留原数据库 ACL、还原私有文件卷及网关卷，逐个读取数据库引用对象并核对 SHA；会话失效，业务外发关闭，HTTPS 仅监听维护机回环地址。解密数据必须放在受限目录，演练完成后仅清理该项目拥有的容器与卷。

```bash
# 此命令仅用于隔离维护机；不得复用线上项目名、运行目录或业务卷。
python deploy/server-trial/restore-drill.py --backup /secure/full.tar.enc --key-file /secure/backup.key --sha256 TRUSTED_SHA256 --target /secure/new-restore --project runshang-restore-unique --definitions-volume verified_definitions --keytool /jdk21/bin/keytool
```

Ubuntu 安全更新配置见 [host-security.conf](host-security.conf)，安全源覆盖必须经实际 dry-run 核验；服务器重启后核对新内核、服务健康和 HTTPS。SSH 密钥认证加固及失联自动回退步骤见 [SSH-SECURITY.md](SSH-SECURITY.md)。应用更新前重新执行 `backup-full` 与 `verify-full`，保存旧配置和镜像；更新只替换批准的镜像键，禁止删除数据卷或逆向迁移。

## 2026-10-12 至 2026-10-13 赛事大屏发布

服务器入口为 [赛事大屏](https://hwpx.vdian.cc/races)。后台导航位于第五项；先创建比赛场次，再设置队伍，逐队点击加减分按钮。一个播放网页同时输出 1、3 号屏，左右主视觉独立上传，计分与环节同步。原版动效默认开启，详细现场操作及 LED 映射边界见 [赛事大屏说明](../../docs/赛事大屏.md)。权限更新会撤销旧会话，需要重新登录。

- 后端源码提交为 `0b0a24a9ea38cc11d9484b7ed7f94687d3733ea2`，镜像为 `runshang/backend:race-20261012-0b0a24a`。最终静态播放修复提交为 `71712178000d93d1a09d0f5ab9a7cab733b4cbb8`，网关镜像为 `runshang/web:race-web-20261013-7171217`。完整项目对应源码提交分别为 `9bff3396c83788c7ddbf8787eb400edeff704795`、`899a60bcbe58534976f830b049d2200913ccc257`。应用仓库主分支提交 `b20183cbfcaa1ce25ff9cea2b5498511669648b5` 的目录树与该修复提交一致。
- 独立迁移任务成功执行 V34，员工数量及项目、资源、文件记录的迁移前后摘要一致。后端运行 JAR 与交付包 SHA-256 均为 `a2d967fc8b9331d7cfc8c761e7ca3989a70e0ef582f425daccb765a8f1f4bace`。全部依赖内容与更新前的线上 JAR 一致，精确产物影响复核见 [SECURITY-ACCEPTANCE.md](SECURITY-ACCEPTANCE.md)。
- 更新前生成加密全量备份 `runshang_full_20261012T143032_fdfa2611.tar.enc`，真实隔离恢复通过；维护电脑副本的大小与 SHA-256 已核对，独立恢复密钥匹配。原镜像、配置和备份保留，不逆向迁移或清空数据卷。
- 公网严格 TLS、首页与静态资源哈希、原版脚本及影片 Range 206、仅动画入口同源嵌入、私有及运维路径拒绝、未登录赛事 API 拒绝、Secure Cookie 与 CSRF 检查通过。六个长期服务运行正常，数据服务没有对外发布端口；V34 的场次最小读写权限、指令与背景元数据只追加权限已验证。
- 使用独立赛事前缀探针验证私有桶、AES256、版本控制、60 秒 HTTPS 签名下载、匿名下载拒绝及应用删除权限拒绝，探针已清理。没有使用员工账号创建比赛或改写业务数据。

初轮公网浏览器检查为 7 项通过、7 项超时，保留原始证据。核查发现原版颁奖的 4.5 秒加载保护会在公网冷启动时退回静态海报，同页多个播放器也会重复下载影片；已在接入层等待影片准备，并让各播放器共享一次下载。原影片、样式和演出时间轴保持不变；两处播放器脚本仅修改影片地址入口。本地桌面/手机赛事回归 16 项通过，包括延迟六秒送达真实影片的用例。既有操作反馈改为全局浮层后的测试定位与同帧几何测量已修正，受影响模块的 72 项回归通过。公网接口仅使用隔离夹具，实际授权与文件边界使用上述真实服务器检查。

2026-10-13 最终公网顺序复验全部通过：影片直达、刷新、重播及延迟加载 6 项，其余计分同步、晋级飞入、权限撤销和布局流程 10 项，覆盖桌面和手机。部署代码对应的 [GitHub CI](https://github.com/xh6841896-debug/runshang-operations/actions/runs/38320912776) 通过：后端 206 项，无失败或跳过；前端单元测试 29 个文件、123 项；浏览器 255 项一次通过、1 项既有组织页过渡事件用例重试通过；类型检查、构建和前端依赖审计通过。

服务器受限发布记录位于 `deployments/race-20261012-0b0a24a/`、`deployments/race-web-20261012-08ab803/` 和 `deployments/race-web-20261013-7171217/`；维护机证据位于 `.tools/race-display/`。部署脚本、运行配置、备份及密钥留在受限目录，不进入源码仓库。现场 LED 像素尺寸与视频处理器映射仍需实际设备联调。

## 2026-10-11 更新

当前入口为 [润商项目管理系统](https://hwpx.vdian.cc/login)。公众号私有配置和可恢复回收站规则见 [微信与回收站说明](../../docs/wechat-and-recycle-bin.md)。

## 2026-10-11 发布记录（历史）

当时部署的应用源码为私有仓库 `codex/ui-redesign-4916cb8` 分支的 `42d05826775ac41d3f9878dcbd7782147eb72c77`；完整仓库的对应源码提交为 `23e0e60b5d9582cb9ff1913e4220b3569dbce81f`。

- 更新字段红框及就地提示、页底弹窗导航定位、预设角色权限编辑、成员维护共享资源、天气城市名、密码提示及大屏布局。
- 前后端镜像分别为 `runshang/backend:usability-20261011-42d0582`、`runshang/web:usability-20261011-42d0582`。保留线上已验收的运行底座；新旧 JAR 内依赖条目的名称、大小和 CRC 一致。既有安全告警的影响判定见 [SECURITY-ACCEPTANCE.md](SECURITY-ACCEPTANCE.md)。
- 独立迁移任务成功应用 V31；员工数量及项目、资源、文件记录的迁移前后摘要一致。权限迁移通过现有机制撤销旧会话，员工须重新登录。
- 更新前完成加密全量备份及隔离数据库恢复核验，维护机另存校验过的加密包并核对独立恢复密钥；旧镜像和原配置保留。
- 公网 HTTPS 严格证书校验、静态页面与构建产物匹配、私有路径拒绝、未登录业务 API 拒绝、CSRF 及安全 Cookie 检查通过。私有桶的 AES256、版本控制、60 秒签名下载及匿名下载拒绝检查通过，独立探针已清理；没有使用员工账号执行业务写入验收。
- 对实际部署的静态产物运行桌面及手机浏览器回归，224 项全部通过；接口隔离夹具验证页面行为，不能替代上述真实服务器访问检查。

GitHub 自动检查仍有仓库配置限制：后端任务缺少 `DHI_USERNAME`、`DHI_TOKEN` 仓库 Secret；依赖审查任务报告当前私有仓库未具备所需依赖图及 GitHub Advanced Security 支持。未降低发布检查或上传维护机凭据来绕过限制，不将本次部署表述为 GitHub 全流程检查通过。

运行 JAR 的 SHA-256 为 `e7d1a8856fc9173e61de3cd1c389871207c6e2ea7e3a151ae6582b1137df1501`。HTTPS 可直接访问；HTTP 80 当前仍跳转至腾讯云拦截页，未将 HTTP 入口记为通过。服务器维护证据保存在受限的 `deployments/20261011-42d0582/`，不将运行凭据、备份包或签名地址提交到 Git。

## 监控与自动备份（2026-10-11）

已安装每分钟的主机、服务、接口错误、证书、病毒库和域名检查，并保留加密全量备份与隔离恢复核验能力。已实际验证一次备份、恢复、服务重启和维护电脑的 SHA-256 副本回执。按当前试用阶段的选择，每日 03:00 自动备份、电脑端十五分钟巡检及复制均已停用，改为需要时手动备份，相应备份时效检查暂停；已有备份及恢复能力保留。Gmail SMTP 配置已预留但未填写应用密码，服务器邮件尚未接通；服务器续费日期和实际公网带宽上限待管理员确认。安装、阈值、发信配置和限制见 [监控维护说明](monitoring/README.md)。本次仅调整宿主维护策略，应用镜像与业务数据保持现有版本。

## 初次部署状态与来源（2026-10-09）

以下内容保留初次部署时的镜像、配置和验收过程；当前域名、应用版本与访问状态以上方更新记录为准。

2026-10-09 的目标服务器为 Linux amd64、4 核、8 GiB 内存、Ubuntu 26.04，已安装 Docker Compose 2.40.3。已完成配置检查、发布镜像扫描及 PostgreSQL/Redis/SeaweedFS 的 zlib 修复镜像复扫。六个长期服务均已运行，数据库、缓存、存储、扫描器和后端健康，迁移任务退出码为 0；网关已取得公网 IP 公信证书，服务器本机、网关及后端网络命名空间均通过严格 TLS 校验。完整备份及 V28 隔离数据库恢复核验已通过。**公网 443 直连仍超时，需管理员核查云安全组及实例防火墙；已通过的远程存储及首次登录验收走 SSH 隧道，不能表述为外网 HTTPS 直连通过。用户尚未更换临时密码，也未操作改密后的业务流程，部署整体仍有待验收事项。**

本轮存储验收通过私有桶、AES256、版本控制、应用最小权限、60 秒签名下载及匿名下载拒绝检查，探针已清理。首次登录只读验收通过真实滑块、`server-admin` 的 `SYSTEM_ADMIN` 角色、Secure/HttpOnly Cookie、强制改密、八位密码门槛、四项业务 API 拒绝及三条前端路由重定向；桌面/手机共四个页面布局无横向溢出，未修改临时密码或业务数据。维护工作区证据为 `.tools/server-deploy/106.55.4.200/storage-acceptance.json`（`throughSshTunnel=true`）和 `first-login-result.json`（`transport=ssh-socks`），并附不含密码的页面截图。

同一维护目录的 `gateway-result.json` 保留 13 项服务器回环验收：严格 TLS 与安全响应头、HTTP 跳转、私有/运维路径 404、未登录 API 401 且不回退 SPA、伪造代理头不能降低 Cookie 安全性，以及运行 JAR 哈希匹配。该记录的传输方式为 `SERVER_PUBLIC_IP_LOOPBACK`，不能代替公网直连检查；2026-10-09 22:35 的维护机直连 443 仍超时，数据库、缓存、后端和扫描等数据端口亦未对外开放。

本轮应用源码基于私有仓库 `codex/ui-redesign-4916cb8` 分支的 `1f5147d59089c9ab9a2f12c22b410d4cfc96198c`，本目录维护对应的服务器部署配置与安全修复。下载源码后，应核对所处分支、部署提交及发布清单；应用镜像与配置可以分别更新，Git 提交不能代替服务器运行版本和验收记录。

```bash
git clone --branch codex/ui-redesign-4916cb8 https://github.com/xh6841896-debug/runshang-operations.git
cd runshang-operations
```

仓库访问使用自己的 GitHub 授权，不在命令或 URL 中填写令牌。运行密码、初始管理员密码、存储密钥、私钥、数据库及备份不进入源码仓库。

## 发布制品与资源

应用在维护机完成发布检查与构建，服务器仅离线导入验收过的 Linux amd64 镜像，不执行本目录旧 Dockerfile 草案的整套构建。旧 `postgres.Dockerfile` 补丁上下文不匹配的构建失败，已由复用已验证底座、追加本轮 zlib 修复镜像的方案绕开，不能将那个失败产物当作发布镜像。

本轮最终运行的六个镜像如下；迁移任务复用同一个后端镜像。

| 配置 | 本轮镜像 |
| --- | --- |
| `POSTGRES_IMAGE` | `runshang/postgres:17.11-hardened-20261009` |
| `REDIS_IMAGE` | `runshang/redis:8.10.2-hardened-20261009` |
| `BACKEND_IMAGE` | `runshang/backend:staging-20261009-redesign-1942` |
| `WEB_IMAGE` | `runshang/web:staging-20261009-redesign-1942` |
| `CLAMAV_IMAGE` | `dhi.io/clamav:1.5-debian13`，以发布清单中的镜像层摘要核对 |
| `STORAGE_IMAGE` | `runshang/seaweedfs:4.48-hardened-20261009` |

发布 JAR 的 SHA-256 为 `a384c45af21e0f47d7a3934faab1684a8e5e52e229020608c02c58e5bcf260e3`。两份离线包分别包含基础镜像及本轮修复镜像；导入后必须选择上表修复标签，而不是基础包中的旧 PostgreSQL、Redis、SeaweedFS 标签。离线导入可能不保留原仓库摘要；不同 Docker 镜像存储后端显示的镜像 ID 也可能分别指向清单或配置对象。因此应按交付清单核对归档 SHA-256、`RootFS.Layers`、运行配置、架构及 JAR 哈希，不能因摘要引用不可用而自动换成外网镜像。本轮服务器已经按这些内容核验。

ClamAV 预留 4 GiB，业务后端 1536 MiB，数据库及对象存储各 1 GiB，另有缓存、网关和系统开销。容器限制不是内存预留之和，仍须观察同时运行和病毒库更新的峰值；完整栈不适合 2 GiB 主机。8 GiB 仅是本轮低负载试用的配置，不能代替并发与容量验证。

## 首次部署顺序

以下操作仅用于独立新环境。已有数据库或业务卷时先备份，禁止清空卷、重复初始化管理员或执行 `docker compose down -v`。

1. 在 `/opt/runshang-trial` 放置本轮 `compose.yml`、`Caddyfile`、`backup.sh`、`postgres-init/`、`.env.example`、`runshang-public-ip-loopback.service`，并把 `deploy/clamav/clamd.conf` 复制为运行目录的 `clamd.conf`。运行目录权限设为 `700`。使用维护机交付的镜像包与清单核对 SHA-256 后导入：

```bash
# 先按交付清单核对这两份镜像包，再导入；Compose 配置禁止自动拉取其他镜像。
docker load -i /path/to/validated-images-20261009.tar.gz
docker load -i /path/to/security-patches-20261009.tar.gz
```

2. 将示例复制为 `.env`，填写上表六个镜像标签及独立随机数据库/缓存密码。`APP_MFA_ENCRYPTION_KEY` 使用随机 32 字节的 Base64 值；SeaweedFS 的 `STORAGE_KEK` 使用随机 32 字节的十六进制值，即 64 个十六进制字符，不能混用 Base64 格式。本轮 `APP_HOST=106.55.4.200`、`APP_FILES_ENDPOINT=https://106.55.4.200`、`APP_FILES_BUCKET=runshang-server-private`。按应用的 `materials/`、`resources/` 前缀为 S3 应用身份仅授予读写权限；另设只用于初始化和维护的存储管理员身份，保存在 `s3.json`。`.env`、`s3.json` 均须权限 `600`；`s3.json` 的属主设为 `1000:1000`，与存储容器的运行身份一致。私有桶核验前保持 `APP_FILES_STORAGE_APPROVED=false`，不把凭据写进命令参数或日志。

存储容器显式使用 `1000:1000`，以匹配已验证镜像内 `/data` 的归属。其 `cap_drop: [ALL]` 保持不变；遇到配置读取或数据卷写入权限错误时，应核对上述属主与运行身份，不能通过放宽文件读取权限或增加绕过文件权限的能力修复。

3. 默认云安全组及宿主防火墙允许 TCP 80、443；SSH 仅按运维来源开放。不要发布后端内部 8080、5432、6379、3310 或 SeaweedFS 管理/S3 内部端口。上文可选的主机 8080 是独立前端回源网关，按用户授权启用并在取得技术部出口 IP 后限制来源。Caddy 为 IP 显式使用 Let’s Encrypt `shortlived` 证书，保留 `caddy_data` 卷，并持续允许证书验证和续期。HTTPS 与私有存储路由见 [Caddyfile](Caddyfile)。

4. 腾讯云的公网 IP 经 NAT 映射，本轮服务器自身无法通过公网回环访问 EIP。已安装的 `runshang-public-ip-loopback.service` 只把本实例 `106.55.4.200/32` 绑定到 `lo`，供容器沿用同一 TLS 主机名访问 HTTPS 存储，不修改物理网卡、默认路由、sysctl 或云安全组。新服务器或 EIP 变更时必须先核对本实例地址并调整该文件，不能照搬绑定别人的 IP。安装命令为：

```bash
sudo install -m 644 runshang-public-ip-loopback.service /etc/systemd/system/runshang-public-ip-loopback.service
sudo systemctl daemon-reload
sudo systemctl enable --now runshang-public-ip-loopback.service
```

5. 静态检查后先启动数据库、缓存、存储和扫描器；网关在后端启动前单独启动以申请证书。下列命令均在运行目录执行，配置检查不输出含密码的展开内容：

```bash
cd /opt/runshang-trial
docker compose --env-file .env -f compose.yml config --quiet
docker compose --env-file .env -f compose.yml up -d --no-build postgres redis storage clamav
docker compose --env-file .env -f compose.yml up -d --no-deps --no-build web
docker compose --env-file .env -f compose.yml run --rm migrate
```

6. 使用受限维护凭据与 S3 管理工具，在 HTTPS 根地址创建 `runshang-server-private` 私有桶，启用默认 AES256 加密和版本控制。应用必须显式采用路径式访问；Caddy 仅将该桶的路径原样转发到 `storage:8333`，保留 Host 与查询参数。验证匿名下载被拒绝、应用不能列桶/删除/越过业务前缀/修改 ACL、真实加密版本可读，以及 60 秒签名下载有效。验证探针只创建并清理自己的独立对象。服务器与后端网络均须严格验证公信 TLS，不能改用 HTTP 或跳过证书校验。通过后才能设置 `APP_FILES_STORAGE_APPROVED=true`。

7. 首个管理员由离线命令创建。使用权限 `600` 的临时文件保存临时密码，以标准输入传入；已有员工时初始化会拒绝执行，不能借此重置账号。完成后移走临时文件，不将其放入源码或镜像。

```bash
# 首次登录必须自行更换临时密码；命令及日志不包含密码内容。
docker compose --env-file .env -f compose.yml run --rm -T \
  --entrypoint java migrate \
  -Dloader.main=com.runshang.ops.deployment.ProductionInitialAdmin \
  -cp /app/app.jar org.springframework.boot.loader.launch.PropertiesLauncher \
  server-admin < init-admin-password
docker compose --env-file .env -f compose.yml up -d --no-build --wait --wait-timeout 300
docker compose --env-file .env -f compose.yml ps --all
```

8. 从外网访问 `https://106.55.4.200/login`，验证公信证书、真实滑块登录、Secure/HttpOnly Cookie、管理员角色、首次强制改密，以及未改密时直接调用业务 API 仍返回 `PASSWORD_CHANGE_REQUIRED`。先做只读验收并保留临时密码状态，再由账号持有人修改密码、配置部门员工及项目类型。检查未知 API/私有路径拒绝响应、扫描失败关闭文件入口、上传下载和审计；不要用公网 HTTP 登录绕过入口检查。经 SSH 隧道通过的检查必须标明传输方式，不能冒充外网直连通过。

## 完整备份与恢复核验

在运行目录独立生成 `backup.key`，权限 `600`，另行离线保管。完整包包含数据库、私有存储、网关证书卷、运行配置和解密密钥及本轮回环 systemd 配置；备份密钥不能与备份包一起公开或仅存放同一服务器。

```bash
cd /opt/runshang-trial
sudo bash backup.sh backup-full
sudo bash backup.sh verify-full /opt/runshang-trial/backups/实际生成的runshang_full_时间_随机值.tar.enc
```

`backup-full` 在暂停网关、业务后端和存储写入后导出数据库及冷存储/网关卷，恢复原本运行的容器，再加密发布带 SHA-256 清单的完整包。`verify-full` 校验外层及包内清单、安全展开配置和卷、核对存储凭据，并把数据库真实还原到独立随机测试库核验迁移与核心表，随后删除测试库；不会覆盖业务数据库或业务卷。

本轮已实际执行 `backup-full` 和 `verify-full`：加密包为 `runshang_full_20261009T143333_67be3528.tar.enc`，522272 字节，SHA-256 为 `b47a6572582a8e34474690547015dfde6c79c7d1836032c98aacd14956fa4132`。真实隔离库恢复后通过 V28 迁移及核心表核验并清理；三份卷归档、密钥配置及回环 systemd 文件的包内清单核验通过，没有覆盖业务卷。备份结束后六个长期服务恢复，五个有健康检查的服务健康；迁移容器 ID 与完成时间未变化，没有被意外再次启动。证据为维护工作区的 `backup-result.json`，加密包已另存维护机的 `backups/`，`backup.key` 单独保存在受限运行目录。

该核验不等同于完整异机恢复、恢复后的 HTTPS/S3 实际运行或持续可用性测试。回环 systemd 文件已经归档，但核验脚本不会自动安装它或改变异机 IP；重建服务器时须核对实例地址、导入发布镜像、按正确归属恢复卷与配置，再自行安装必要的宿主配置，逐项做 HTTPS/扫描/文件下载验收。`backup`/`verify` 只涉及数据库，不能作为已启用私有文件系统的完整备份。

## 后续更新与证据

更新前先取得并核验完整备份，导入新镜像并核对清单，只修改本次批准的镜像标签，然后独立执行迁移、启动和验收。保留旧镜像、发布配置及备份；数据库迁移只向前执行，禁止修改历史迁移文件或删卷回退。后续部署配置与安全修复应提交至该分支并核验远端提交；推送源码不会自动更新正在运行的服务器。

应用 Spring MVC 两项告警的精确产物影响判定见 [SECURITY-ACCEPTANCE.md](SECURITY-ACCEPTANCE.md)。本轮扫描保留原始告警：三份修复镜像中的 zlib HIGH 已消除，后端及 ClamAV 其余高危告警分别依据精确调用路径、组件清单和供应商签名证据限定影响，不能概括为“全部库已修复”或“扫描零告警”。原始报告、镜像清单、调用路径检查及备份验收记录在本轮受限维护工作区归档。
