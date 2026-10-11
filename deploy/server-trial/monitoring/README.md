# 服务器监控、邮件与每日备份

本目录使用 Python 标准库和 systemd，在既有 Ubuntu 主机采集运行状态。无需新增容器、业务账号或公网运维端口。正式配置为 `/opt/runshang-trial/monitoring/config.json`，权限 `600`、属主 `root`；示例 JSON 的字段含义由本文说明，不在 JSON 中插入注释或保存真实授权码。

当前试用环境采用手动备份：每日自动备份定时器已停用，电脑端十五分钟巡检及复制任务也已暂停。既有加密备份、独立恢复密钥和手动恢复核验能力保留，主机与应用监控继续运行。正式投入使用时再按下文启用每日备份。

## 检查与阈值

服务器每分钟检查，默认连续三次失败才通知；持续异常每六小时提醒一次。发送失败不确认已通知，后续检查继续尝试。恢复事件只在故障邮件确实被 SMTP 服务接受后发送一次。SMTP 接受不等同于接收邮箱已读，配置后还须确认测试邮件到达。

| 项目 | 检查规则 |
| --- | --- |
| 后端及基础服务 | 六个业务服务必须运行，有 Docker 健康检查的服务必须健康 |
| API 错误 | 最近五分钟至少五次 5xx，且错误比例达到 10%；用户输入导致的 4xx 不计入 |
| CPU | 持续五次达到 90%，98% 标为严重 |
| 内存、磁盘及 inode | 达到 85% 提醒，95% 标为严重；内存扣除可回收缓存 |
| 带宽 | 采集默认出口网卡收发速率；填写 `outbound_mbps` 后启用持续五次达到 85% 的出站占用提醒 |
| HTTPS | 真实校验证书链、主机名、登录页和无身份 CSRF 接口；短期证书剩余 36 小时提醒、12 小时严重 |
| 每日备份 | 启用时效检查后，距最近一次备份及恢复核验成功超过 30 小时提醒；手动或自动任务失败、运行超过 30 分钟均继续监测 |
| 异地副本 | 启用时效检查后，已回执副本的备份生成时间超过 36 小时提醒，复制旧文件不能伪造新恢复点 |
| 文件扫描 | 检查 ClamAV 健康、病毒库实际签名年龄不超过 72 小时、更新连续六小时失败 |
| 域名与服务器到期 | 30 天内提醒、7 天内严重；日期未知明确列为待补齐 |

注册局 RDAP 地址填入 `domain_rdap` 后每天自动更新主域名的到期日期；查询失败保留已知日期并每小时重试，连续七天无法刷新另行提醒。域名续费后可自动识别新日期，服务器续费日期仍由管理员填写 `server_expires`。公网带宽上限必须采用云控制台实际购买值，不能把网卡链路速率当成公网带宽。

安装时先将本目录放入 `/opt/runshang-trial/monitoring`，复制 `config.example.json` 为 `config.json` 并填写站点；目录权限为 `700`，配置、脚本及授权码文件为 `600`、属主为 `root`。同时应用本次 `backup.sh` 和 Caddy 日志配置，校验后重启网关。systemd 单元复制到 `/etc/systemd/system/` 后，执行 `sudo systemctl daemon-reload` 与 `sudo systemctl enable --now runshang-monitor.timer`。试用阶段默认只启用监控，每日备份须按下文单独开启。更新已有安装时保留真实配置、密码和运行状态，只替换已审查的脚本与单元文件。

