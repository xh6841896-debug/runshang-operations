# 统一验收独占容器与端口；所有随机凭据只保存在忽略目录，不读取或更新试用数据。
$ErrorActionPreference = 'Stop'
$codeRoot = Split-Path -Parent $PSScriptRoot
$testRoot = Join-Path $codeRoot '.tools/unified-test-20261002'
foreach ($port in @(18080,5183)) {
    if (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue) { throw "测试端口 $port 已占用。" }
}
function New-TestSecret { [Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(32)) }
function Invoke-TestDocker([string[]] $Arguments) {
    $result = & docker @Arguments
    if ($LASTEXITCODE -ne 0) { throw '独立测试容器操作失败。' }
    return $result
}
$config = @{username='unified-admin';password=New-TestSecret;ownerPassword=New-TestSecret;appPassword=New-TestSecret;redisPassword=New-TestSecret;mfaKey=New-TestSecret}
$config | ConvertTo-Json | Set-Content -Encoding utf8 (Join-Path $testRoot 'credentials.json')
@('POSTGRES_USER=runshang_owner','POSTGRES_DB=runshang_unified',"POSTGRES_PASSWORD=$($config.ownerPassword)",'APP_DB_USER=runshang_app',"APP_DB_PASSWORD=$($config.appPassword)") | Set-Content -Encoding utf8 (Join-Path $testRoot '.env')
@('bind 0.0.0.0','protected-mode yes',"requirepass $($config.redisPassword)") | Set-Content -Encoding utf8 (Join-Path $testRoot 'redis.conf')
$suffix = [Guid]::NewGuid().ToString('N').Substring(0,8)
$pgName = "runshang-unified-pg-$suffix"; $redisName = "runshang-unified-redis-$suffix"
$init = Join-Path $codeRoot 'deploy/postgres/init'
# 验收与部署使用同一加固镜像，保留真实初始化入口和独立运行账号。
Invoke-TestDocker @('build','--tag','runshang/postgres:17.11-hardened-20261002',(Join-Path $codeRoot 'deploy/postgres')) | Out-Null
Invoke-TestDocker @('run','-d','--name',$pgName,'--label','runshang.unified-test=20261002','--env-file',(Join-Path $testRoot '.env'),'--publish','127.0.0.1::5432','--mount',"type=bind,source=$init,target=/docker-entrypoint-initdb.d,readonly",'runshang/postgres:17.11-hardened-20261002') | Out-Null
# Redis 与部署使用同一加固镜像，密码和配置挂载契约仍由实际应用连接验证。
Invoke-TestDocker @('build','--tag','runshang/redis:8.10.2-hardened-20261003',(Join-Path $codeRoot 'deploy/redis')) | Out-Null
Invoke-TestDocker @('run','-d','--name',$redisName,'--label','runshang.unified-test=20261002','--publish','127.0.0.1::6379','--mount',('type=bind,source='+(Join-Path $testRoot 'redis.conf')+',target=/usr/local/etc/redis/redis.conf,readonly'),'runshang/redis:8.10.2-hardened-20261003','redis-server','/usr/local/etc/redis/redis.conf') | Out-Null
for ($attempt=0; $attempt -lt 30; $attempt++) {
    & docker exec $pgName pg_isready -U runshang_owner -d runshang_unified *> $null
    if ($LASTEXITCODE -eq 0) { break }
    Start-Sleep -Seconds 1
}
if ($LASTEXITCODE -ne 0) { throw '独立数据库未就绪。' }
$pgPort = ((Invoke-TestDocker @('port',$pgName,'5432/tcp')) -split ':')[-1]
$redisPort = ((Invoke-TestDocker @('port',$redisName,'6379/tcp')) -split ':')[-1]
$env:DB_URL="jdbc:postgresql://127.0.0.1:$pgPort/runshang_unified"
$env:DB_USERNAME='runshang_app'; $env:DB_PASSWORD=$config.appPassword
$env:DB_MIGRATION_USERNAME='runshang_owner'; $env:DB_MIGRATION_PASSWORD=$config.ownerPassword
$env:REDIS_HOST='127.0.0.1'; $env:REDIS_PORT=$redisPort; $env:REDIS_PASSWORD=$config.redisPassword
$env:SPRING_PROFILES_ACTIVE='local'; $env:APP_PORT='18080'; $env:APP_ALLOWED_ORIGINS='http://127.0.0.1:5183'
$env:APP_BOOTSTRAP_ADMIN_USERNAME=$config.username; $env:APP_BOOTSTRAP_ADMIN_PASSWORD=$config.password
$env:APP_MFA_ENCRYPTION_KEY=$config.mfaKey; $env:APP_FILES_ENABLED='false'; $env:APP_WECHAT_ENABLED='false'
$env:APP_REGISTRATION_PUBLIC_BASE_URL='http://127.0.0.1:5183'
$jar = Join-Path $testRoot 'backend/target/project-operations-0.1.0-SNAPSHOT.jar'
$backend = Start-Process -FilePath (Get-Command java -CommandType Application).Source -ArgumentList @('-Dfile.encoding=UTF-8','-jar',('"'+$jar+'"')) -WorkingDirectory $testRoot -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $testRoot 'backend.log') -RedirectStandardError (Join-Path $testRoot 'backend-error.log')
# 仅测试入口覆盖端口和代理目标，前端组件、路由、样式与正式源码完全一致。
$viteConfig = Join-Path $testRoot 'vite.config.mjs'
@'
import original from "../../frontend/vite.config.ts";
// 独立代理指向验收后端，避免测试写入试用环境。
export default {...original,server:{...original.server,port:5183,proxy:{"/api":{target:"http://127.0.0.1:18080",changeOrigin:false}}}};
'@ | Set-Content -Encoding utf8 $viteConfig
$vite = Join-Path $codeRoot 'frontend/node_modules/vite/bin/vite.js'
$nodePath = (Get-Command node -CommandType Application | Select-Object -First 1).Source
$frontend = Start-Process -FilePath $nodePath -ArgumentList @(('"'+$vite+'"'),'--config',('"'+$viteConfig+'"')) -WorkingDirectory (Join-Path $codeRoot 'frontend') -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $testRoot 'frontend.log') -RedirectStandardError (Join-Path $testRoot 'frontend-error.log')
@{postgres=$pgName;redis=$redisName;backendPid=$backend.Id;frontendPid=$frontend.Id;backendPort=18080;frontendPort=5183} | ConvertTo-Json | Set-Content -Encoding utf8 (Join-Path $testRoot 'state.json')
Write-Output '独立验收环境已启动：前端 5183，后端 18080；等待健康检查。'
