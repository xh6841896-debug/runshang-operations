# 运行已覆盖设计的真实 Vue 前端；仅监听本机，日志与进程信息保存到仓库外运行目录。
[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
$sourceRoot=Split-Path -Parent $PSScriptRoot
$runtimeRoot=Join-Path (Split-Path -Parent $sourceRoot) 'local-runtime-4916cb8'
$statePath=Join-Path $runtimeRoot 'state.json'
$state=Get-Content -LiteralPath $statePath -Raw | ConvertFrom-Json -AsHashtable
$node=Join-Path $env:USERPROFILE '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node.exe'
if(!(Test-Path -LiteralPath $node)){$node=(Get-Command node -ErrorAction Stop).Source}
$vite=Join-Path $sourceRoot 'frontend/node_modules/vite/bin/vite.js'
if(!(Test-Path -LiteralPath $vite)){throw '请先安装 frontend 依赖。'}
$listener=Get-NetTCPConnection -LocalPort 5173 -State Listen -ErrorAction SilentlyContinue
if($listener){if($state.frontendPid -and $listener.OwningProcess -eq $state.frontendPid){Write-Output '前端已在运行：http://127.0.0.1:5173';return};throw '5173端口已占用，不停止已有服务。'}
$process=Start-Process -FilePath $node -ArgumentList @(('"'+$vite+'"'),'--host','127.0.0.1','--port','5173') -WorkingDirectory (Join-Path $sourceRoot 'frontend') -WindowStyle Hidden -RedirectStandardOutput (Join-Path $runtimeRoot 'frontend.stdout.log') -RedirectStandardError (Join-Path $runtimeRoot 'frontend.stderr.log') -PassThru
$state.frontendPid=$process.Id;$state.frontendUrl='http://127.0.0.1:5173';$state|ConvertTo-Json|Set-Content -LiteralPath $statePath -Encoding utf8
Write-Output "前端已启动：http://127.0.0.1:5173；PID=$($process.Id)"
