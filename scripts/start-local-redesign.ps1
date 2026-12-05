# 新版试用先备份旧库，再恢复到独立容器；旧数据、旧容器和原始源码均保留。
[CmdletBinding()]
param([int]$Port=8080,[switch]$PrepareOnly)
$ErrorActionPreference='Stop'
$sourceRoot=Split-Path -Parent $PSScriptRoot
$temporaryRoot=Split-Path -Parent $sourceRoot
$workspaceRoot=Split-Path -Parent $temporaryRoot
# 优先使用当前应用的本机工具，兼容从既有工作区复制出来的试用源码。
$toolsRoot=@(
  (Join-Path $sourceRoot '.tools')
  (Join-Path $temporaryRoot '04_开发代码/.tools')
  (Join-Path $workspaceRoot 'app/.tools')
  (Join-Path $workspaceRoot '04_开发代码/.tools')
) | Where-Object { Test-Path -LiteralPath (Join-Path $_ 'trial/credentials.json') -PathType Leaf } | Select-Object -First 1
if(!$toolsRoot){throw '找不到本机试用配置，请先按本地运行文档准备试用环境'}
$runtimeRoot=Join-Path $temporaryRoot 'local-runtime-4916cb8'
$c=Get-Content -LiteralPath (Join-Path $toolsRoot 'trial/credentials.json') -Raw | ConvertFrom-Json
$oldPg="runshang-trial-pg-$($c.suffix)";$oldRedis="runshang-trial-redis-$($c.suffix)"
$newPg='runshang-4916cb8-pg-local';$newRedis='runshang-4916cb8-redis-local';$database='runshang_4916cb8_ui'
$backupRoot=Join-Path $runtimeRoot 'backups';$marker=Join-Path $runtimeRoot 'database-restored.json';$statePath=Join-Path $runtimeRoot 'state.json'
New-Item -ItemType Directory -Path $runtimeRoot,$backupRoot -Force | Out-Null
Set-Content -LiteralPath (Join-Path $runtimeRoot '.gitignore') -Value '*' -Encoding utf8
# 凭据只由本机配置读取；工具失败输出替换已知敏感值，禁止写入源码或显示密码。
function D([string[]]$a){$o=& docker @a 2>&1;if($LASTEXITCODE -ne 0){$s=$o -join [Environment]::NewLine;foreach($v in @($c.ownerPassword,$c.appPassword,$c.redisPassword,$c.password,$c.mfaKey)){if($v){$s=$s.Replace([string]$v,'[REDACTED]')}};throw $s};return $o}
function Exists([string]$n){return (D -a @('ps','-a','--format','{{.Names}}')) -contains $n}
function WaitPg([string]$n,[string]$db){for($i=0;$i -lt 45;$i++){& docker exec $n pg_isready -U runshang_owner -d $db *> $null;if($LASTEXITCODE -eq 0){return};Start-Sleep -Seconds 1};throw "数据库未就绪：$n"}
function Published([string]$n,[string]$p){$v=D -a @('port',$n,$p)|Select-Object -First 1;if($v -notmatch ':(\d+)$'){throw '无法读取本地容器端口'};return [int]$Matches[1]}
if(!(Exists $oldPg)){throw '旧试用容器缺失，停止以避免备份错误数据'}
$pgImage=(D -a @('inspect','--format','{{.Config.Image}}',$oldPg)|Select-Object -First 1).Trim()
$redisImage=(D -a @('inspect','--format','{{.Config.Image}}',$oldRedis)|Select-Object -First 1).Trim()
D -a @('start',$oldPg,$oldRedis)|Out-Null
WaitPg $oldPg 'runshang_trial'
if(!(Test-Path -LiteralPath $marker)){
  $backup=Join-Path $backupRoot ('before-4916cb8-'+(Get-Date -Format 'yyyyMMdd-HHmmss')+'.dump')
  D -a @('exec','-e',"PGPASSWORD=$($c.ownerPassword)",$oldPg,'pg_dump','-U','runshang_owner','-d','runshang_trial','-Fc','-f','/tmp/runshang-before-4916cb8.dump')|Out-Null
  D -a @('cp',"${oldPg}:/tmp/runshang-before-4916cb8.dump",$backup)|Out-Null
  $hash=(Get-FileHash -LiteralPath $backup -Algorithm SHA256).Hash
  Set-Content -LiteralPath "$backup.sha256" -Value $hash -Encoding ascii
  D -a @('exec',$oldPg,'pg_restore','--list','/tmp/runshang-before-4916cb8.dump')|Out-Null
  Write-Output "旧数据库备份完成：$backup"
  if(!(Exists $newPg)){
    $pgEnv=Join-Path $runtimeRoot 'postgres.env'
    @('POSTGRES_USER=runshang_owner',"POSTGRES_PASSWORD=$($c.ownerPassword)","POSTGRES_DB=$database")|Set-Content -LiteralPath $pgEnv -Encoding utf8
    D -a @('create','--name',$newPg,'--label','runshang.variant=4916cb8-local','--env-file',$pgEnv,'-p','127.0.0.1::5432','-v','runshang_4916cb8_pgdata:/var/lib/postgresql/data',$pgImage)|Out-Null
  }
  D -a @('start',$newPg)|Out-Null;WaitPg $newPg 'postgres'
  # 先前失败的恢复现场保留；只在指定的新库不存在时创建，不清空任何已有库。
  $databaseExists=D -a @('exec',$newPg,'psql','-U','runshang_owner','-d','postgres','-Atc',"SELECT 1 FROM pg_database WHERE datname='$database'")|Select-Object -First 1
  if($databaseExists -ne '1'){D -a @('exec',$newPg,'createdb','-U','runshang_owner','-O','runshang_owner',$database)|Out-Null}
  $tables=D -a @('exec','-e',"PGPASSWORD=$($c.ownerPassword)",$newPg,'psql','-U','runshang_owner','-d',$database,'-Atc',"SELECT count(*) FROM information_schema.tables WHERE table_schema='public'")|Select-Object -First 1
  if([int]$tables -gt 0){throw '新版库有表但无恢复标记，停止保护数据，不清库'}
  $quoted=([string]$c.appPassword).Replace("'","''")
  # 与正式初始化脚本一致，先创建 NOLOGIN 权限模板再恢复包含该角色 ACL 的备份。
  $roleSql=@'
DO $roles$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='runshang_runtime') THEN CREATE ROLE runshang_runtime NOLOGIN; END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='runshang_app') THEN CREATE ROLE runshang_app LOGIN PASSWORD '__APP_PASSWORD__'; END IF;
END $roles$;
GRANT runshang_runtime TO runshang_app;
GRANT CONNECT ON DATABASE __DATABASE__ TO runshang_runtime;
GRANT USAGE ON SCHEMA public TO runshang_runtime;
'@
  $roleSql.Replace('__APP_PASSWORD__',$quoted).Replace('__DATABASE__',$database) | & docker exec -i -e "PGPASSWORD=$($c.ownerPassword)" $newPg psql -v ON_ERROR_STOP=1 -U runshang_owner -d $database *> $null
  if($LASTEXITCODE -ne 0){throw '运行时数据库角色创建失败'}
  D -a @('cp',$backup,"${newPg}:/tmp/runshang-restore.dump")|Out-Null
  D -a @('exec','-e',"PGPASSWORD=$($c.ownerPassword)",$newPg,'pg_restore','--exit-on-error','--no-owner','-U','runshang_owner','-d',$database,'/tmp/runshang-restore.dump')|Out-Null
  # 恢复后才授予未来迁移的默认权限，避免覆盖旧表（尤其只追加审计表）的精确 ACL。
  D -a @('exec',$newPg,'psql','-v','ON_ERROR_STOP=1','-U','runshang_owner','-d',$database,'-c','ALTER DEFAULT PRIVILEGES FOR ROLE runshang_owner IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO runshang_runtime; ALTER DEFAULT PRIVILEGES FOR ROLE runshang_owner IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO runshang_runtime;')|Out-Null
  @{backup=$backup;sha256=$hash;sourceContainer=$oldPg;targetContainer=$newPg;database=$database;restoredAt=(Get-Date).ToString('o')}|ConvertTo-Json|Set-Content -LiteralPath $marker -Encoding utf8
}else{if(!(Exists $newPg)){throw '恢复标记存在但新版容器缺失'};D -a @('start',$newPg)|Out-Null;WaitPg $newPg $database}
# 新版独立缓存不继承旧会话，端口仅发布到回环地址。
if(!(Exists $newRedis)){
  $conf=Join-Path $runtimeRoot 'redis.conf';$rp=([string]$c.redisPassword).Replace('\','\\').Replace('"','\"')
  @('# 本地独立缓存开启认证。','bind 0.0.0.0','protected-mode yes',('requirepass "'+$rp+'"'),'appendonly no','save ""')|Set-Content -LiteralPath $conf -Encoding utf8
  D -a @('create','--name',$newRedis,'--label','runshang.variant=4916cb8-local','-p','127.0.0.1::6379','--mount',"type=bind,source=$conf,target=/usr/local/etc/redis/redis.conf,readonly",$redisImage,'redis-server','/usr/local/etc/redis/redis.conf')|Out-Null
}
D -a @('start',$newRedis)|Out-Null
$pgPort=Published $newPg '5432/tcp';$redisPort=Published $newRedis '6379/tcp'
$state=@{sourceCommit='4916cb880d8cd2ca6e95423b7ee74aac423a54c6';postgresContainer=$newPg;postgresPort=$pgPort;redisContainer=$newRedis;redisPort=$redisPort;database=$database;backendPort=$Port;backupMarker=$marker}
# 重跑只复用本目录且仍存活的 Java 进程；不按端口强行停止其他应用。
if(Test-Path -LiteralPath $statePath){
 $existingState=Get-Content -LiteralPath $statePath -Raw|ConvertFrom-Json
 # 后端复用时保留同一源码目录的前端身份，避免下一步误把自有5173进程当作外部占用。
 if($existingState.frontendPid){
  $existingFrontend=Get-CimInstance Win32_Process -Filter "ProcessId = $($existingState.frontendPid)" -ErrorAction SilentlyContinue
  if($existingFrontend -and ([string]$existingFrontend.CommandLine).Contains((Join-Path $sourceRoot 'frontend'))){$state.frontendPid=$existingState.frontendPid;$state.frontendUrl=$existingState.frontendUrl}
 }
 if($existingState.database -eq $database -and $existingState.backendPort -eq $Port -and $existingState.backendPid){
  $existingProcess=Get-CimInstance Win32_Process -Filter "ProcessId = $($existingState.backendPid)" -ErrorAction SilentlyContinue
  if($existingProcess -and ([string]$existingProcess.CommandLine).Contains((Join-Path $sourceRoot 'backend'))){$state.backendPid=$existingState.backendPid;$state.startedAt=$existingState.startedAt}
 }
}
$state|ConvertTo-Json|Set-Content -LiteralPath $statePath -Encoding utf8
if($PrepareOnly){Write-Output "数据库准备完成；PG=$pgPort；Redis=$redisPort";return}
$listeners=@(Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue|Where-Object LocalPort -eq $Port)
if($listeners.Count -gt 0){
 if($state.backendPid -and $state.backendPid -in $listeners.OwningProcess){
  # 同时构建或浏览器验收时允许短暂繁忙；健康检查失败也不杀死已运行的进程。
  $existingHealth=$null
  for($healthAttempt=0;$healthAttempt -lt 3;$healthAttempt++){
   try{$existingHealth=Invoke-RestMethod -Uri "http://127.0.0.1:$Port/actuator/health" -TimeoutSec 10;if($existingHealth.status -eq 'UP'){break}}catch{}
   Start-Sleep -Seconds 1
  }
  if($existingHealth.status -eq 'UP'){Write-Output "新版后端已运行：http://127.0.0.1:$Port；PID=$($state.backendPid)";return}
 }
 throw "端口 $Port 已占用，不停止已有服务"
}
$javaHome=Join-Path $toolsRoot 'jdk/jdk-21.0.12.1+1'
$maven=Join-Path $toolsRoot 'maven/apache-maven-3.9.16/bin/mvn.cmd'
$repo=Join-Path $toolsRoot 'm2';$oldJava=$env:JAVA_HOME;$oldPath=$env:PATH
try{
  $env:JAVA_HOME=$javaHome;$env:PATH="$(Join-Path $javaHome 'bin');$oldPath"
  Push-Location (Join-Path $sourceRoot 'backend')
  try{& $maven -B -ntp -o "-Dmaven.repo.local=$repo" -DskipTests package;if($LASTEXITCODE -ne 0){throw '离线构建失败，请核对缓存'}}finally{Pop-Location}
}finally{$env:JAVA_HOME=$oldJava;$env:PATH=$oldPath}
$jar=Get-ChildItem -LiteralPath (Join-Path $sourceRoot 'backend/target') -Filter '*.jar'|Sort-Object LastWriteTime -Descending|Select-Object -First 1
if(!$jar){throw '未找到构建后的后端JAR'}
# 恢复原账号后关闭管理员引导；保留原加密密钥，不修改账号密码。
$vars=@{SPRING_PROFILES_ACTIVE='local';APP_PORT=[string]$Port;DB_URL="jdbc:postgresql://127.0.0.1:$pgPort/$database";DB_USERNAME='runshang_app';DB_PASSWORD=[string]$c.appPassword;DB_MIGRATION_USERNAME='runshang_owner';DB_MIGRATION_PASSWORD=[string]$c.ownerPassword;REDIS_HOST='127.0.0.1';REDIS_PORT=[string]$redisPort;REDIS_PASSWORD=[string]$c.redisPassword;APP_BOOTSTRAP_ADMIN_ENABLED='false';APP_MFA_ENCRYPTION_KEY=[string]$c.mfaKey;APP_FILES_ENABLED='false';APP_ALLOWED_ORIGINS='http://127.0.0.1:5173'}
$previous=@{}
try{
 foreach($key in $vars.Keys){$previous[$key]=[Environment]::GetEnvironmentVariable($key,'Process');[Environment]::SetEnvironmentVariable($key,$vars[$key],'Process')}
 $process=Start-Process -FilePath (Join-Path $javaHome 'bin/java.exe') -ArgumentList @('-Dfile.encoding=UTF-8','-jar',('"'+$jar.FullName+'"'),'--app.bootstrap-admin.enabled=false') -WorkingDirectory (Join-Path $sourceRoot 'backend') -WindowStyle Hidden -RedirectStandardOutput (Join-Path $runtimeRoot 'backend.stdout.log') -RedirectStandardError (Join-Path $runtimeRoot 'backend.stderr.log') -PassThru
}finally{foreach($key in $previous.Keys){[Environment]::SetEnvironmentVariable($key,$previous[$key],'Process')}}
$state.backendPid=$process.Id;$state.startedAt=(Get-Date).ToString('o');$state|ConvertTo-Json|Set-Content -LiteralPath $statePath -Encoding utf8
for($i=0;$i -lt 60;$i++){
 if($process.HasExited){throw '后端退出，请脱敏读取本地日志'}
 try{
  $health=Invoke-RestMethod -Uri "http://127.0.0.1:$Port/actuator/health" -TimeoutSec 2
  if($health.status -eq 'UP'){
   $migration=D -a @('exec','-e',"PGPASSWORD=$($c.ownerPassword)",$newPg,'psql','-U','runshang_owner','-d',$database,'-Atc','SELECT version FROM flyway_schema_history WHERE success ORDER BY installed_rank DESC LIMIT 1')
   Write-Output "后端UP：http://127.0.0.1:$Port；Flyway=$migration；PID=$($process.Id)"
   return
  }
 }catch{if($process.HasExited){throw '后端退出，请脱敏读取日志'}}
 Start-Sleep -Seconds 1
}
throw '健康检查超时，保留进程和独立库供排查'
