# 仅备份本轮专用虚构数据，恢复到新数据库；不读取试用库，密钥及备份不进入共享证据。
$ErrorActionPreference='Stop'
$codeRoot=Split-Path -Parent $PSScriptRoot
$testRoot=Join-Path $codeRoot '.tools/unified-test-20261002'
$evidence=Join-Path $codeRoot 'docs/测试证据-20261002'
$state=Get-Content -Raw (Join-Path $testRoot 'state.json') | ConvertFrom-Json
$pgName=$state.postgres
if ($pgName -notmatch '^runshang-unified-pg-[a-f0-9]{8}$') { throw '目标不是本次验收容器。' }
function Invoke-BackupDocker([string[]] $Arguments) {
    $value=& docker @Arguments
    if ($LASTEXITCODE -ne 0) { throw '独立数据库备份或恢复失败。' }
    return $value
}
$started=Get-Date
Invoke-BackupDocker @('exec',$pgName,'pg_dump','-U','runshang_owner','-Fc','-d','runshang_unified','-f','/tmp/unified.dump') | Out-Null
$dump=Join-Path $testRoot 'backup.dump'
Invoke-BackupDocker @('cp',($pgName+':/tmp/unified.dump'),$dump) | Out-Null
$plain=[IO.File]::ReadAllBytes($dump)
$key=[Security.Cryptography.RandomNumberGenerator]::GetBytes(32)
$nonce=[Security.Cryptography.RandomNumberGenerator]::GetBytes(12)
$cipher=[byte[]]::new($plain.Length);$tag=[byte[]]::new(16)
$aes=[Security.Cryptography.AesGcm]::new($key,16)
try {
    $aes.Encrypt($nonce,$plain,$cipher,$tag)
    [IO.File]::WriteAllBytes((Join-Path $testRoot 'backup.dump.aesgcm'),[byte[]]($nonce+$tag+$cipher))
    [IO.File]::WriteAllBytes((Join-Path $testRoot 'backup-key.bin'),$key)
    # 翻转密文后必须拒绝解密，确认备份认证可检测篡改。
    $tampered=$cipher.Clone();$tampered[0]=$tampered[0] -bxor 1;$tamperRejected=$false
    try {$aes.Decrypt($nonce,$tampered,$tag,[byte[]]::new($plain.Length))} catch {$tamperRejected=$true}
    if (-not $tamperRejected) { throw '备份篡改检测失败。' }
    $restored=[byte[]]::new($plain.Length);$aes.Decrypt($nonce,$cipher,$tag,$restored)
    $decrypted=Join-Path $testRoot 'restore.dump';[IO.File]::WriteAllBytes($decrypted,$restored)
    if ((Get-FileHash $dump).Hash -ne (Get-FileHash $decrypted).Hash) { throw '备份字节校验失败。' }
} finally {$aes.Dispose()}
Invoke-BackupDocker @('exec',$pgName,'createdb','-U','runshang_owner','runshang_unified_restore') | Out-Null
Invoke-BackupDocker @('cp',$decrypted,($pgName+':/tmp/restore.dump')) | Out-Null
$restoreStarted=Get-Date
Invoke-BackupDocker @('exec',$pgName,'pg_restore','--exit-on-error','-U','runshang_owner','-d','runshang_unified_restore','/tmp/restore.dump') | Out-Null
$restoreSeconds=((Get-Date)-$restoreStarted).TotalSeconds
$tables=@(Invoke-BackupDocker @('exec',$pgName,'psql','-U','runshang_owner','-d','runshang_unified','-Atc',"SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename"))
# 对每张表的完整行排序后计算摘要，只保存数量和摘要，避免在证据里公开资料或密码哈希。
$parts=foreach($table in $tables){if($table -notmatch '^[a-z0-9_]+$'){throw '表名不是受控标识。'};"SELECT '$table' AS table_name,count(*) AS rows,md5(coalesce(string_agg(to_jsonb(t)::text,E'\n' ORDER BY to_jsonb(t)::text),'')) AS content_md5 FROM public.$table t"}
$query=$parts -join ' UNION ALL '
$source=@(Invoke-BackupDocker @('exec',$pgName,'psql','-U','runshang_owner','-d','runshang_unified','-Atc',$query))
$target=@(Invoke-BackupDocker @('exec',$pgName,'psql','-U','runshang_owner','-d','runshang_unified_restore','-Atc',$query))
if (@(Compare-Object $source $target).Count -ne 0) { throw '恢复表内容与来源不一致。' }
$source | Set-Content -Encoding utf8 (Join-Path $evidence 'database-restore-manifest.txt')
@{status='PASS';environment='本机独立虚构数据';tableCount=$tables.Count;encryption='AES-256-GCM';tamperRejected=$tamperRejected;dumpSha256=(Get-FileHash $dump).Hash;allTablesEqual=$true;restoreSeconds=[math]::Round($restoreSeconds,3);totalSeconds=[math]::Round(((Get-Date)-$started).TotalSeconds,3);rpo='静止样本快照零差异；生产RPO未验证';objectStorage='未配置，未验证'} | ConvertTo-Json | Set-Content -Encoding utf8 (Join-Path $evidence 'backup-restore-result.json')
Write-Output "PASS 本机加密备份及隔离恢复：$($tables.Count) 张表数量及完整内容摘要一致。"
