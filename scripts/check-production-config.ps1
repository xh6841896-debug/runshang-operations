param([Parameter(Mandatory=$true)][string]$EnvFile)
# 正式发布预检只输出结论，不输出密钥、渲染配置或签名网址；静态通过不能代替云端验收。
$ErrorActionPreference='Stop'
$codeRoot=Split-Path -Parent $PSScriptRoot
$values=@{}
foreach($line in Get-Content -LiteralPath $EnvFile) {
    if($line.Trim() -eq '' -or $line.Trim().StartsWith('#')){continue}
    if($line -notmatch '^([A-Z][A-Z0-9_]*)=(.*)$'){throw '生产环境文件格式无效，请只使用KEY=value格式。'}
    $values[$Matches[1]]=$Matches[2].Trim().Trim('"').Trim("'")
}
$required=@('APP_DOMAIN','ACME_EMAIL','APP_NETWORK_SUBNET','APP_PROXY_IP','APP_BACKEND_IP','POSTGRES_DB','POSTGRES_ADMIN_PASSWORD','DB_MIGRATION_PASSWORD','APP_DB_PASSWORD','REDIS_PASSWORD','APP_MFA_ENCRYPTION_KEY','APP_FILES_STORAGE_APPROVED','APP_FILES_ENDPOINT','APP_FILES_REGION','APP_FILES_BUCKET','APP_FILES_ACCESS_KEY','APP_FILES_SECRET_KEY','APP_FILES_MAX_BYTES','APP_FILES_ALLOWED_EXTENSIONS')
foreach($name in $required) {
    if(-not $values.ContainsKey($name) -or [string]::IsNullOrWhiteSpace($values[$name]) -or $values[$name] -match 'replace-with|example\.com|region\.example'){throw "生产变量未填写：$name"}
}
if($values.APP_DOMAIN -notmatch '^(?=.{1,253}$)[a-zA-Z0-9](?:[a-zA-Z0-9.-]*[a-zA-Z0-9])?\.[a-zA-Z]{2,63}$' -or $values.APP_DOMAIN -match '\.(test|example|invalid|localhost)$'){throw '生产域名必须为真实公网域名。'}
$secrets=@('POSTGRES_ADMIN_PASSWORD','DB_MIGRATION_PASSWORD','APP_DB_PASSWORD','REDIS_PASSWORD')
foreach($name in $secrets){if($values[$name].Length -lt 32){throw "$name 至少需要32个随机字符。"}}
if(@($secrets|ForEach-Object{$values[$_] }|Select-Object -Unique).Count -ne $secrets.Count){throw '数据库各身份和Redis不能复用密码。'}
try{$key=[Convert]::FromBase64String($values.APP_MFA_ENCRYPTION_KEY);if($key.Length -ne 32){throw 'length'}}catch{throw '历史加密兼容密钥必须为32字节Base64值。'}
if($values.APP_FILES_STORAGE_APPROVED -ne 'true'){throw '私有桶策略及发行版须先明确批准。'}
# 可选微信入口启用时不能静默退化为普通报名；关闭时允许凭据留空。
if($values.APP_WECHAT_ENABLED -and $values.APP_WECHAT_ENABLED -notin @('true','false')){throw '微信开关必须为true或false。'}
if($values.APP_WECHAT_ENABLED -eq 'true' -and ($values.APP_WECHAT_APP_ID -notmatch '^wx[a-zA-Z0-9]{16}$' -or [string]::IsNullOrWhiteSpace($values.APP_WECHAT_APP_SECRET))){throw '启用微信时必须配置有效AppID和AppSecret。'}
$endpoint=[Uri]$values.APP_FILES_ENDPOINT
if($endpoint.Scheme -ne 'https' -or $endpoint.UserInfo -or $endpoint.Query -or $endpoint.Fragment -or $endpoint.AbsolutePath -ne '/'){throw '私有存储必须为不含凭据或路径的HTTPS服务根地址。'}
if([long]$values.APP_FILES_MAX_BYTES -le 0 -or [long]$values.APP_FILES_MAX_BYTES -gt 50MB){throw '文件容量上限无效。'}
$allowed=$values.APP_FILES_ALLOWED_EXTENSIONS.Split(',')
if(@($allowed|Where-Object{$_ -notin @('pdf','png','jpg','jpeg','docx','xlsx')}).Count -gt 0){throw '文件策略包含未支持类型。'}
# 固定IPv4边界网络避免DNS选择不同网络导致可信代理失效；此部署模板使用独立/24网段。
if($values.APP_NETWORK_SUBNET -notmatch '^(\d+\.\d+\.\d+)\.0/24$'){throw '当前部署模板需要独立IPv4 /24网段。'}
$prefix=$Matches[1]+'.'
foreach($name in @('APP_PROXY_IP','APP_BACKEND_IP')) {
    $ip=[Net.IPAddress]::Parse($values[$name])
    if($ip.AddressFamily -ne [Net.Sockets.AddressFamily]::InterNetwork -or -not $values[$name].StartsWith($prefix) -or $ip.GetAddressBytes()[3] -in 0,255){throw "$name 不在部署边界网段。"}
}
if($values.APP_PROXY_IP -eq $values.APP_BACKEND_IP){throw '网关和后端地址不能重复。'}
$compose=Join-Path $codeRoot 'deploy/production/compose.yml'
# 将敏感配置留在内存中检查，绝不将完整JSON打印或写入报告。
$rendered=& docker compose --env-file (Resolve-Path -LiteralPath $EnvFile).Path -f $compose config --format json
if($LASTEXITCODE -ne 0){throw '生产Compose解析失败。'}
$config=$rendered|ConvertFrom-Json
foreach($name in @('postgres','redis','clamav','backend','migrate')){if($config.services.$name.ports){throw "$name 不得发布宿主机端口。"}}
if($config.services.backend.environment.DB_USERNAME -ne 'runshang_app' -or $config.services.backend.environment.DB_MIGRATION_PASSWORD){throw '业务服务不得取得迁移权限。'}
if($config.services.backend.environment.SPRING_PROFILES_ACTIVE -ne 'production' -or $config.services.backend.environment.APP_SESSION_COOKIE_SECURE -ne 'true'){throw '正式profile或Cookie配置不合格。'}
Write-Output 'PASS: 生产配置静态预检；实际证书、私有桶、云防火墙和恢复演练仍需目标环境证据。'
