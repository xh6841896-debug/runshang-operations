# 场地GPU渲染试用部署

前端编辑、后端快照、Blender渲染均使用当前VenueDocument。`render/venue`不读取华庭厅库存几何、旧图片或远程素材；华庭厅只能作为标注清楚的管线样例。材料、灯光、桌布为方案设定，不代表识别出了建筑的实际装修。

## 容器

```powershell
# 构建上下文只含渲染源码，不把本机环境、密钥、图纸或业务图片打包。
docker build --platform linux/amd64 -t runshang/venue-render:trial render/venue
```

镜像使用Python 3.11与Blender官方bpy 4.4.0模块，运行Cycles；Windows本机4.4.3可使用同一渲染脚本验证。平台GPU驱动由FC注入，不复制本机驱动。CPU仅可显式用于本机诊断；默认`RENDER_REQUIRE_GPU=1`，未发现OptiX/CUDA时拒绝回退到付费CPU渲染。

- 启动命令：`python /app/server.py`，也可保留镜像默认CMD。
- 监听：`0.0.0.0:9000`。
- 健康检查：`GET /healthz`，仅返回UP，不创建Blender作业。
- 渲染：`POST /render`，`Content-Type: application/json`，应用令牌头为`X-Venue-Render-Token: <VENUE_RENDER_TOKEN>`。`Authorization`专供FC原生签名。
- 输入：`{document: VenueDocument, camera: null | {x,y,targetX,targetY,eyeHeight}}`，每场最多 600 件可渲染物品，应用端提交时排除个人桌签。屏幕可选字段 screenCurve 使用 -120 至 120 度，0 或省略表示直屏，宽度沿用两端的直线距离。渲染 HTTP 请求最多 8 MB，主视觉图片解码后合计最多 4 MB。尺寸须已校准且具有明确轮廓和墙段。自定义模型只接受有限数值三角网格，不加载材质文件或代码。
- 发布物品上限变更时先更新渲染函数，再更新应用，避免应用接受旧渲染函数无法处理的场景。
- 镜头为人眼视角；自动机位默认1.6米，也可指定1.2–2米的镜头高度和场地内目标位置。
- 默认输出 1920×1080、64 samples；单个Blender作业最长180秒，同一实例只处理一个作业，忙碌时409。函数外层超时建议300秒。
- 成功直接返回PNG，同时返回`X-Render-Scene-SHA256`、`X-Render-Device`、`X-Render-Seconds`。耗时不是CU。
- 容器返回PNG后即结束请求，不留后台GPU作业；临时文件随作业删除，不能作为图片持久化位置。

## 杭州首轮FC配置

使用ACR私有仓库，地域与FC同为华东1（杭州）。个人版仅用于本轮开发测试，生产托管方案另行确认。构建后以不可变版本标签推送，运行中的标签不覆盖。

| 配置 | 首轮值 |
| --- | --- |
| 实例类型 | 弹性实例 |
| GPU | 使用账号当前可选的单卡Ada规格；云端兼容性必须实测 |
| vCPU / 内存 | 4 vCPU / 16 GB；若控制台要求更高则以规格约束为准 |
| 最小实例数 | 0 |
| 单实例并发 | 1 |
| 弹性实例配额（最大实例数） | 1；在函数的弹性配置/函数配额中设置 |
| 启动命令 / 端口 | `python /app/server.py` / `9000` |
| 函数超时 | 300秒 |
| 实例预热 | 关闭 |
| 延迟释放 | 首轮不主动开启；若启用，其最短5分钟及浅休眠用量也应纳入核对 |

FC必须设置`VENUE_RENDER_TOKEN`为至少32字符的随机令牌，并保留`RENDER_REQUIRE_GPU=1`。令牌只在本机受限文件、FC配置和后端环境中传递，不放聊天、源码或日志。HTTP触发器保留签名认证：FC网关验证`Authorization`，容器另验`X-Venue-Render-Token`，两者不能互相替代。不得为接通调用而改成匿名入口。

