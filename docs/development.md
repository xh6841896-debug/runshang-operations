# 本地开发

[返回项目首页](../README.md)

以下命令使用 PowerShell。本仓库的应用目录为 `app/`，独立源码检出的应用目录为其根目录。前后端分别使用一个终端。只启动 PostgreSQL 和 Redis 就能开发基础业务；HTTPS 与文件流程使用[本机预发布配置](../deploy/local-staging/README.md)。

## 工具与版本

| 工具 | 要求 | 核对位置 |
| --- | --- | --- |
| Java | JDK 21 | [backend/pom.xml](../backend/pom.xml) |
| Maven | 3.9+ | `mvn --version` |
| Node.js | 24 | [CI](../.github/workflows/ci.yml)与[发布脚本](../scripts/prepare-release.ps1) |
| pnpm | 11.19.0 | [frontend/package.json](../frontend/package.json) 的 `packageManager` |
| Docker | 支持 Linux 容器 | `docker info` |

不要使用另一个 pnpm 版本重新生成锁文件。使用独立源码仓库时，访问私有仓库需要自己的 GitHub 授权。

```powershell
git clone https://github.com/xh6841896-debug/runshang-operations.git
Set-Location runshang-operations
# 需要当前迭代代码时，切换到开发分支并记录具体提交。
git switch codex/ui-redesign-4916cb8
git rev-parse HEAD
```

## 启动开发依赖

```powershell
# 从应用目录执行。首次复制后编辑 .env，填入各自独立的本地密码。
Copy-Item deploy/.env.example deploy/.env
# 已有 .env 时保留原配置，避免覆盖正在使用的数据库身份。
docker login dhi.io
docker compose --env-file deploy/.env -f deploy/compose.yml up -d postgres redis
docker compose --env-file deploy/.env -f deploy/compose.yml ps
```

Dockerfile 固定了 PostgreSQL 与 Redis 的底座。DHI 认证使用自己的 Docker 账号及公开镜像只读令牌，令牌在终端交互中输入。

`.env` 由 Compose 读取，Spring Boot 启动终端的环境变量需要另行设置。首次初始化时，PostgreSQL 会创建迁移账号与受限运行账号；已有数据卷保留原账号密码，修改 `.env` 不会替已有数据库改密。

## 启动后端

在新终端进入应用目录，设置当前进程的环境变量。下面通过交互读取密码，不把真实值写进命令历史或源码；这些变量随终端进程结束而消失。

```powershell
# 运行身份、迁移身份分别对应 deploy/.env 的 APP_DB_* 与 POSTGRES_*。
$env:SPRING_PROFILES_ACTIVE = 'local'
$env:DB_USERNAME = 'runshang_app'
$env:DB_MIGRATION_USERNAME = 'runshang_owner'
$env:DB_PASSWORD = Read-Host 'APP_DB_PASSWORD' -MaskInput
$env:DB_MIGRATION_PASSWORD = Read-Host 'POSTGRES_PASSWORD' -MaskInput
$env:REDIS_PASSWORD = Read-Host 'REDIS_PASSWORD' -MaskInput

# 仅 local 配置加载引导管理员；首次登录后修改临时密码。
$env:APP_BOOTSTRAP_ADMIN_USERNAME = Read-Host '本地初始管理员用户名'
$env:APP_BOOTSTRAP_ADMIN_PASSWORD = Read-Host '本地初始管理员密码' -MaskInput

Set-Location backend
mvn spring-boot:run
```

`Read-Host -MaskInput` 需要 PowerShell 7.1+。默认数据库为 `runshang_ops`，地址为 `127.0.0.1:5432`，Redis 为 `127.0.0.1:6379`。如果在 Compose 中调整端口或数据库名，同时设置 `DB_URL`、`REDIS_PORT`。API 默认监听 `127.0.0.1:8080`。

引导管理员只用于本地首次初始化，具体规则见 [application-local.yml](../backend/src/main/resources/application-local.yml)。服务端默认配置见 [application.yml](../backend/src/main/resources/application.yml)。正式环境使用独立的部署初始化流程。

## 启动前端

在另一个终端，从应用目录执行：

```powershell
Set-Location frontend
node --version
pnpm --version
pnpm install --frozen-lockfile
pnpm dev
```

打开 `http://127.0.0.1:5173`。Vite 只监听回环地址，将 `/api` 转发到 `http://127.0.0.1:8080`，配置见 [vite.config.ts](../frontend/vite.config.ts)。

首次登录后修改临时密码。管理员配置项目类型、可用模块和成员后，再创建项目；开发环境不会自动植入客户业务数据。

## 文件与微信

基础开发模式默认 `APP_FILES_ENABLED=false`、`APP_WECHAT_ENABLED=false`。文件启用条件包括私有桶、受限凭据、支持格式、容量限制和可用的扫描服务。微信入口需要公众号身份与对应域名配置，AppSecret 只放在后端运行配置中。

需要验证这些功能时，先读[本机预发布说明](../deploy/local-staging/README.md)与[服务器部署说明](../deploy/server-trial/README.md)，按所需环境准备配置。各套环境使用独立数据库，源码更新不会复制服务器业务数据。

## 常见启动问题

| 现象 | 先检查什么 |
| --- | --- |
| DHI 镜像拉取失败 | Docker 登录状态、令牌读取权限、网络连通性。 |
| 数据库认证失败 | 当前终端的变量是否对应已有数据卷中的账号密码；确认没有混用运行与迁移身份。 |
| Flyway 迁移失败 | 迁移账号权限及当前迁移历史；只追加新迁移，保留已经执行的脚本。 |
| 前端无法访问 API | Spring Boot 是否监听 8080，Vite 代理是否仍指向本机 API。 |
| 临时密码登录后业务接口返回 403 | 先完成首次改密，再重新进入业务页面。 |
| 上传入口不可用 | 文件开关、格式与容量配置、ClamAV 和私有存储是否就绪。 |

类型检查、单元测试、浏览器回归及完整集成检查的命令见[测试与发布](verification.md)。
