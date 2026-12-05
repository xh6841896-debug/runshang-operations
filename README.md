<p align="center">
  <img src="docs/assets/repository-cover.svg" alt="Runshang Operations · 润商项目运营管理系统 · 立项、执行、归档" width="100%">
</p>

# 润商项目运营管理系统

本机完整源码已于 2026-11-11 整合至 `codex/integrate-latest-20261111`，来源和适用范围见[源码整合说明](docs/源码整合说明-20261111.md)。

本轮场地识图、三维预览和签名GPU渲染已更新线上，验证与限制见[发布记录](docs/发布记录-20261111-场地识图与云渲染.md)。另一台电脑继续开发请按[分支与环境说明](docs/跨电脑继续开发-20261111.md)拉取，真实运行凭据不在Git中。

我做这套系统，是为了把项目执行中的人员分工、活动进度、企业与讲师资料，以及最后要交付的材料放在一起。项目负责人可以跟进每个环节，管理人员可以追溯变更，归档时能找到对应的文件版本。

后端采用 Java 21 与 Spring Boot，前端采用 Vue 3 与 TypeScript。业务数据写入 PostgreSQL，会话放在 Redis，文件通过扫描后进入私有对象存储。

[![CI · main](https://github.com/xh6841896-debug/runshang-operations/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/xh6841896-debug/runshang-operations/actions/workflows/ci.yml?query=branch%3Amain)

[文档索引](docs/README.md) · [本地运行](docs/development.md) · [架构与取舍](docs/architecture.md) · [测试与发布](docs/verification.md) · [部署维护](deploy/server-trial/README.md)

新增[赛事大屏](docs/赛事大屏.md)独立入口，可直接创建比赛场次，为 1、3 号屏分别设置主视觉，并在另一台电脑统一计分。关联项目选填，中间屏仍使用现场独立竞赛系统。

## 从立项到归档

```mermaid
flowchart LR
    A[选择项目类型] --> B[立项与确认]
    B --> C[成员分工与活动执行]
    C --> D[材料上传与送审]
    D --> E[定稿与归档]
    R[企业 · 讲师 · 共享资源] --> C
    C --> L[名单 · 签到 · 评价]
    L --> D
```

| 工作环节 | 系统里能做什么 |
| --- | --- |
| 项目管理 | 配置项目类型与模块，创建项目、确认立项、分配成员，跟进任务、指标和风险。 |
| 活动执行 | 维护场次、议程和讲师，核验报名名单，记录签到、线上参与和课程评价。 |
| 资源协作 | 管理企业、讲师和附件，关联项目使用记录，导入导出 Excel。 |
| 材料交付 | 维护清单与文件版本，记录送审反馈，确定最终版本，把名单和签到表直接归档。 |
| 账号管理 | 维护员工、部门、角色和项目范围，撤销会话，查询业务与登录审计。 |

微信报名、绑定和签到按部署配置启用。外部参与人使用专门的入口，后台员工账号单独管理。

## 设计取舍

**两个人同时改一条记录，旧表单不能把新数据盖掉。** 项目写入先取得行锁，再检查客户端提交的 `revision`。修订号过期时返回 `409 REVISION_CONFLICT`，由使用者刷新核对。共享资源也有修订校验，相关实现见 [ProjectService](backend/src/main/java/com/runshang/ops/project/ProjectService.java) 和 [ResourceService](backend/src/main/java/com/runshang/ops/project/ResourceService.java)。

**权限变化要作用到已经登录的人。** 每次已登录请求都会复核账号状态和 `securityVersion`；项目接口还要校验具体项目的访问范围。文件扫描和上传可能耗时，提交文件引用时会再次检查权限。入口在 [SessionSecurityFilter](backend/src/main/java/com/runshang/ops/identity/security/SessionSecurityFilter.java) 与 [MaterialFileService](backend/src/main/java/com/runshang/ops/project/MaterialFileService.java)。

**项目的历史配置要留得住。** 创建项目时保存类型或模板快照；后续调整类型，不会把已有项目的规则一起改掉。资源在项目中的使用也保留快照。项目业务写入与对应审计在同一事务中提交，审计保存操作者、请求编号和脱敏后的变更信息。

**文件可用性由服务端确认。** 扩展名、文件头、容量和容器结构都有检查；ClamAV 不可用时拒绝接收。图片重新编码后复扫，下载前再次鉴权，再签发默认 60 秒有效的地址。[文件处理代码](backend/src/main/java/com/runshang/ops/project/files)集中维护这些边界。

这些约束放在一个 Spring Boot 应用里。现阶段使用模块化单体，便于让项目、材料和审计共用清晰的事务边界。部署拓扑和具体数据流见[架构说明](docs/architecture.md)。

## 从哪里读代码

```text
backend/src/main/java/com/runshang/ops/
├── identity/     员工、角色、认证、会话与授权
├── project/      项目、活动、资源、材料与项目审计
├── race/         独立比赛场次、同步计分与两侧主视觉
├── audit/        登录日志与通用业务审计
├── common/       统一响应、异常、请求编号与代理地址处理
└── deployment/   部署配置检查

backend/src/main/resources/db/migration/   Flyway 向前迁移
frontend/src/                             Vue 页面、组件、API 与状态
frontend/tests/                           Vitest 与 Playwright 用例
deploy/                                   开发、预发布、正式部署配置
scripts/                                  验证、构建、配置预检与环境管理
.github/workflows/                        持续集成
```

第一次读后端，可以从 [ProjectService](backend/src/main/java/com/runshang/ops/project/ProjectService.java) 看项目创建和写入边界，再看 [ProjectAudit](backend/src/main/java/com/runshang/ops/project/ProjectAudit.java) 如何记录变更。前端从 [路由](frontend/src/router/index.ts) 和 [ProjectDetailView](frontend/src/views/ProjectDetailView.vue) 进入。

## 在本地运行

准备 JDK 21、Maven 3.9+、Node.js 24、pnpm 11.19.0，以及可以运行 Linux 容器的 Docker。精确依赖以 [pom.xml](backend/pom.xml) 和 [pnpm-lock.yaml](frontend/pnpm-lock.yaml) 为准。

各终端先进入本仓库的 `app/` 目录。启动开发依赖：

```powershell
# 复制后先填写自己的开发密码；已有配置直接沿用。
Copy-Item deploy/.env.example deploy/.env
# PostgreSQL 与 Redis 底座来自 DHI，需要先完成镜像仓库认证。
docker login dhi.io
docker compose --env-file deploy/.env -f deploy/compose.yml up -d postgres redis
```

按[本地开发说明](docs/development.md#启动后端)设置数据库、Redis 和初始管理员环境变量，然后分别在两个终端启动：

```powershell
# 终端一：Spring Boot API。
Set-Location backend
mvn spring-boot:run
```

```powershell
# 终端二：Vue 开发服务。
Set-Location frontend
pnpm install --frozen-lockfile
pnpm dev
```

打开 `http://127.0.0.1:5173`。首次登录后修改临时密码，再配置项目类型。基础开发模式默认关闭文件和微信服务；需要检查 HTTPS、扫描与私有文件时，使用[本机预发布环境](deploy/local-staging/README.md)。

## 怎么验证

```powershell
# 安装前端依赖后，从应用目录检查类型、单元测试、构建和后端集成测试。
./scripts/verify.ps1
```

这个脚本需要 Docker，也需要镜像下载权限。浏览器回归另行执行；CI 会对前端生产构建运行桌面和手机尺寸的 Playwright 用例，并检查前端依赖审计。后端用 Testcontainers 启动 PostgreSQL、Redis 与 ClamAV，CI 拒绝空测试和跳过的测试。

浏览器用例使用接口夹具，覆盖页面行为。真实部署的证书、私有桶、微信授权与备份恢复，需要在对应环境单独验收。各类检查的命令、覆盖范围与证据要求见[测试与发布说明](docs/verification.md)。

## 分支与部署

| 入口 | 用途 |
| --- | --- |
| [`main`](https://github.com/xh6841896-debug/runshang-operations/tree/main) | 默认阅读入口，提交与合并请求触发 CI；上方徽章显示此分支状态。 |
| [`codex/ui-redesign-4916cb8`](https://github.com/xh6841896-debug/runshang-operations/tree/codex/ui-redesign-4916cb8) | 业务开发分支。部署时固定具体提交，并核对相应的验证记录。 |
| [本机预发布](deploy/local-staging/README.md) | 只监听本机，检查 HTTPS、数据库权限、扫描和私有文件流程。 |
| [服务器部署](deploy/server-trial/README.md) | Ubuntu、Compose、Caddy、私有存储及既有部署记录。 |
| [监控维护](deploy/server-trial/monitoring/README.md) | 服务检查、手动加密备份与恢复核验。 |

正式配置模板在 [deploy/production](deploy/production)。发布前运行配置预检，核对应用提交、镜像和迁移版本，再验证目标环境。部署文档中的带日期记录只代表当次验收。

## 修改代码之前

按业务职责做小范围修改。涉及业务写入时，同时检查授权、并发修订和审计；数据库结构只通过新增 Flyway 迁移演进。复杂逻辑与安全边界写清中文注释，回归测试覆盖实际行为。

本仓库为私有项目源码。真实环境文件、密钥、业务数据、备份和运行日志保存在受限运行目录中；提交前检查暂存区内容。