`status.json` 仅含检查结果、指标和告警去重状态；不保存员工资料、业务正文、会话令牌或 SMTP 授权码。网关仅记录 API 状态统计，编码前删除完整请求和响应头，其他路径不写访问日志。Docker 原有日志大小限制保持生效。字段过滤依据 [Caddy 官方日志说明](https://caddyserver.com/docs/caddyfile/directives/log#filter)。

## 每日加密备份

`backup_freshness_enabled` 控制三十小时备份和三十六小时异地副本的时效检查，示例配置为 `false`；旧配置未包含该字段时保持原检查行为。此字段不控制定时器本身：停用每日备份时执行 `sudo systemctl disable --now runshang-backup.timer`，并将该字段设为 `false`。停止时效检查会移除相关旧告警，不把主动停用误报为故障恢复；手动备份失败或超时仍会被发现。

正式使用时将该字段设为 `true`，安排实际可持续运行的异地副本，再执行 `sudo systemctl enable --now runshang-backup.timer`。发版或数据库调整前，可按下方命令手动备份及核验。

`runshang-backup.timer` 每天北京时间凌晨 **03:00** 调用既有 `backup.sh backup-full`，完成后调用 `verify-full`，真实还原到隔离数据库并检查私有存储、配置及摘要。只有两步全部成功才推进 `lastSuccessAt`。失败保留此前成功的备份和记录。每次成功后清理超过十四天的匹配完整加密包及校验文件，密钥和无关文件不在清理范围。

全量备份会短暂暂停网关、后端和对象存储写入以取得一致恢复点，因此选择凌晨执行。备份维护期间暂停这三个服务的可用性告警，其他资源与扫描检查继续工作；超过三十分钟不再屏蔽。为避免白天启动服务器时突然停机，定时器不补跑错过的备份，漏跑由三十小时时效规则发现。

暂停前将原容器 ID 记入 root 私有状态文件；正常及失败退出都由既有脚本恢复原服务。systemd `ExecStopPost` 和下一次监控检查为强制终止或宿主重启补偿恢复。恢复动作先取得原备份锁，只允许本项目的 web、backend、storage 原容器；不启动迁移任务，也不覆盖业务卷。

加密完整包包含业务配置、存储与认证密钥以及可选 SMTP 授权码，因此必须当作敏感备份保管。`backup.key` 继续独立保存，禁止上传源码仓库或与加密包一起公开。监控配置及四个 systemd 单元随加密包保存，恢复后需管理员重新安装并核验定时任务。

```bash
# 查看下一次执行时间与最近任务；不展开含密码的 Compose 配置。
sudo systemctl list-timers runshang-monitor.timer runshang-backup.timer
sudo systemctl status runshang-monitor.service runshang-backup.service
sudo python3 /opt/runshang-trial/monitoring/monitor.py status

# 需要临时补做全量备份时，先确认可以短暂停止业务访问。
sudo systemctl start runshang-backup.service
```

## 接通服务器独立邮件

现有 Gmail 连接授权只供 Codex 工具使用，不会被提取或复制到服务器。服务器采用独立 SMTP 配置，收件邮箱可以继续使用 Gmail。填写专用应用密码或公司 SMTP 中继凭据，禁止使用个人邮箱登录密码。

1. 管理员编辑 `/opt/runshang-trial/monitoring/config.json` 的 `smtp`。填写 `host`、`port`、`tls`、`username`、`sender`、`recipient`；`tls` 只允许 `ssl` 或 `starttls`，禁止明文 SMTP。
2. 用 `sudoedit /opt/runshang-trial/monitoring/smtp.password` 把应用密码写入文件，不带显示用的分组空格；不要把密码写进 shell 参数、聊天、Git 或日志。文件权限必须为 `600`、属主为 `root`。
3. 将 `smtp.enabled` 设为 `true`，执行下面的测试。只有输出 `SENT` 且收件箱收到测试邮件，才将告警通道视为接通；`UNCONFIGURED`、`FAILED` 均不算通过。

```bash
# 密码文件由管理员通过编辑器填写；命令本身不含任何密码。
sudo chmod 600 /opt/runshang-trial/monitoring/config.json /opt/runshang-trial/monitoring/smtp.password
sudo chown root:root /opt/runshang-trial/monitoring/config.json /opt/runshang-trial/monitoring/smtp.password
sudo python3 /opt/runshang-trial/monitoring/monitor.py test-email
sudo systemctl start runshang-monitor.service
```

## 维护机公网检查与异地副本

`observer.py` 在这台维护电脑通过公网独立校验 HTTPS、登录页和后端无身份接口，再通过原 SSH 密钥读取服务器监控心跳及最近已核验的完整备份。下载只包含加密归档和摘要，完整 SHA-256 与文件大小一致后才向服务器回执成功。失败临时文件会删除，绝不把失败下载标为异地备份。电脑端同样保留十四天匹配加密包，不复制 `backup.key`。

本机配置由 `observer.config.example.json` 复制生成，真实路径只留在 Git 忽略的受限目录。现有 SSH 主机密钥校验保持开启。该脚本可由 Codex 心跳每十五分钟运行，当前电脑的心跳已暂停。启用后，故障和恢复摘要可通过用户明确授权的 Gmail 连接发送给本人，发送成功后按唯一通知 ID 确认，健康状态不发邮件。凌晨备份造成的已确认计划停机须在任务结束后复查，超过三十分钟仍按故障处理。

**维护电脑和 Codex 离线时，公网独立检查、Gmail 转发及电脑副本复制会暂停。服务器自身的监控、凌晨备份和已配置的独立 SMTP 不受影响。** 服务器整机断电或断网时，机内脚本无法自行通知；要全天覆盖这类故障及自动异地复制，后续须把 observer 部署到独立常在线主机并配置独立发信，或接入云端外部探测及异地对象存储。当前不能将电脑端方案记为全天独立外部监控。

## 验证

```bash
# 测试只使用隔离目录与模拟网络，不制造真实业务故障，也不发送真实邮件。
python3 -m unittest discover -s deploy/server-trial/monitoring -v
```

安装前运行上述回归、`bash -n backup.sh`、systemd 单元校验和网关配置校验。安装后验证真实备份与隔离恢复、公网 HTTPS、扫描服务、日志脱敏、异地副本摘要及定时器下一次触发时间。SMTP 凭据、未知服务器到期日期及未确认带宽单独列为未完成配置，禁止记为已验收。

2026-10-11 初次安装时已验证十五项 Linux 监控回归，以及网关、Shell 脚本和 systemd 单元校验；当时每日备份下一次为北京时间 2026-10-12 03:00。手动运行备份和隔离恢复均通过，服务自动恢复，约 2.8 MiB 的加密归档已复制到维护电脑并完成大小及 SHA-256 校验。公网登录、静态资源、未登录接口隔离和安全响应头检查通过，API 日志无完整请求及响应头。其后根据试用安排停用了每日定时器和电脑巡检，当前策略以本文开头为准。

注册局查询确认 `rsnet.vip` 到期日为 2027-03-22，已启用每天刷新。Gmail SMTP 的 SSL / STARTTLS 加密连接均可建立，但尚未填写应用密码，`smtp.enabled` 仍为 `false`，未进行真实 SMTP 发信验收。服务器续费日期、公网带宽购买上限、全天在线的外部探测主机仍待补齐；HTTP 入口的云平台备案拦截也仍存在，不能把 HTTPS 探测通过当作备案完成。
