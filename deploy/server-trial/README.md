# 公网 IP 试用部署

此目录配合当前界面改版源码使用，适用于 Ubuntu + Docker Compose、全新空数据库、暂时没有域名的试用环境。文件服务和微信入口保持关闭。本机正在运行的系统不受此目录影响。

**状态：部署准备草案，尚不能直接执行整套部署。** 当前 `postgres.Dockerfile` 构建已确认失败：`CVE-2026-6732.patch` 与 libxml2 2.13.9 的源码上下文不匹配，两个补丁块无法应用，最终 PostgreSQL 镜像未生成。必须修正并通过构建期测试后，才能继续使用本套部署命令。应用构建、配置检查及部分镜像核验已完成；全套服务启动、外网 HTTPS 登录和加密备份恢复仍待目标环境验收。当前界面与业务源码可以独立获取、构建，不依赖这套未完成的镜像草案。

## 获取当前源码

请检出 `codex/ui-redesign-4916cb8` 分支。主分支 `main` 目前仍是改版前源码。

```bash
git clone --branch codex/ui-redesign-4916cb8 https://github.com/xh6841896-debug/runshang-operations.git
cd runshang-operations
```

仓库为私有仓库，使用自己的 GitHub 授权访问；不要在命令或 URL 中填入访问令牌。服务器密码、初始账号密码、私钥、本地数据库及构建产物均未上传。

## 构建上下文

需要 Java 21、Maven 3.9+、Node.js 24、`frontend/package.json` 指定的 pnpm，以及 Docker Compose。先按根目录 README 完成测试，生成后端 JAR 和前端生产包。以下命令在源码根目录执行，不操作已有数据库：

```bash
mvn -B -ntp -f backend/pom.xml package
pnpm --dir frontend install --frozen-lockfile
pnpm --dir frontend build

# 镜像只读取本次生成的制品，不包含配置、数据库或密钥。
mkdir -p deploy/server-trial/artifacts
cp backend/target/project-operations-0.1.0-SNAPSHOT.jar deploy/server-trial/artifacts/app.jar
cp -R frontend/dist deploy/server-trial/artifacts/dist

docker build -f deploy/server-trial/backend.Dockerfile -t runshang/server-backend:current deploy/server-trial
docker build -f deploy/server-trial/web.Dockerfile -t runshang/server-web:current deploy/server-trial
docker build -f deploy/server-trial/redis.Dockerfile -t runshang/server-redis:current deploy/server-trial
docker build -f deploy/server-trial/postgres.Dockerfile -t runshang/server-postgres:current deploy/server-trial
```

首次执行前确保 `artifacts/dist` 不存在，重复构建应替换整个旧前端产物目录，避免嵌套复制或残留旧资源。数据库镜像包含上游安全补丁及构建期测试，首次构建需要访问官方 Alpine、GNOME 软件源。Dockerfile 中的镜像和系统包版本需要按实际部署时间重新核验；镜像构建失败时应停止，不能悄悄使用旧镜像。后端测试使用的安全测试镜像准备方法见已有工程验证脚本。

## 配置与启动顺序

将本目录配置和初始化脚本复制到服务器独立目录 `/opt/runshang-trial`，或使用该目录作为构建与运行目录。不要复制本地试用数据库。首次初始化使用此 Compose 自己创建的空数据卷，已有卷不得删除或清空。

1. 在运行目录复制 `.env.example` 为 `.env`，设置服务器公网 IP `APP_HOST`。填入本次成功构建并检查过的四个镜像标签，分别对应 `POSTGRES_IMAGE`、`REDIS_IMAGE`、`BACKEND_IMAGE`、`WEB_IMAGE`。所有占位密码必须替换为各不相同的随机值；`APP_MFA_ENCRYPTION_KEY` 使用随机 32 字节的 Base64 值。设置 `.env` 权限为 `600`。
2. 云安全组放行 TCP 80、443；SSH 按运维需要配置。80 用于证书签发/续期及 HTTPS 跳转。不要开放 5432、6379、8080 或存储控制台端口。IP 证书为短期证书，必须保留 `caddy_data` 卷并持续允许自动续期。
3. 在运行目录静态检查并启动数据库、缓存和迁移。使用 `config --quiet`，不要输出含密码的完整配置。

```bash
docker compose --env-file .env -f compose.yml config --quiet
docker compose --env-file .env -f compose.yml up -d postgres redis
docker compose --env-file .env -f compose.yml run --rm migrate
```

4. 首个管理员仅通过离线命令创建，已有员工时会拒绝重复初始化。用权限 `600` 的临时文件 `init-admin-password` 保存自行设定的临时密码，以标准输入传入；命令结束后安全移走该文件，不能提交到 Git。

```bash
docker compose --env-file .env -f compose.yml run --rm -T \
  --entrypoint java migrate \
  -Dloader.main=com.runshang.ops.deployment.ProductionInitialAdmin \
  -cp /app/app.jar org.springframework.boot.loader.launch.PropertiesLauncher \
  server-admin < init-admin-password
docker compose --env-file .env -f compose.yml up -d
docker compose --env-file .env -f compose.yml ps
```

5. 访问 `https://你的公网IP/login`。首次登录修改临时密码，再配置部门、员工和项目类型。检查登录、业务权限、审计、服务健康及外网证书。若外网无法访问，先检查云安全组和证书签发记录，不能改用公网 HTTP 登录绕过检查。

## 备份与后续更新

`backup.sh` 仅用于 `/opt/runshang-trial`。在该目录另外生成随机 `backup.key` 并设置权限 `600`，将密钥单独离线保存，再运行 `sudo bash backup.sh backup`。用 `sudo bash backup.sh verify /opt/runshang-trial/backups/实际文件.dump.enc` 验证隔离库真实恢复后，才可认定备份可用。当前尚未完成目标服务器的恢复演练。

更新前先完成备份和恢复验证，再构建新镜像并修改 `.env` 中标签，执行迁移、启动、业务验收。保留旧镜像及备份；数据库迁移只向前执行，不修改已经执行的迁移文件，不使用 `docker compose down -v`。本地与服务器数据库各自保存业务修改，不会自动同步。

Spring MVC 两项扫描告警的当前产物影响判定见 [SECURITY-ACCEPTANCE.md](SECURITY-ACCEPTANCE.md)。新构建必须重新检查实际产物和依赖，不能照搬旧 JAR 的哈希或扫描结论。
