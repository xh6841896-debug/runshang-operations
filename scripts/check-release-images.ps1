param(
    [Parameter(Mandatory)][string]$ImageManifest,
    [string]$OutputDirectory = '.tools/release/image-scans',
    [string]$PythonExecutable = 'python',
    [string]$ScoutExecutable = 'docker'
)
# 从当前发布清单扫描实际镜像，禁止沿用过期的固定标签、漏扫存储或调用不存在的验收脚本。
$ErrorActionPreference = 'Stop'
# 默认调用 Docker 自带的 Scout 插件，也允许指定独立且已校验的 Scout 二进制。
# 条件表达式会展开单项数组，显式保留数组类型，确保原生进程收到 scout 子命令。
[string[]]$scoutPrefix = if ($ScoutExecutable -eq 'docker') { @('scout') } else { @() }
New-Item -ItemType Directory -Force -Path $OutputDirectory | Out-Null
$resultPath = Join-Path $OutputDirectory 'result.json'
@{status='BLOCKED';checkedAt=(Get-Date -Format o);reason='CURRENT_VERIFICATION_INCOMPLETE'} |
    ConvertTo-Json | Set-Content -LiteralPath $resultPath -Encoding utf8
$manifest = Get-Content -LiteralPath $ImageManifest -Raw | ConvertFrom-Json
$required = @('postgres','redis','storage','backend','web','clamav')
if ((@($manifest.images.PSObject.Properties.Name | Sort-Object) -join ',') -ne (($required | Sort-Object) -join ',')) {
    throw '正式清单必须完整包含数据库、缓存、存储、后端、网关和扫描器六个镜像。'
}
# Scanner 的 musl 修复版本可能晚于发行商数据库；仅用当次官方记录和精确已签名补丁字节纠正这一条告警。
$alpineSecurityUrl = 'https://secdb.alpinelinux.org/v3.24/main.json'
$alpineSecurityPath = Join-Path $OutputDirectory 'alpine-v3.24-main-secdb.json'
Invoke-WebRequest -Uri $alpineSecurityUrl -OutFile $alpineSecurityPath -UseBasicParsing -TimeoutSec 45
$alpineSecurity = Get-Content -LiteralPath $alpineSecurityPath -Raw | ConvertFrom-Json
if ($alpineSecurity.distroversion -ne 'v3.24' -or $alpineSecurity.reponame -ne 'main') { throw '发行商安全数据库范围不符。' }
$muslSecurity = @($alpineSecurity.packages | Where-Object { $_.pkg.name -eq 'musl' })
$vendorMuslFixed = $muslSecurity.Count -eq 1 -and 'CVE-2026-107891' -in $muslSecurity[0].pkg.secfixes.'1.2.6-r3'
$reports = @()
$unresolved = 0
foreach ($name in $required) {
    $entry = $manifest.images.$name
    if ($entry.id -notmatch '^sha256:[a-f0-9]{64}$') { throw '发布镜像 ID 格式无效。' }
    $actual = & docker image inspect $entry.tag --format '{{.Id}}'
    if ($LASTEXITCODE -ne 0 -or $actual -ne $entry.id) { throw '本机镜像与正式清单不符，拒绝替代审计。' }
    $sarifPath = Join-Path $OutputDirectory ($name + '.sarif.json')
    $rawSbomPath = Join-Path $OutputDirectory ($name + '.raw-sbom.json')
    $sbomPath = Join-Path $OutputDirectory ($name + '.sbom.json')
    # 从精确镜像的最终文件系统扫描，避免归档解析挂起，也不把已移除的历史层软件当成运行软件。
    $exportPath = Join-Path $OutputDirectory ($name + '-filesystem-' + [Guid]::NewGuid().ToString('N'))
    & $PythonExecutable (Join-Path $PSScriptRoot 'export-image-filesystem.py') --image-id $entry.id --output $exportPath *> (Join-Path $OutputDirectory ($name + '-export.log'))
    if ($LASTEXITCODE -ne 0) { throw '精确镜像导出失败，门禁保持阻断。' }
    $filesystem = Join-Path $exportPath 'filesystem'
    & $ScoutExecutable @scoutPrefix sbom --format spdx --output $rawSbomPath ('fs://' + $filesystem) *> (Join-Path $OutputDirectory ($name + '-sbom.log'))
    if ($LASTEXITCODE -ne 0) { throw 'SBOM 生成失败，不能记为零漏洞。' }
    # Scout 的目录模式会漏掉 Debian 包或生成非标准 Alpine purl；按实体安装数据库补齐并强制核对覆盖。
    $engineArguments = @()
    if ($name -eq 'clamav') {
        $version = & docker run --rm --network none --entrypoint clamscan $entry.id --version
        if ($LASTEXITCODE -ne 0 -or $version -notmatch 'ClamAV ([0-9]+\.[0-9]+\.[0-9]+)') { throw '无法验证实际扫描器版本。' }
        $engineArguments = @('--clamav-version', $Matches[1])
    }
    & $PythonExecutable (Join-Path $PSScriptRoot 'complete-image-sbom.py') --filesystem $filesystem --sbom $rawSbomPath --output $sbomPath @engineArguments *> (Join-Path $OutputDirectory ($name + '-coverage.log'))
    if ($LASTEXITCODE -ne 0) { throw '实际安装包或引擎未被完整覆盖，禁止采用零告警结果。' }
    & $ScoutExecutable @scoutPrefix cves --format sarif --output $sarifPath ('sbom://' + $sbomPath) *> (Join-Path $OutputDirectory ($name + '-scan.log'))
    if ($LASTEXITCODE -ne 0) { throw '镜像漏洞查询失败，门禁保持阻断。' }
    $sbom = Get-Content -LiteralPath $sbomPath -Raw | ConvertFrom-Json
    $sarif = Get-Content -LiteralPath $sarifPath -Raw | ConvertFrom-Json
    if (@($sbom.packages).Count -eq 0 -or @($sarif.runs).Count -ne 1) { throw '扫描证据为空或格式不完整。' }
    $rules = @($sarif.runs[0].tool.driver.rules)
    $high = @($rules | Where-Object {
        $_.properties.cvssV3_severity -in 'HIGH','CRITICAL' -or
        $_.properties.cvssV4_severity -in 'HIGH','CRITICAL' -or
        [double]$_.properties.'security-severity' -ge 7
    })
    # 只有签名和透明日志均通过、且覆盖每个精确软件包的 VEX 才能消除阻断，原始告警始终保留。
    $vex = $null
    if ($name -eq 'clamav' -and $entry.tag -like 'dhi.io/*' -and $high.Count -gt 0) {
        $vexPath = Join-Path $OutputDirectory 'clamav-vex.json'
        & $ScoutExecutable @scoutPrefix vex get --verify --output $vexPath ('registry://' + $entry.tag + '@' + $entry.id) *> (Join-Path $OutputDirectory 'clamav-vex-verification.log')
        if ($LASTEXITCODE -eq 0) { $vex = Get-Content -LiteralPath $vexPath -Raw | ConvertFrom-Json }
    }
    # 本项目真实编译并完成边界测试的同 ABI 库回补：同时固定源补丁和实际库字节，绝不改包版本消警。
    $libraryPath = Join-Path $filesystem 'usr/lib/libxml2.so.2.13.9'
    $patchPath = Join-Path $PSScriptRoot '../deploy/server-trial/libxml2-patch/CVE-2026-86140.patch'
    $verifiedBackport = (Test-Path -LiteralPath $libraryPath -PathType Leaf) -and
        (Get-FileHash -LiteralPath $libraryPath).Hash.ToLowerInvariant() -eq '596a325cc288fee2e1ccb1262d45746abebe80298ab9ffca192e8a2cbcd0f895' -and
        (Get-FileHash -LiteralPath $patchPath).Hash.ToLowerInvariant() -eq '5e51f8dcadfe3294a15d9e8644d61e8d92bd5b9e72c10cf13ef010eccfbfa4df'
    # v3 无官方修复版；只认可原复现验证或本轮重新通过五包测试的精确二进制，版本与原始告警保留。
    $caddyPath = Join-Path $filesystem 'usr/bin/caddy'
    $josePatchPath = Join-Path $PSScriptRoot '../deploy/server-trial/go-jose-v3-patch/CVE-2026-116587.patch'
    $verifiedJoseBackport = $name -eq 'web' -and (Test-Path -LiteralPath $caddyPath -PathType Leaf) -and
        (Test-Path -LiteralPath $josePatchPath -PathType Leaf) -and
        (Get-FileHash -LiteralPath $caddyPath).Hash.ToLowerInvariant() -in @('1ce9f6231dbfc3f2f0e65cfcb7ecfd432b427bc764f3c969c5848c953f417a8b','18b88d2e7040aecba0d05a78ad2cffe9c3e3120c1de3e7859f8c4e4486f35a80') -and
        (Get-FileHash -LiteralPath $josePatchPath).Hash.ToLowerInvariant() -eq '51e3634b0977d8b5db214cb6619b2cea62160945784bb8e22778ef9d7af3e0c0'
    # 此摘要来自官方 musl-1.2.6-r3.apk 的实体库；只改库存版本、不同架构或不同库字节均不能放行。
    $muslPath = Join-Path $filesystem 'lib/ld-musl-x86_64.so.1'
    $verifiedMuslPatch = $vendorMuslFixed -and (Test-Path -LiteralPath $muslPath -PathType Leaf) -and
        (Get-FileHash -LiteralPath $muslPath).Hash.ToLowerInvariant() -eq '095b047c631447e4fa50401fa7ffce01f678587040d65ba18c574981dc630de5'
    $decisions = @()
    foreach ($rule in $high) {
        $remaining = @($rule.properties.purls)
        if ($null -ne $vex) {
            $covered = @($vex.statements | Where-Object { $_.vulnerability.name -eq $rule.id -and $_.status -eq 'not_affected' } |
                ForEach-Object { $_.products } | ForEach-Object { $_.'@id' })
            $remaining = @($remaining | Where-Object { $_ -notin $covered })
        }
        $patchedPurls = @($rule.properties.purls | Where-Object { $_ -match '^pkg:apk/alpine/libxml2@2\.13\.9-r2(?:\?|$)' })
        $patchedJosePurls = @($rule.properties.purls | Where-Object { $_ -match '^pkg:golang/github\.com/go-jose/go-jose/v3@v?3\.0\.5(?:\?|$)' })
        $patchedMuslPurls = @($rule.properties.purls | Where-Object { $_ -match '^pkg:apk/alpine/musl@1\.2\.6-r3\?(?:[^#]*&)?distro=alpine-3\.24(?:\.[0-9]+)?(?:&|$)' })
        $decision = if ($verifiedBackport -and $rule.id -eq 'CVE-2026-86140' -and $patchedPurls.Count -gt 0 -and $patchedPurls.Count -eq @($rule.properties.purls).Count) {
            'VERIFIED_BINARY_BACKPORT'
        } elseif ($verifiedJoseBackport -and $rule.id -eq 'CVE-2026-116587' -and $patchedJosePurls.Count -gt 0 -and $patchedJosePurls.Count -eq @($rule.properties.purls).Count) {
            'VERIFIED_BINARY_BACKPORT'
        } elseif ($verifiedMuslPatch -and $rule.id -eq 'CVE-2026-107891' -and $patchedMuslPurls.Count -gt 0 -and $patchedMuslPurls.Count -eq @($rule.properties.purls).Count) {
            'VENDOR_FIXED_EXACT_BINARY'
        } elseif ($null -ne $vex -and @($rule.properties.purls).Count -gt 0 -and $remaining.Count -eq 0) { 'VENDOR_VERIFIED_NOT_AFFECTED' } else { 'BLOCK' }
        if ($decision -eq 'BLOCK') { $unresolved++ }
        $decisions += @{cve=$rule.id;severity=$rule.properties.cvssV3_severity;disposition=$decision}
    }
    # 防止扫描期间被其他发布任务移动标签而混淆产物身份。
    $after = & docker image inspect $entry.tag --format '{{.Id}}'
    if ($LASTEXITCODE -ne 0 -or $after -ne $entry.id) { throw '扫描期间镜像发生变化。' }
    $identity = Get-Content -LiteralPath (Join-Path $exportPath 'identity.json') -Raw | ConvertFrom-Json
    $reports += @{name=$name;image=$entry.tag;imageId=$entry.id;platform=$identity.platform;filesystemSha256=$identity.filesystemSha256;packages=@($sbom.packages).Count;rawFindings=$rules.Count;rawHighCritical=$high.Count;highCriticalDecisions=$decisions;sbomSha256=(Get-FileHash -LiteralPath $sbomPath).Hash.ToLowerInvariant();reportSha256=(Get-FileHash -LiteralPath $sarifPath).Hash.ToLowerInvariant()}
    Write-Output ('已扫描正式镜像：' + $name)
}
@{status=if($unresolved){'BLOCKED'}else{'PASS'};checkedAt=(Get-Date -Format o);unresolvedHighCritical=$unresolved;images=$reports;vendorSecurityDatabase=@{url=$alpineSecurityUrl;sha256=(Get-FileHash -LiteralPath $alpineSecurityPath).Hash.ToLowerInvariant()}} |
    ConvertTo-Json -Depth 10 | Set-Content -LiteralPath $resultPath -Encoding utf8
if ($unresolved) { throw '仍有未完成处置的高危告警，正式镜像门禁阻断；原始证据已保存。' }
Write-Output 'PASS: 六个正式镜像均已完成审计。'
