# 用进程退出码模拟各验证阶段失败，确认入口立即中止，不调用真实构建或容器。
$ErrorActionPreference = 'Stop'
$global:verifyRegressionCommands = [Collections.Generic.List[string]]::new()
$global:verifyRegressionFailure = ''
function Invoke-SimulatedCommand([string]$name) {
    $global:verifyRegressionCommands.Add($name)
    $global:LASTEXITCODE = if ($name -eq $global:verifyRegressionFailure) { 7 } else { 0 }
}
function pnpm { Invoke-SimulatedCommand ('pnpm ' + $args[0]) }
function docker { Invoke-SimulatedCommand ('docker ' + $args[0] + ' ' + $args[2]) }
function mvn { Invoke-SimulatedCommand ('mvn ' + $args[0]) }
$stages = @('pnpm typecheck','pnpm test','pnpm build','docker build runshang/postgres:17.11-hardened-20261002','docker build runshang/redis:8.10.2-hardened-20261003','mvn verify')
try {
foreach ($stage in $stages) {
    $global:verifyRegressionFailure = $stage
    $global:verifyRegressionCommands.Clear()
    $failed = $false
    try { & (Join-Path $PSScriptRoot 'verify.ps1') } catch { $failed = $true }
    if (-not $failed -or $global:verifyRegressionCommands[-1] -ne $stage) { throw "验证入口未在失败阶段中止：$stage" }
}
$global:verifyRegressionFailure = ''
$global:verifyRegressionCommands.Clear()
& (Join-Path $PSScriptRoot 'verify.ps1')
if ($global:verifyRegressionCommands.Count -ne $stages.Count) { throw '成功路径未执行全部阶段。' }
Write-Output 'PASS: 六个失败出口及完整成功路径。'

} finally {
    Remove-Variable -Name verifyRegressionCommands,verifyRegressionFailure -Scope Global -ErrorAction SilentlyContinue
}
