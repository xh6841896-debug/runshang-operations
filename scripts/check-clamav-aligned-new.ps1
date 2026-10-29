# 此回归结论仅适用于固定amd64镜像及提取库，不能推广到其他GCC版本或新的镜像摘要。
$ErrorActionPreference='Stop'
$codeRoot=Split-Path -Parent $PSScriptRoot
$evidence=Join-Path $codeRoot '.tools/release/cve-2026-95619'
New-Item -ItemType Directory -Force -Path $evidence|Out-Null
$scanner='dhi.io/clamav:1.5-debian13@sha256:1855c439eaf718147e0f464189156254c83e8768f294a8ef32e6099efbdb992c'
$compiler='gcc:14@sha256:9188ac751ca24431dc43dbd142a223c98ea74f01d2858e84d30ba342a0d67844'
$name='runshang-libstdc-check-'+[Guid]::NewGuid().ToString('N').Substring(0,8)
& docker create --name $name $scanner|Out-Null
if($LASTEXITCODE -ne 0){throw '无法读取固定扫描器镜像。'}
try {
    & docker cp ($name+':/lib/x86_64-linux-gnu/libstdc++.so.6.0.33') (Join-Path $evidence 'libstdc++.so.6')
    if($LASTEXITCODE -ne 0){throw '未取得固定镜像的实际运行库。'}
} finally {& docker rm $name|Out-Null}
$libraryHash=(Get-FileHash -LiteralPath (Join-Path $evidence 'libstdc++.so.6')).Hash.ToLowerInvariant()
if($libraryHash -ne 'e1481ca973554f006104559445f1ed17f8fe282ce2afa1c90f63165ed916db73'){throw '运行库已变化，需重新审查CVE适用性。'}
$source=(Join-Path $PSScriptRoot 'check-clamav-aligned-new.cpp').Replace('\','/')
$library=$evidence.Replace('\','/')
# 编译器仅作测试工具，不进入生产镜像；无网络、只读输入，只在临时目录执行上游回归程序。
$output=& docker run --rm --network none --read-only --tmpfs /tmp:rw,exec,nosuid,size=64m --mount "type=bind,source=$library,target=/candidate,readonly" --mount "type=bind,source=$source,target=/check.cpp,readonly" --entrypoint /bin/sh $compiler -c 'g++ -std=c++17 /check.cpp -o /tmp/check && LD_LIBRARY_PATH=/candidate ldd /tmp/check && LD_LIBRARY_PATH=/candidate /tmp/check'
$output|Set-Content -LiteralPath (Join-Path $evidence 'regression.log') -Encoding utf8
if($LASTEXITCODE -ne 0 -or ($output -join "`n") -notmatch 'libstdc\+\+\.so\.6 => /candidate/libstdc\+\+\.so\.6' -or ($output -join "`n") -notmatch '^PASS:|\nPASS:'){throw '实际运行库的上游回归未通过。'}
@{status='PASS';cve='CVE-2026-95619';image=$scanner;librarySha256=$libraryHash;vectors=9;assertions=18;disposition='VALIDATED_NOT_AFFECTED';checkedAt=(Get-Date -Format o)}|ConvertTo-Json|Set-Content -LiteralPath (Join-Path $evidence 'result.json') -Encoding utf8
Write-Output 'PASS: 固定扫描器实际运行库通过18项上游回归；此告警在该版本已证实不适用。'
