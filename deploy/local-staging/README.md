# 本机预发布环境

这份配置复用正式栈的数据库权限隔离、独立迁移、Secure Cookie、私有文件鉴权和 ClamAV 扫描。入口只绑定 `127.0.0.1`，用于本机测试，不作为公网生产部署。

- 系统入口：`https://localhost:18443`，HTTP `18480` 自动跳转。
- 私有 S3 入口：`https://storage.localhost:19443`，浏览器将 `.localhost` 解析为回环地址，后端通过 Docker 网络别名访问同一个网关。
- 数据库、Redis、扫描器和存储管理接口不发布主机端口。
- SeaweedFS 镜像固定版本和摘要，桶启用 AES256 默认加密及版本保留。应用仅有 `materials/*` 与 `resources/*` 的 `GetObject`、`PutObject` 权限。
- 本机 Caddy CA 只加入当前用户信任库。后端使用保留公共根证书的独立 Java 信任库，不关闭证书校验。

运行时目录包含 `.env`、`s3.json`、`cacerts`、`root.crt` 和管理员资料，必须在 Git 忽略目录中，并限制为当前用户与 SYSTEM 可读。存储加密主密钥必须与数据一起备份。

`.env` 使用正式配置中的参数，并补充 `STAGING_RUNTIME_DIR`、`STAGING_BACKEND_IMAGE`、`STAGING_WEB_IMAGE`、`STAGING_STORAGE_IMAGE`、`STAGING_STORAGE_KEK`。初始化完成后，用 PowerShell 管理环境：

```powershell
# RuntimeDirectory 指向已经初始化的受限目录；镜像须先从当前源码构建。
./scripts/manage-local-staging.ps1 -Action Start -RuntimeDirectory <运行时目录>
./scripts/manage-local-staging.ps1 -Action Status -RuntimeDirectory <运行时目录>
./scripts/manage-local-staging.ps1 -Action Backup -RuntimeDirectory <运行时目录>
./scripts/manage-local-staging.ps1 -Action Stop -RuntimeDirectory <运行时目录>
```

备份会短暂停止业务和存储写入，导出数据库、文件卷、网关证书及恢复密钥，再恢复服务。只有带 `manifest.json` 且校验通过的目录是完整备份；备份不包含 Docker 镜像，恢复时仍需对应镜像。运行需要 Docker Desktop 与支持 `!override` 的 Compose，关机或 Docker 停止时系统无法访问。

微信服务当前保持关闭。接入公众号、公司服务器和正式域名时，应重新完成对应集成与生产环境验收。
