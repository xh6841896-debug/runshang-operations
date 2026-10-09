<div align="center">

# Runshang Operations

**润商项目运营管理系统**

从项目立项、活动执行到材料归档的内部协作平台。

[![CI](https://github.com/xh6841896-debug/runshang-operations/actions/workflows/ci.yml/badge.svg)](https://github.com/xh6841896-debug/runshang-operations/actions/workflows/ci.yml)
![Java 21](https://img.shields.io/badge/Java-21-2563EB?style=flat-square)
![Spring Boot 3.5](https://img.shields.io/badge/Spring_Boot-3.5-6DB33F?style=flat-square)
![Vue 3](https://img.shields.io/badge/Vue-3-42B883?style=flat-square)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?style=flat-square)

[代码结构](#代码结构) · [本地开发](#本地开发) · [验证](#验证) · [部署](#部署)

</div>

## 系统能力

- **项目生命周期** — 按类型直接创建、立项确认、成员授权、任务、指标和风险；兼容历史模板项目。
- **活动执行** — 场次与讲师排期、名单核验、签到、线上参与记录及课程评价。
- **资源与材料** — 企业和讲师资源、文件版本、送审与定稿、结构化归档、Excel 导入导出及名单签到表直接归档。
- **身份与审计** — 内部员工账号、角色权限、项目范围校验、服务端会话及只追加审计。密码最低 8 个字符，强度仅在本机提示。
- **可选微信入口** — 报名、人员绑定与签到按配置启用，外部参与人不获得后台账号。

## 架构

```mermaid
flowchart LR
    Browser[Vue · TypeScript] --> Gateway[Caddy · HTTPS]
    Gateway --> API[Spring Boot · 模块化单体]
    API --> PostgreSQL[(PostgreSQL · 业务与审计)]
    API --> Redis[(Redis · 会话与限流)]
    API --> ClamAV[ClamAV · 文件检测]
    API --> Storage[私有 S3 兼容存储]
```

授权由服务端执行。数据库结构使用 Flyway 向前迁移；项目写入使用项目行锁与修订号控制。文件扫描和远程存储操作在事务外完成，发布引用或返回归档前再次校验权限。前端菜单显隐不替代服务端授权。

## 代码结构

```text
.
├── backend/          # Java 21、Spring Boot API、迁移与集成测试
├── frontend/         # Vue 3、TypeScript、组件及浏览器测试
├── deploy/           # Dockerfile、Compose、Caddy 与安全配置模板
├── scripts/          # 验证、发布构建及配置检查
└── .github/workflows # 前后端持续集成
```

本仓库仅维护运行源码、测试、配置和必要工程说明。需求材料、设计原型、测试截图、日志、业务数据及本地凭据不随源码发布。

## 本地开发

需要 JDK 21、Maven 3.9+、Node.js 24、pnpm 11.19.0 和可运行 Linux 容器的 Docker。依赖版本以 `pom.xml` 和 `pnpm-lock.yaml` 为准。

**1. 启动依赖服务**

```powershell
Copy-Item deploy/.env.example deploy/.env
# DHI 底座需要 Docker 账号认证，使用公开镜像只读令牌登录。
docker login dhi.io
# 修改 .env 中的开发占位密码后启动；不要提交真实配置。
docker compose --env-file deploy/.env -f deploy/compose.yml up -d postgres redis
```

**2. 启动 API**

配置以下环境变量；数据库及 Redis 密码须与 `deploy/.env` 一致。

| 变量 | 用途 |
| --- | --- |
| `SPRING_PROFILES_ACTIVE=local` | 本地 HTTP 开发配置 |
| `DB_USERNAME=runshang_app`、`DB_PASSWORD` | 最小权限业务账号 |
| `DB_MIGRATION_USERNAME=runshang_owner`、`DB_MIGRATION_PASSWORD` | 本地 Flyway 迁移账号 |
| `REDIS_PASSWORD` | 会话存储凭据 |
| `APP_BOOTSTRAP_ADMIN_USERNAME`、`APP_BOOTSTRAP_ADMIN_PASSWORD` | 首次本地启动的管理员账号 |

```powershell
Set-Location backend
mvn spring-boot:run
```

API 默认监听 `127.0.0.1:8080`。初始项目类型由管理员配置，保存后即可建项目，不预置客户业务数据。微信和文件服务须完成相应配置后启用。

**3. 启动前端**

```powershell
Set-Location frontend
pnpm install --frozen-lockfile
pnpm dev
```

前端默认监听 `http://127.0.0.1:5173`，开发代理转发 `/api` 到本地 API。

## 验证

```powershell
# 先安装前端依赖，再从仓库根目录执行完整工程验证。
./scripts/verify.ps1

# 验证脚本自身的失败退出行为。
./scripts/test-verify.ps1

# 在 frontend 目录运行桌面及移动端浏览器回归。
pnpm exec playwright install chromium
pnpm exec playwright test
```

后端集成测试使用 Testcontainers 启动 PostgreSQL、Redis 和 ClamAV；镜像下载需要网络访问。前端采用 Vitest 与 Playwright。CI 检查依赖锁定、类型、单元测试、生产构建、浏览器回归及前端依赖审计，并拒绝空测试或跳过的后端集成测试。

CI 镜像认证在仓库 **Settings → Secrets and variables → Actions** 配置 `DHI_USERNAME`（Docker ID）和 `DHI_TOKEN`（仅公开镜像读取权限的 Docker PAT）。凭据不写入源码；令牌更换后更新同名 Secret。DHI 登录要求见 [Docker 官方说明](https://docs.docker.com/dhi/how-to/use/)。

2026-10-08 源码本地验证：后端 156 项、前端单元 35 项、桌面及移动端浏览器回归 118 项通过，无失败或跳过。该结果不代替目标生产环境验收；本仓库 CI 状态以上方实时徽章为准。

## 部署

当前界面改版位于 `codex/ui-redesign-4916cb8` 分支，改动及本地验证记录见 [本地 UI 改版运行说明](docs/本地UI改版运行.md)。暂时没有域名、使用独立数据库的服务器试用部署见 [公网 IP 试用部署说明](deploy/server-trial/README.md)；服务及私有存储已部署，公网 HTTPS 直连和首次改密后的业务流程仍待验收。

正式配置模板位于 `deploy/production/.env.example`。使用独立运行与迁移身份，后端及数据服务不发布宿主机端口；HTTPS 入口由 Caddy 提供。

```powershell
# 在已完成测试镜像准备的环境生成发布产物。
./scripts/prepare-release.ps1
# 使用实际环境文件进行静态预检；脚本不输出凭据。
./scripts/check-production-config.ps1 -EnvFile /path/to/production.env
```

部署 Compose 位于 `deploy/production/compose.yml`。发布前必须核验实际域名、证书、私有桶策略、备份恢复和可选微信授权。`V24__agenda_cancellation.sql` 随当前源码一起迁移；不要修改已执行的历史迁移。

## 开发约定

保持 Vue + Spring Boot 模块化单体；按业务职责做小范围变更。新增业务同时维护服务端授权、审计和相关回归测试。复杂逻辑与安全边界使用有意义的中文注释，避免为单一用途引入额外抽象。

真实 `.env`、密钥、构建产物和数据库文件由忽略规则排除。此仓库为私有源码仓库。
