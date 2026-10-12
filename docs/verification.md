# 测试与发布

[返回仓库首页](../README.md)

我按检查实际覆盖的边界记录结果。类型检查、浏览器夹具回归、真实容器集成测试和目标环境验收各有用途；记录中需要写清提交、执行环境、失败与跳过情况，便于下一次复现。

## 检查范围

| 检查 | 覆盖内容 | 执行入口 |
| --- | --- | --- |
| 类型检查 | Vue 与 TypeScript 类型约束 | `pnpm typecheck` |
| 前端单元测试 | 组件、表单、状态和工具逻辑 | `pnpm test -- --run` |
| 生产构建 | 生成可部署静态资源 | `pnpm build` |
| 前端依赖审计 | 包管理器已知的高危及以上告警 | `pnpm audit --audit-level high` |
| 浏览器回归 | 桌面与手机尺寸下的页面行为，使用接口夹具 | Playwright 开发或发布配置 |
| 后端集成 | 真实 PostgreSQL、Redis、ClamAV 下的业务与安全行为 | `mvn verify`，需要 Docker |
| 目标环境验收 | TLS、网关、私有存储、真实授权、备份恢复及可选微信链路 | 对照实际部署配置与发布清单 |

## 本地工程检查

先在 `frontend` 安装锁定依赖，再从仓库根目录执行：

```powershell
# 依次检查前端类型、单元测试、构建，准备测试镜像并执行后端 verify。
./scripts/verify.ps1
# 检查验证脚本遇到失败时是否正确退出。
./scripts/test-verify.ps1
```

脚本依赖 Maven、Java 和可用的 Docker Engine。它会构建项目固定的 PostgreSQL、Redis 测试镜像；ClamAV 使用测试配置固定的镜像摘要。镜像下载失败时先解决认证或网络问题。

`verify.ps1` 的执行范围见[脚本源码](../scripts/verify.ps1)。浏览器回归和前端依赖审计需要额外执行，CI 已配置这两项。

## 浏览器回归

以下命令都在 `frontend` 目录执行。首次使用先安装 Chromium：

```powershell
pnpm exec playwright install chromium
# 使用 Vite 开发服务运行页面回归。
pnpm exec playwright test
```

验收已构建的静态资源时：

```powershell
pnpm build
# 发布配置读取生产产物，独立监听 127.0.0.1:18474。
$env:RELEASE_DIST = 'dist'
pnpm exec playwright test --config playwright.release.config.ts
```

[基础配置](../frontend/playwright.config.ts)运行 Desktop Chrome 和 Pixel 7 尺寸的 Chromium；手机尺寸模拟不能代表所有真实手机或微信内置浏览器。[发布配置](../frontend/playwright.release.config.ts)复用相同用例，但服务的是生产构建。

用例中的接口夹具用于稳定复现页面状态。服务器鉴权、文件扫描、存储权限和微信回调仍需容器集成测试或对应环境的实际验证。

## GitHub Actions

[CI 工作流](../.github/workflows/ci.yml)在 `main` 提交、以 `main` 为目标的 PR 和手动触发时运行。首页徽章只展示 `main`，查看其他分支的结果时要核对运行记录的分支与提交。

- 前端：锁定安装、类型检查、单元测试、生产构建、依赖审计、生产产物浏览器回归。
- 后端：准备固定测试镜像、执行 Maven verify，汇总 Surefire 报告，拒绝零用例、失败、错误或跳过。
- 工作流权限为 `contents: read`。镜像认证读取仓库 Secrets 中的 `DHI_USERNAME` 与 `DHI_TOKEN`，令牌只授予公开镜像读取权限。

排查失败时保留首次失败原因与重试结果。浏览器重试后通过的用例仍应标注为 flaky，不能算作一次执行全部稳定通过。

## 发布与环境验收

从仓库根目录准备发布产物，并对真实环境文件进行静态检查：

```powershell
# 校验 Node/pnpm、运行构建检查，输出产物和源码哈希清单。
./scripts/prepare-release.ps1
# 把路径替换成受限运行目录中的实际配置文件；预检只输出结论。
./scripts/check-production-config.ps1 -EnvFile C:/runshang-runtime/production.env
```

发布脚本会检查镜像是否存在，再执行后端测试、前端类型与单元检查、构建和前端依赖审计。浏览器回归另行执行。[正式 Compose](../deploy/production/compose.yml)使用独立迁移身份；历史 Flyway 脚本保留原样。

一次发布至少保留以下证据：

1. 应用提交、镜像标识或摘要、构建产物哈希和迁移版本。
2. 各检查的执行环境、时间、用例数，以及失败、跳过、重试和 flaky 情况。
3. HTTPS 与网关访问检查、未登录业务请求拒绝、Cookie 与 CSRF 检查。
4. 私有文件访问限制、扫描异常时拒绝接收、签名下载，以及启用时的微信真实链路检查。
5. 加密备份、校验清单和隔离恢复核验。

运行凭据、备份、个人资料和完整日志保存在受限运行目录。仓库中只提交可以复查且已脱敏的结论与操作说明。既有服务器记录见[部署说明](../deploy/server-trial/README.md)，备份与恢复见[监控维护](../deploy/server-trial/monitoring/README.md)。带日期的记录只证明当时的结果，后续源码或配置变更应补做受影响的检查。
