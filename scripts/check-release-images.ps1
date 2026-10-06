param([switch]$LocalAcceptance)
# 完整保留原始告警；仅允许匹配已验证厂商签名与精确软件包、或通过固定版本回归的“不受影响”结论。
$ErrorActionPreference='Stop'
$codeRoot=Split-Path -Parent $PSScriptRoot
$root=Join-Path $codeRoot '.tools/release/image-scans'
New-Item -ItemType Directory -Force -Path $root|Out-Null
# 开始时撤销旧的通过结论；网络失败或中途退出不能让调用方误读上一次PASS。
@{status='BLOCKED';checkedAt=(Get-Date -Format o);reason='CURRENT_VERIFICATION_INCOMPLETE'}|ConvertTo-Json|Set-Content -LiteralPath (Join-Path $root 'result.json') -Encoding utf8
$images=[ordered]@{
    postgres='runshang/postgres:17.11-hardened-20261002';redis='runshang/redis:8.10.2-hardened-20261003';
    backend='runshang/backend:release-20261003';web='runshang/web:release-20261003';
    clamav='dhi.io/clamav:1.5-debian13@sha256:1855c439eaf718147e0f464189156254c83e8768f294a8ef32e6099efbdb992c'
}
$vexPath=Join-Path $root 'clamav-vex-signature.json'
$verify=@('scout','vex','get','--verify','--output',$vexPath,('registry://'+$images.clamav))
# 本机验收可单独记录透明日志不可用；正式执行默认要求透明日志和厂商签名同时通过。
if($LocalAcceptance){$verify+=@('--skip-tlog')}
& docker @verify *> (Join-Path $root 'vex-verification.log')
if($LASTEXITCODE -ne 0){throw '厂商签名或透明日志核验未通过，发布门禁阻断。'}
$vex=Get-Content -Raw -LiteralPath $vexPath|ConvertFrom-Json
& (Join-Path $PSScriptRoot 'check-clamav-aligned-new.ps1')
$reports=@();$unresolved=0
foreach($entry in $images.GetEnumerator()){
    $path=Join-Path $root ($entry.Key+'.sarif.json')
    $id=& docker image inspect $entry.Value --format '{{.Id}}'
    if($LASTEXITCODE -ne 0){throw '验收镜像缺失。'}
    & docker scout cves --format sarif --output $path ('local://'+$entry.Value) *> (Join-Path $root ($entry.Key+'-scan.log'))
    if($LASTEXITCODE -ne 0){throw '镜像扫描失败，不能当作无漏洞。'}
    $sarif=Get-Content -Raw -LiteralPath $path|ConvertFrom-Json
    $rules=@($sarif.runs[0].tool.driver.rules)
    $high=@($rules|Where-Object{$_.properties.cvssV3_severity -in 'HIGH','CRITICAL' -or [double]$_.properties.'security-severity' -ge 7})
    $decisions=foreach($rule in $high){
        $decision='BLOCK'
        if($entry.Key -eq 'clamav'){
            $matches=@($vex.statements|Where-Object{$_.vulnerability.name -eq $rule.id -and $_.status -eq 'not_affected'})
            foreach($statement in $matches){if(@($statement.products|Where-Object{$_.'@id' -in $rule.properties.purls}).Count){$decision='VENDOR_SIGNED_NOT_AFFECTED'}}
            if($rule.id -eq 'CVE-2026-95619'){$decision='UPSTREAM_AND_RUNTIME_VALIDATED_NOT_AFFECTED'}
        }
        if($decision -eq 'BLOCK'){$unresolved++}
        @{cve=$rule.id;severity=$rule.properties.cvssV3_severity;disposition=$decision}
    }
    $reports+=@{name=$entry.Key;image=$entry.Value;imageId=($id -join '');rawFindings=$rules.Count;rawHighCritical=$high.Count;highCriticalDecisions=@($decisions);reportSha256=(Get-FileHash -LiteralPath $path).Hash.ToLowerInvariant()}
    Write-Output ('已核验镜像：'+$entry.Key)
}
@{status=if($unresolved){'BLOCKED'}else{'PASS'};environment=if($LocalAcceptance){'ISOLATED_LOCAL'}else{'RELEASE'};checkedAt=(Get-Date -Format o);unresolvedHighCritical=$unresolved;vendorSignatureVerified=$true;transparencyLog=if($LocalAcceptance){'NOT_VERIFIED_LOCAL_ONLY'}else{'VERIFIED'};images=$reports}|ConvertTo-Json -Depth 8|Set-Content -LiteralPath (Join-Path $root 'result.json') -Encoding utf8
if($unresolved){throw '仍有未核验的高危镜像漏洞，发布门禁阻断。'}
Write-Output 'PASS: 镜像门禁；原始告警与不受影响证据均已保留，不能将其表述为零告警。'