官方入口：[创建GPU函数](https://help.aliyun.com/zh/functioncompute/creating-a-gpu-function/)、[镜像规范](https://help.aliyun.com/zh/functioncompute/image-usage-notes-1)、[设置函数配额](https://help.aliyun.com/zh/functioncompute/overview-of-configuring-the-maximum-number-of-on-demand-instances)、[延迟释放说明](https://help.aliyun.com/zh/functioncompute/configure-elastic-instance-delayed-release)、[Blender作为Python模块](https://docs.blender.org/api/main/info_advanced_blender_as_bpy.html)。

## 管理系统接入

1. 按原部署流程执行新增Flyway V55，再更新当前源码构建的前后端镜像。已有识图、布局和私有文件功能不变。
2. 后端设置`APP_VENUE_RENDER_ENDPOINT=https://<已配置的函数域名>/render`、`APP_VENUE_RENDER_TOKEN`和`APP_VENUE_RENDER_JOB_LIMIT=1`，并安全注入`ALIBABA_CLOUD_ACCESS_KEY_ID`、`ALIBABA_CLOUD_ACCESS_KEY_SECRET`；STS临时凭证还需`ALIBABA_CLOUD_SECURITY_TOKEN`。Compose已显式传入这些变量。凭证仅授予目标函数ARN的`fc:InvokeFunction`权限，不使用主账号密钥或函数管理全权限。后端通过阿里云官方签名SDK生成ACS3签名，包含实际JSON请求体的SHA256，不向浏览器公开任何调用密钥。
3. 当前方案须先应用并校准，进入“渲染”阶段，点击“提交云端渲染”。后台持久化几何快照后返回任务编号，独立单线程领取并调用FC，页面仅轮询状态。首次失败或网络结果不确定也占用试用次数，不自动重投。
4. 返回图片沿用ClamAV扫描、图片重编码、加密私有对象存储，再标记任务成功。查看图片时重新检查场地/项目访问权限，签发短时私有预览链接；刷新或重开页面仍可查历史任务。
5. 关闭用户电脑后仍可操作，要求管理系统后端、数据库和私有存储在线部署。`localhost`环境单独无法满足此要求；FC容器只负责计算。

接口统一前缀`/api/v1/venue-render`：GET `/available`（保留布尔兼容接口），GET `/status`（返回 `available` 和员工可读的 `message`，区分暂停、未配置、文件服务未就绪及额度用完），POST `/jobs`（含客户端UUID id、venueId、可选project/activity、document、camera），GET `/jobs?venueId=...`，GET `/jobs/{id}`，GET `/jobs/{id}/image`。POST继续使用员工会话和CSRF，服务器复核原场地编辑权限。重复的同编号同快照返回原任务，不能使用新编号绕过累计试用上限。

场地编辑器按“选场地 → 建模 → 摆放 → 渲染 → 检查导出”组织。桌面左侧二维与右侧三维同步显示；窄屏在同一位置切换视图。建模中导入图纸后，可主动选择 DeepSeek 识图，核对并应用草稿后再提交渲染。未配置或暂停时保留提交入口并显示原因，进入检查导出不要求先产生收费任务。

复杂图纸的推理和几何共用模型输出预算；识图请求使用有界的 24000 token 预算和 180 秒超时，不自动重投。若结果仍被截断，会明确提示裁剪场地区域，并保留当前方案。图纸轮廓、墙段、比例和权限校验照常执行，不把成功返回 JSON 视为实际建筑识别准确性的验收。

## 一张图与CU核对

先记录试用额度及当前用量，确保没有其他函数同时消耗同一额度。仅提交一张，记录任务UUID、开始结束时间、FC请求编号和设备。等待实例释放和阿里云用量明细更新，读取真实CU增量，区分活跃与浅休眠；此增量可能包含冷启动和保留时间，不能用本机秒数代替，也不能凭150000 CU预估固定张数。首轮实测前不提高`APP_VENUE_RENDER_JOB_LIMIT`。

## 定向检查

```powershell
# 渲染合同检查不需要GPU，拒绝估算比例、非法镜头和自交轮廓，并保护个人桌签。
python -m unittest discover -s render/venue -p 'test_*.py'
# 只验证新链路的后端白名单、真实数据库权限、幂等、额度和完成记录。
mvn -f backend/pom.xml '-Dtest=VenueRenderClientTest,ProjectExecutionIntegrationTest#venueRender*' test
# 组件只替代HTTP边界，未调用真实FC或消耗CU。
pnpm --dir frontend exec vitest run tests/VenueRenderPanel.spec.ts
```


### 2026-11-12 人工试用开放

经用户明确要求，正式环境与本机试用将应用任务上限从 0 调为 10；这不是阿里云 CU 余额，也不触发自动提交。渲染仍须校准并应用底图，由员工手动提交，失败和结果不确定的任务仍计入上限。本次仅核对配置、服务健康及文件服务就绪，未额外提交收费 GPU 任务。

DeepSeek 草稿新增固定柱并支持叠图校对、节点调整及逐处确认。实际复杂图纸实测仍有门洞遗漏、轮廓或尺寸端点偏差，不能把“比例已校准”视为模型已准确还原；需对照原图修改后再渲染。


### 本机渲染与阶段布局

本机也可提交到相同的云端渲染服务，任务与图片保存在本机的数据库和私有存储，与正式网站的记录分开。打开“渲染”阶段时重新读取服务状态，离开后停止浏览器轮询，服务端任务继续运行。提交条件仍包括编辑权限、已校准且已应用的底图和可用额度。

工作台按阶段布局：场地概况与大预览、左右建模校对、物品工具与二维主画布、渲染设置与效果预览、检查物料表与下载区。三维导出统一放到“检查导出”。失败记录区分云端、文件扫描和图片保存；云端已经返回图片时保留 FC 请求编号，不自动重投收费任务。


### 扫描失败保留已返回图片

本机通过私有运行配置的 `APP_VENUE_RENDER_PENDING_DIRECTORY` 指定专用暂存目录。必须在启动前建立，且只允许服务账号及系统管理员访问（Linux目录权限0700，Windows配置专用ACL）；不要放入源码、静态资源或下载目录。未配置时保留旧部署行为。本机已经启用此项。

云端返回后，原图和白名单FC元数据先暂存，仍须通过完整恶意内容扫描、图像清理和复扫才写入私有对象存储，成功后删除暂存。暂存文件没有下载入口。失败记录中的“重新扫描并保存”复用原任务，仅重做本机处理，不调用GPU、不增加渲染计数；失败不自动重试。任务读取接口的 `canResume` 仅表示有本机暂存，`POST /api/v1/venue-render/jobs/{id}/resume` 仍校验原场地/活动的编辑权限及CSRF。

此机制不能找回启用之前已经丢失的响应。管理员应在处理成功后清理暂存；取消任务时先核对任务UUID和FC记录，不删除其他任务图片。部署到其他服务器时需要单独配置该服务器的私有持久目录。
