# 用独立项目、全新卷与随机凭据验证完整生产栈；本机TLS使用独立CA，不安装到系统信任库。
$ErrorActionPreference='Stop'
$codeRoot=Split-Path -Parent $PSScriptRoot
$caseId=[Guid]::NewGuid().ToString('N').Substring(0,8)
$project='runshang-release-check-'+$caseId
$caseRoot=Join-Path $codeRoot ('.tools/release/local-'+$caseId)
New-Item -ItemType Directory -Path $caseRoot|Out-Null
foreach($port in @(18480,18443)){if(Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue){throw '隔离验收端口已占用，拒绝覆盖现有服务。'}}
function New-CaseSecret {return [Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))}
$values=@{
APP_DOMAIN='localhost';ACME_EMAIL='release@example.invalid';APP_NETWORK_SUBNET='172.30.20.0/24';APP_PROXY_IP='172.30.20.2';APP_BACKEND_IP='172.30.20.3';
POSTGRES_DB='runshang_release_check';POSTGRES_ADMIN_PASSWORD=New-CaseSecret;DB_MIGRATION_PASSWORD=New-CaseSecret;APP_DB_PASSWORD=New-CaseSecret;REDIS_PASSWORD=New-CaseSecret;
APP_MFA_ENCRYPTION_KEY=New-CaseSecret;APP_FILES_STORAGE_APPROVED='true';APP_FILES_ENDPOINT='https://storage.release.runshang.test';APP_FILES_REGION='us-east-1';APP_FILES_BUCKET='synthetic-files';
APP_FILES_ACCESS_KEY='synthetic-access-key';APP_FILES_SECRET_KEY='synthetic-secret-key';APP_FILES_PATH_STYLE_ACCESS='false';APP_FILES_MAX_BYTES='20971520';APP_FILES_ALLOWED_EXTENSIONS='pdf,png,jpg,jpeg,docx,xlsx'
}
# 这里只批准虚构配置以验证启动边界，没有真实云桶，因此云文件验收始终标为PENDING。
$envFile=Join-Path $caseRoot '.env'
$values.GetEnumerator()|ForEach-Object{$_.Key+'='+$_.Value}|Set-Content -LiteralPath $envFile -Encoding utf8
$caddy=Join-Path $caseRoot 'Caddyfile'
(Get-Content -LiteralPath (Join-Path $codeRoot 'deploy/web/Caddyfile') -Raw).Replace('tls {$ACME_EMAIL}','tls internal')|Set-Content -LiteralPath $caddy -Encoding utf8
$override=Join-Path $caseRoot 'override.yml'
$caddyPath=$caddy.Replace('\','/')
@"
# 只覆盖固定的隔离域名、回环端口和独立CA配置；业务、权限与迁移仍使用真实生产镜像。
services:
  web:
    ports: !override ["127.0.0.1:18480:80", "127.0.0.1:18443:443"]
    volumes:
      - "${caddyPath}:/etc/caddy/Caddyfile:ro"
  backend:
    environment:
      APP_ALLOWED_ORIGINS: https://localhost:18443
      APP_REGISTRATION_PUBLIC_BASE_URL: https://localhost:18443
"@|Set-Content -LiteralPath $override -Encoding utf8
$compose=Join-Path $codeRoot 'deploy/production/compose.yml'
$prefix=@('compose','--project-name',$project,'--env-file',$envFile,'-f',$compose,'-f',$override)
function Invoke-CaseDocker([string[]]$Arguments) {
    $output=& docker @Arguments
    if($LASTEXITCODE -ne 0){throw '隔离生产验收Docker命令失败。'}
    return $output
}
$previousCa=$env:NODE_EXTRA_CA_CERTS;$previousLocal=$env:RELEASE_LOCAL_ACCEPTANCE
$adminPassword=New-CaseSecret
try {
    $rendered=(Invoke-CaseDocker ($prefix+@('config','--format','json')))|ConvertFrom-Json
    foreach($port in $rendered.services.web.ports){if($port.host_ip -ne '127.0.0.1' -or [int]$port.published -notin 18480,18443){throw '隔离配置意外暴露了公网端口。'}}
    Invoke-CaseDocker ($prefix+@('up','-d','--no-build','--pull','never'))|Out-Null
    $pg=(Invoke-CaseDocker ($prefix+@('ps','-q','postgres')))-join ''
    $sql="SELECT count(*)||','||max(version::int) FROM flyway_schema_history WHERE success AND version ~ '^[0-9]+$'; SELECT rolname||','||rolsuper||','||rolcreatedb||','||rolcreaterole FROM pg_roles WHERE rolname IN ('runshang_migrator','runshang_app') ORDER BY rolname;"
    $roles=Invoke-CaseDocker @('exec',$pg,'psql','-U','runshang_dbadmin','-d','runshang_release_check','-Atc',$sql)
    if($roles[0] -ne '23,23' -or ($roles -join ',') -notmatch 'runshang_app,false,false,false' -or ($roles -join ',') -notmatch 'runshang_migrator,false,false,false'){throw '独立迁移或角色权限不符合生产边界。'}
    # 直接使用正式运行角色检验数据库拒绝，失败语句放在事务中，不触碰任何现有试用库。
    $denials=@(
        'UPDATE auth_login_log SET id=id WHERE false',
        'DELETE FROM business_audit_log WHERE false',
        'TRUNCATE business_audit_log',
        'ALTER TABLE business_audit_log DISABLE TRIGGER ALL',
        'DROP TABLE business_audit_log',
        'UPDATE project_template_version SET version=version WHERE false',
        'DELETE FROM project_record WHERE false',
        'UPDATE activity_registration_submission SET submission_id=submission_id WHERE false',
        'DELETE FROM activity_wechat_binding WHERE false',
        'ALTER ROLE runshang_migrator SUPERUSER'
    )
    foreach($statement in $denials){
        $deniedOutput=(& docker exec $pg psql -U runshang_app -d runshang_release_check -v ON_ERROR_STOP=1 -c ('BEGIN; '+$statement+'; ROLLBACK;') 2>&1|Out-String)
        if($LASTEXITCODE -eq 0 -or $deniedOutput -notmatch 'permission denied|must be owner|must be superuser'){throw '正式运行角色权限拒绝未通过。'}
    }
    Write-Output 'PASS: 实际生产运行角色的10项危险数据库操作全部被拒绝'
    # 密码只经无TTY的标准输入传入，命令行和输出均不出现密码。
    $adminPassword|& docker @prefix run --rm --no-deps -T --entrypoint java migrate '-Dloader.main=com.runshang.ops.deployment.ProductionInitialAdmin' -cp /app/app.jar org.springframework.boot.loader.launch.PropertiesLauncher release-check-admin
    if($LASTEXITCODE -ne 0){throw '正式首次管理员入口失败。'}
    $web=(Invoke-CaseDocker ($prefix+@('ps','-q','web')))-join ''
    $ca=Join-Path $caseRoot 'root.crt'
    for($attempt=0;$attempt -lt 30;$attempt++) {
        & docker cp ($web+':/data/caddy/pki/authorities/local/root.crt') $ca 2>$null
        if($LASTEXITCODE -eq 0){break}
        Start-Sleep -Seconds 1
    }
    if(-not(Test-Path -LiteralPath $ca)){throw '独立TLS根证书未生成。'}
    $env:NODE_EXTRA_CA_CERTS=$ca;$env:RELEASE_LOCAL_ACCEPTANCE='true'
    & node (Join-Path $PSScriptRoot 'check-release-https.cjs') 'https://localhost:18443'
    if($LASTEXITCODE -ne 0){throw '完整栈HTTPS验收失败。'}
    $env:RELEASE_TEST_ADMIN_PASSWORD=$adminPassword
    & node (Join-Path $PSScriptRoot 'check-local-production.cjs') $caseRoot
    if($LASTEXITCODE -ne 0){throw '完整栈真实登录验收失败。'}
    $result=@{status='PASS';environment='ISOLATED_LOCAL';project=$project;schemaVersion=23;separateUnprivilegedMigrationAccount=$true;runtimePermissionDenials=10;initialAdminForcedPasswordChange=$true;httpsCertificateValidated=$true;secureCookies=$true;cloudPrivateBucket='PENDING';publicCertificate='PENDING';productionCapacityAndRecovery='PENDING'}
    $result|ConvertTo-Json|Set-Content -LiteralPath (Join-Path $caseRoot 'result.json') -Encoding utf8
    Write-Output ('PASS: 隔离生产栈及HTTPS实际验收；证据目录 '+$caseRoot)
} finally {
    $env:NODE_EXTRA_CA_CERTS=$previousCa;$env:RELEASE_LOCAL_ACCEPTANCE=$previousLocal
    Remove-Item Env:RELEASE_TEST_ADMIN_PASSWORD -ErrorAction SilentlyContinue
    # 只销毁本次随机项目；保留诊断目录，绝不执行全局prune或处理任何试用数据卷。
    if($project -notmatch '^runshang-release-check-[a-f0-9]{8}$'){throw '清理项目边界无效。'}
    & docker @prefix down --volumes --remove-orphans *> (Join-Path $caseRoot 'cleanup.log')
    if($LASTEXITCODE -ne 0){Write-Warning '本次隔离项目尚未清理，请按记录的项目名检查。'}
    if(Test-Path -LiteralPath $envFile){Remove-Item -LiteralPath $envFile}
}
