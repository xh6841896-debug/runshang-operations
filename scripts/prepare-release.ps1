# 发布只从当前源码构建；后端复制到独立目录，前端产物集中到忽略目录，不覆盖正在运行的试用JAR。
param(
    # 显式记录测试镜像，允许使用已验收的修复底座，禁止重标未知镜像冒充历史标签。
    [string]$PostgresTestImage = 'runshang/postgres:17.11-hardened-20261002',
    [string]$RedisTestImage = 'runshang/redis:8.10.2-hardened-20261003'
)
$ErrorActionPreference='Stop'
$codeRoot=Split-Path -Parent $PSScriptRoot
$releaseRoot=Join-Path $codeRoot '.tools/release'
$buildRoot=Join-Path $releaseRoot ('build-'+[Guid]::NewGuid().ToString('N').Substring(0,8))
$backendBuild=Join-Path $buildRoot 'backend'
New-Item -ItemType Directory -Path $backendBuild -Force|Out-Null
$nodeVersion=& node --version
if($LASTEXITCODE -ne 0 -or $nodeVersion -notmatch '^v24\.') {throw '发布构建需要Node24；不能用未知运行时验收。'}
# 包管理器必须与仓库约定一致，不能悄悄用系统旧版生成另一份锁定产物。
$packageManager=(Get-Content -LiteralPath (Join-Path $codeRoot 'frontend/package.json') -Raw|ConvertFrom-Json).packageManager
$pnpmVersion=& pnpm --version
if($LASTEXITCODE -ne 0 -or ('pnpm@'+$pnpmVersion) -ne $packageManager){throw "发布构建需要 $packageManager。"}
if(-not(Get-Command mvn -ErrorAction SilentlyContinue)){throw '发布构建需要JDK21和Maven。'}
function Invoke-ReleaseCheck([string]$Name,[scriptblock]$Command) {
    $log=Join-Path $buildRoot ($Name+'.log')
    & $Command *> $log
    if($LASTEXITCODE -ne 0){throw "$Name 失败，日志：$log"}
    Write-Output "PASS: $Name"
}
Copy-Item -LiteralPath (Join-Path $codeRoot 'backend/pom.xml') -Destination $backendBuild
Copy-Item -LiteralPath (Join-Path $codeRoot 'backend/src') -Destination $backendBuild -Recurse
Push-Location -LiteralPath $codeRoot
try {
    # 每次发布先保存到纯源码提交，拒绝把本机未提交内容或资料仓库当成可追溯发布来源。
    $sourceRepository=& git remote get-url origin
    if($LASTEXITCODE -ne 0 -or $sourceRepository -notmatch '^https://github\.com/xh6841896-debug/runshang-operations(?:\.git)?$'){throw '请从 runshang-operations 纯源码仓库准备发布。'}
    $sourceRevision=& git rev-parse HEAD
    $sourceChanges=& git status --porcelain
    if($LASTEXITCODE -ne 0 -or $sourceChanges){throw '请先提交并推送本次源码，再准备发布，避免服务器版本无法找回。'}
    $sourceBranch=& git branch --show-current
    $remoteSource=& git ls-remote --exit-code origin "refs/heads/$sourceBranch"
    if($LASTEXITCODE -ne 0 -or -not $remoteSource -or ($remoteSource -split '\s+')[0] -ne $sourceRevision){throw '远端分支与当前提交不一致或无法连接；请先推送并核对源码仓库。'}
    # 先确认实际测试底座存在；不重建已经核验且正在试用的标签。
    Invoke-ReleaseCheck 'test-image-presence' {docker image inspect $PostgresTestImage $RedisTestImage}
    Push-Location -LiteralPath $backendBuild
    try {Invoke-ReleaseCheck 'backend-verify' {mvn --batch-mode --no-transfer-progress "-Drunshang.test.postgres-image=$PostgresTestImage" "-Drunshang.test.redis-image=$RedisTestImage" verify}} finally {Pop-Location}
    $suites=@(Get-ChildItem -LiteralPath (Join-Path $backendBuild 'target/surefire-reports') -Filter 'TEST-*.xml'|ForEach-Object{([xml](Get-Content -LiteralPath $_.FullName -Raw)).testsuite})
    $totals=@{tests=0;failures=0;errors=0;skipped=0;suites=$suites.Count}
    foreach($suite in $suites){foreach($name in @('tests','failures','errors','skipped')){$totals[$name]+=[int]$suite.$name}}
    if($totals.tests -lt 1 -or $totals.failures -ne 0 -or $totals.errors -ne 0 -or $totals.skipped -ne 0){throw '发布后端测试不得为空、失败或跳过。'}
    Push-Location -LiteralPath (Join-Path $codeRoot 'frontend')
    try {
        Invoke-ReleaseCheck 'frontend-install' {pnpm install --frozen-lockfile}
        Invoke-ReleaseCheck 'frontend-typecheck' {pnpm typecheck}
        # 明确使用非监听模式并限制本机并发，完整执行所有用例，避免低内存主机被默认工作进程压垮。
        Invoke-ReleaseCheck 'frontend-unit' {pnpm exec vitest run --maxWorkers=2}
        Invoke-ReleaseCheck 'frontend-build' {pnpm exec vite build --outDir (Join-Path $releaseRoot 'frontend/dist')}
        Invoke-ReleaseCheck 'frontend-audit' {pnpm audit --audit-level high}
    } finally {Pop-Location}
    # 将成功验证的JAR发布到固定构建上下文，禁止从仍在运行的试用target目录取包。
    $jarRoot=Join-Path $releaseRoot 'backend/target'
    New-Item -ItemType Directory -Path $jarRoot -Force|Out-Null
    $jar=Join-Path $backendBuild 'target/project-operations-0.1.0-SNAPSHOT.jar'
    Copy-Item -LiteralPath $jar -Destination $jarRoot -Force
    $sourcePaths=@(& rg --files backend/src frontend/src)
    $sourcePaths+=@('backend/pom.xml','frontend/package.json','frontend/pnpm-lock.yaml','frontend/vite.config.ts')
    $sources=@($sourcePaths|ForEach-Object{[pscustomobject]@{path=$_;sha256=(Get-FileHash -Algorithm SHA256 -LiteralPath $_).Hash.ToLowerInvariant()}})
    foreach($path in @(& rg --files backend/src)) {
        $relative=$path.Substring('backend/'.Length)
        if((Get-FileHash -LiteralPath $path).Hash -ne (Get-FileHash -LiteralPath (Join-Path $backendBuild $relative)).Hash){throw '构建期间源码发生变化，拒绝发布旧构建。'}
    }
    $manifest=[ordered]@{status='BUILD_VALIDATED';sourceRepository=$sourceRepository;sourceRevision=$sourceRevision;createdAt=(Get-Date -Format o);node=$nodeVersion;testImages=@{postgres=$PostgresTestImage;redis=$RedisTestImage};tests=$totals;jarSha256=(Get-FileHash -LiteralPath $jar).Hash.ToLowerInvariant();sourceSha256=$sources;buildRoot=$buildRoot;cloudAcceptance='PENDING';httpsAndPrivateBucketAcceptance='PENDING'}
    $manifest|ConvertTo-Json -Depth 7|Set-Content -LiteralPath (Join-Path $releaseRoot 'manifest.json') -Encoding utf8
    Write-Output "发布产物已准备：$releaseRoot；生产环境验收仍需实际域名与私有桶。"
} finally {Pop-Location}
