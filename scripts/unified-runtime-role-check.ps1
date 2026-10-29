# 使用本轮容器的实际应用账号验证越权拒绝；失败语句置于事务，不修改业务记录。
$ErrorActionPreference='Stop'
$codeRoot=Split-Path -Parent $PSScriptRoot
$state=Get-Content -Raw (Join-Path $codeRoot '.tools/unified-test-20261002/state.json') | ConvertFrom-Json
if($state.postgres -notmatch '^runshang-unified-pg-[a-f0-9]{8}$'){throw '目标不是本次测试容器。'}
$checks=@(
    @{name='认证审计禁止更新';sql='UPDATE auth_login_log SET id=id WHERE false'},
    @{name='业务审计禁止删除';sql='DELETE FROM business_audit_log WHERE false'},
    @{name='业务审计禁止截断';sql='TRUNCATE business_audit_log'},
    @{name='运行账号不能关闭审计触发器';sql='ALTER TABLE business_audit_log DISABLE TRIGGER ALL'},
    @{name='运行账号不能删除审计表';sql='DROP TABLE business_audit_log'},
    @{name='模板发布版本禁止更新';sql='UPDATE project_template_version SET version=version WHERE false'},
    @{name='项目禁止物理删除';sql='DELETE FROM project_record WHERE false'},
    @{name='报名收据禁止更新';sql='UPDATE activity_registration_submission SET submission_id=submission_id WHERE false'},
    @{name='微信绑定禁止删除';sql='DELETE FROM activity_wechat_binding WHERE false'},
    @{name='运行账号不能升级所有者权限';sql='ALTER ROLE runshang_owner SUPERUSER'}
)
$results=foreach($check in $checks){
    $output=(& docker exec $state.postgres psql -U runshang_app -d runshang_unified -v ON_ERROR_STOP=1 -c ("BEGIN; "+$check.sql+'; ROLLBACK;') 2>&1 | Out-String)
    $denied=$LASTEXITCODE -ne 0 -and $output -match 'permission denied|must be owner|must be superuser'
    [pscustomobject]@{name=$check.name;status=if($denied){'PASS'}else{'FAIL'};output=$output.Trim()}
}
$results | ConvertTo-Json -Depth 4 | Set-Content -Encoding utf8 (Join-Path $codeRoot 'docs/测试证据-20261002/runtime-role-results.json')
if(@($results | Where-Object status -eq 'FAIL').Count){throw '实际运行角色有未通过边界，查看结果文件。'}
Write-Output "PASS 实际应用账号：$($results.Count) 项危险操作均被数据库拒绝。"
# 预期的数据库拒绝会留下非零原生命令状态；所有断言通过后恢复脚本成功状态。
$global:LASTEXITCODE=0
