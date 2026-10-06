# 任一命令失败立即终止，避免部分通过被误报为整体验证成功。
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot

# 前端按“类型检查、单元测试、生产构建”的顺序验证。
Push-Location (Join-Path $root "frontend")
try {
  pnpm typecheck
  if ($LASTEXITCODE -ne 0) { throw "前端类型检查失败。" }
  pnpm test -- --run
  if ($LASTEXITCODE -ne 0) { throw "前端单元测试失败。" }
  pnpm build
  if ($LASTEXITCODE -ne 0) { throw "前端构建失败。" }
} finally {
  Pop-Location
}

# Maven 是后端验证的硬要求；缺失时明确失败而不是静默跳过。
if (Get-Command mvn -ErrorAction SilentlyContinue) {
  Push-Location (Join-Path $root "backend")
  try {
    # Testcontainers 使用本项目构建的加固镜像；构建失败不得通过跳过集成测试放行。
    docker build --tag runshang/postgres:17.11-hardened-20261002 (Join-Path $root "deploy/postgres")
    if ($LASTEXITCODE -ne 0) { throw "数据库加固镜像构建失败。" }
    # Redis 的认证、会话和限流必须在实际加固镜像上复验。
    docker build --tag runshang/redis:8.10.2-hardened-20261003 (Join-Path $root "deploy/redis")
    if ($LASTEXITCODE -ne 0) { throw "Redis 加固镜像构建失败。" }
    mvn verify
    if ($LASTEXITCODE -ne 0) { throw "后端验证失败。" }
  } finally {
    Pop-Location
  }
} else {
  throw "未找到 Maven；后端验证不能跳过。请安装 JDK 21 与 Maven 3.9+ 后重新运行。"
}
