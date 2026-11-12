# 本机试用使用独立数据库和 Redis 容器；凭据只写入被 Git 忽略的 .tools/trial，不接触日常数据。
$ErrorActionPreference = 'Stop'
$codeRoot = Split-Path -Parent $PSScriptRoot
$trialRoot = Join-Path $codeRoot '.tools\trial'
New-Item -ItemType Directory -Path $trialRoot -Force | Out-Null
# 手机报名预览单独监听指定局域网地址，不改变后台、数据库、Redis 的回环绑定。
$registrationHost = $null
$registrationPreviewPath = Join-Path $trialRoot 'registration-preview.json'
if (Test-Path -LiteralPath $registrationPreviewPath) {
    $registrationHost = (Get-Content -Raw -LiteralPath $registrationPreviewPath | ConvertFrom-Json).host
    $registrationAddress = [Net.IPAddress]::Parse($registrationHost)
    if ($registrationAddress.AddressFamily -ne [Net.Sockets.AddressFamily]::InterNetwork -or $registrationHost -notmatch '^(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[01])\.)') { throw '报名预览必须使用电脑的局域网 IPv4 地址。' }
    # 换网络后先提示更新地址，避免启动一半才发现报名预览无法绑定旧 IP。
    $registrationLocalAddresses = [Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces() | ForEach-Object { $_.GetIPProperties().UnicastAddresses } | ForEach-Object { $_.Address.ToString() }
    if ($registrationHost -notin $registrationLocalAddresses) { throw '报名预览 IP 已变化，请更新 .tools/trial/registration-preview.json 的 host 后再启动。' }
    $env:APP_REGISTRATION_PUBLIC_BASE_URL = "http://${registrationHost}:5175"
}
function Invoke-TrialDocker([string[]] $Arguments) {
    $result = & docker @Arguments
    if ($LASTEXITCODE -ne 0) { throw '试用 Docker 操作失败，请查看上方错误。' }
    return $result
}
function New-TrialSecret { return [Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(32)) }
$trialPorts = @(8080,5173)
if ($registrationHost) { $trialPorts += 5175 }
foreach ($port in $trialPorts) {
    if (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue) { throw "端口 $port 已占用；不会覆盖现有服务。" }
}
$credentialPath = Join-Path $trialRoot 'credentials.json'
if (Test-Path -LiteralPath $credentialPath) { $config = Get-Content -Raw -LiteralPath $credentialPath | ConvertFrom-Json }
else {
    $config = [pscustomobject]@{ suffix=[Guid]::NewGuid().ToString('N').Substring(0,8); username='trial-admin'; password=New-TrialSecret; ownerPassword=New-TrialSecret; appPassword=New-TrialSecret; redisPassword=New-TrialSecret; mfaKey=New-TrialSecret }
    $config | ConvertTo-Json | Set-Content -LiteralPath $credentialPath -Encoding utf8
}
$envFile = Join-Path $trialRoot '.env'
@('POSTGRES_USER=runshang_owner','POSTGRES_DB=runshang_trial',"POSTGRES_PASSWORD=$($config.ownerPassword)",'APP_DB_USER=runshang_app',"APP_DB_PASSWORD=$($config.appPassword)") | Set-Content -LiteralPath $envFile -Encoding utf8
$redisFile = Join-Path $trialRoot 'redis.conf'
@('bind 0.0.0.0','protected-mode yes',"requirepass $($config.redisPassword)",'appendonly yes') | Set-Content -LiteralPath $redisFile -Encoding utf8
$pgName = "runshang-trial-pg-$($config.suffix)"
$redisName = "runshang-trial-redis-$($config.suffix)"
$existing = @(Invoke-TrialDocker @('ps','-a','--format','{{.Names}}'))
if ($existing -contains $pgName) { Invoke-TrialDocker @('start',$pgName) | Out-Null }
else {
    $init = Join-Path $codeRoot 'deploy\postgres\init'
    # 仅新建实例使用加固镜像；已有数据库仍复用，镜像切换需单独验证备份及数据卷。
    Invoke-TrialDocker @('build','--tag','runshang/postgres:17.11-hardened-20261002',(Join-Path $codeRoot 'deploy/postgres')) | Out-Null
    Invoke-TrialDocker @('run','-d','--name',$pgName,'--label','runshang.trial=true','--env-file',$envFile,'--publish','127.0.0.1::5432','--mount',"type=bind,source=$init,target=/docker-entrypoint-initdb.d,readonly",'runshang/postgres:17.11-hardened-20261002') | Out-Null
}
if ($existing -contains $redisName) { Invoke-TrialDocker @('start',$redisName) | Out-Null }
else {
    # 新实例采用非 root 加固镜像；已有实例需单独备份迁移，避免丢失会话和 AOF。
    Invoke-TrialDocker @('build','--tag','runshang/redis:8.10.2-hardened-20261003',(Join-Path $codeRoot 'deploy/redis')) | Out-Null
    Invoke-TrialDocker @('run','-d','--name',$redisName,'--label','runshang.trial=true','--publish','127.0.0.1::6379','--mount',"type=bind,source=$redisFile,target=/usr/local/etc/redis/redis.conf,readonly",'runshang/redis:8.10.2-hardened-20261003','redis-server','/usr/local/etc/redis/redis.conf') | Out-Null
}
$ready=$false
for ($attempt=0; $attempt -lt 30; $attempt++) {
    & docker exec $pgName pg_isready -U runshang_owner -d runshang_trial *> $null
    if ($LASTEXITCODE -eq 0) { $ready=$true; break }
    Start-Sleep -Seconds 1
}
if (-not $ready) { throw '试用数据库未就绪，容器保留供排查。' }
$pgPort = ((Invoke-TrialDocker @('port',$pgName,'5432/tcp')) -split ':')[-1]
$redisPort = ((Invoke-TrialDocker @('port',$redisName,'6379/tcp')) -split ':')[-1]
$env:DB_URL="jdbc:postgresql://127.0.0.1:$pgPort/runshang_trial"
$env:DB_USERNAME='runshang_app'; $env:DB_PASSWORD=$config.appPassword
$env:DB_MIGRATION_USERNAME='runshang_owner'; $env:DB_MIGRATION_PASSWORD=$config.ownerPassword
$env:REDIS_HOST='127.0.0.1'; $env:REDIS_PORT=$redisPort; $env:REDIS_PASSWORD=$config.redisPassword
# 本机仅启用 local 引导账号；系统认证统一使用密码与滑动凭证。
$env:SPRING_PROFILES_ACTIVE='local'; $env:APP_MFA_ENFORCEMENT_ENABLED='false'; $env:APP_MFA_ENCRYPTION_KEY=$config.mfaKey
$env:APP_BOOTSTRAP_ADMIN_USERNAME=$config.username; $env:APP_BOOTSTRAP_ADMIN_PASSWORD=$config.password
$env:APP_FILES_ENABLED='false'
# 本机外部能力使用被 Git 忽略的私有配置；Spring JSON 覆盖默认关闭项，密钥不进入脚本或前端。
$applicationConfig = Join-Path $trialRoot 'application.json'
if (Test-Path -LiteralPath $applicationConfig) { $env:SPRING_APPLICATION_JSON = Get-Content -Raw -LiteralPath $applicationConfig }
# 使用本机已配置的 JDK，避免迁移后仍依赖上一台电脑的工具路径。
$java = (Get-Command java -CommandType Application).Source
$jar = Join-Path $codeRoot 'backend\target\project-operations-0.1.0-SNAPSHOT.jar'
# 本机文件网关采用已核对的私有 CA；保留 HTTPS 校验，不为试用关闭 TLS 验证。
$javaArguments = @('-Dfile.encoding=UTF-8')
$trustStore = Join-Path $trialRoot 'cacerts'
if (Test-Path -LiteralPath $trustStore) { $javaArguments += @(('-Djavax.net.ssl.trustStore="'+$trustStore+'"'),'-Djavax.net.ssl.trustStorePassword=changeit') }
$javaArguments += @('-jar',('"'+$jar+'"'))
$backend = Start-Process -FilePath $java -ArgumentList $javaArguments -WorkingDirectory (Join-Path $codeRoot 'backend') -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $trialRoot 'backend.log') -RedirectStandardError (Join-Path $trialRoot 'backend-error.log')
$env:VITE_TRIAL_MODE='true'
$vite = Join-Path $codeRoot 'frontend\node_modules\vite\bin\vite.js'
$frontend = Start-Process -FilePath (Get-Command node).Source -ArgumentList @(('"'+$vite+'"'),'--host','127.0.0.1') -WorkingDirectory (Join-Path $codeRoot 'frontend') -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $trialRoot 'frontend.log') -RedirectStandardError (Join-Path $trialRoot 'frontend-error.log')
$trialState = @{ postgres=$pgName; redis=$redisName; backendPid=$backend.Id; frontendPid=$frontend.Id }
if ($registrationHost) {
    $registrationFrontend = Start-Process -FilePath (Get-Command node).Source -ArgumentList @(('"'+$vite+'"'),'--host',$registrationHost,'--port','5175') -WorkingDirectory (Join-Path $codeRoot 'frontend') -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $trialRoot 'registration-frontend.log') -RedirectStandardError (Join-Path $trialRoot 'registration-frontend-error.log')
    $trialState.registrationFrontendPid = $registrationFrontend.Id
}
$trialState | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $trialRoot 'state.json') -Encoding utf8
@("试用地址：http://127.0.0.1:5173","账号：$($config.username)","密码：$($config.password)",'登录使用密码与滑动验证，文件功能使用当前试用配置。') | Set-Content -LiteralPath (Join-Path $trialRoot '试用登录信息.txt') -Encoding utf8
Write-Output '试用进程已启动，待检查就绪。地址 http://127.0.0.1:5173；登录信息在 .tools/trial/试用登录信息.txt。'
