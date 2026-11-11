# 本机预发布只提供启停、状态和一致性备份；不包含删卷或重置账号等破坏性操作。
param(
    [ValidateSet('Start','Stop','Status','Backup')][string]$Action='Status',
    [Parameter(Mandatory=$true)][string]$RuntimeDirectory
)
$ErrorActionPreference='Stop'
$codeRoot=Split-Path -Parent $PSScriptRoot
$runtime=(Resolve-Path -LiteralPath $RuntimeDirectory).Path
$envFile=Join-Path $runtime '.env'
if(-not(Test-Path -LiteralPath $envFile)){throw '缺少已初始化的本机环境文件。'}
$composeArgs=@('compose','--project-name','runshang-local-staging','--env-file',$envFile,'-f',(Join-Path $codeRoot 'deploy/production/compose.yml'),'-f',(Join-Path $codeRoot 'deploy/local-staging/compose.yml'))
function Invoke-Docker([string[]]$Arguments) {
    & docker @Arguments
    if($LASTEXITCODE -ne 0){throw '本机环境操作失败，请检查 Docker Desktop 与容器状态。'}
}
switch($Action) {
    'Start' {Invoke-Docker ($composeArgs+@('up','-d','--no-build','--wait','--wait-timeout','180'))}
    'Stop' {Invoke-Docker ($composeArgs+@('stop'))}
    'Status' {Invoke-Docker ($composeArgs+@('ps','--all'))}
    'Backup' {
        $values=@{}
        foreach($line in Get-Content -LiteralPath $envFile){if($line -and -not $line.StartsWith('#')){$pair=$line.Split('=',2);$values[$pair[0]]=$pair[1]}}
        $backup=Join-Path $runtime ('backups/'+(Get-Date -Format 'yyyyMMdd-HHmmss'))
        New-Item -ItemType Directory -Path $backup -Force | Out-Null
        # 备份包含解密密钥和管理员资料，目录必须继承运行目录的受限 ACL。
        if((Get-Acl -LiteralPath $runtime).Access | Where-Object { $_.IdentityReference.Value -match 'Everyone|BUILTIN\\Users|Authenticated Users' }){throw '运行目录权限过宽，拒绝生成含密钥的备份。'}
        $running=@(& docker ps --filter 'label=com.docker.compose.project=runshang-local-staging' --format '{{.Label "com.docker.compose.service"}}')
        foreach($required in @('postgres','backend','web','storage')){if($required -notin $running){throw '备份需要数据库、业务和存储服务正在运行。'}}
        $paused=@('web','backend','storage')
        try {
            # 停止写入后分别导出数据库和冷存储，保证文件引用与对象内容处于同一时间边界。
            Invoke-Docker ($composeArgs+@('stop')+$paused)
            $postgres=(& docker @composeArgs ps -q postgres).Trim()
            Invoke-Docker @('exec',$postgres,'pg_dump','-U','runshang_dbadmin','-d',$values.POSTGRES_DB,'-Fc','-f','/tmp/local-staging-backup.dump')
            Invoke-Docker @('cp',($postgres+':/tmp/local-staging-backup.dump'),(Join-Path $backup 'database.dump'))
            Invoke-Docker @('exec',$postgres,'rm','/tmp/local-staging-backup.dump')
            foreach($volume in @('storage_data','caddy_data','caddy_config')) {
                # 镜像摘要来自已验证环境，只挂载本项目具名卷，不读取其他项目数据。
                # CA 私钥目录仅网关 UID 可读，备份以相同身份读取，不给辅助容器额外 DAC 权限。
                $reader=if($volume -eq 'storage_data'){'0'}else{'65532'}
                Invoke-Docker @('run','--rm','--network','none','--cap-drop','ALL','--user',$reader,'--entrypoint','tar','-v',('runshang-local-staging_'+$volume+':/source:ro'),'-v',($backup+':/backup'),$values.STAGING_STORAGE_IMAGE,'-czf',('/backup/'+$volume+'.tar.gz'),'-C','/source','.')
            }
            foreach($name in @('.env','s3.json','cacerts','root.crt','ca-thumbprint.txt','管理员登录.json')){Copy-Item -LiteralPath (Join-Path $runtime $name) -Destination $backup}
            # 容器令牌和后端RAM调用凭证分别保存；存在时一并纳入受限备份，防止恢复后失配。
            foreach($name in @('venue-render.env','venue-render-client.env')){
                $renderSecrets=Join-Path $runtime $name
                if(Test-Path -LiteralPath $renderSecrets){Copy-Item -LiteralPath $renderSecrets -Destination $backup}
            }
            $manifest=@(Get-ChildItem -LiteralPath $backup -File | ForEach-Object{[pscustomobject]@{file=$_.Name;sha256=(Get-FileHash -LiteralPath $_.FullName).Hash.ToLowerInvariant()}})
            $manifest | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $backup 'manifest.json') -Encoding utf8
            Write-Output "PASS: 数据库、私有文件和恢复密钥已备份：$backup"
        } finally {
            # 只恢复本次主动暂停的服务，失败也不把整个预发布环境留在停机状态。
            Invoke-Docker ($composeArgs+@('start')+$paused)
        }
    }
}
