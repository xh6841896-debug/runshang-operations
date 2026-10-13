#!/usr/bin/env python3
"""将正式完整备份恢复到独立 Docker 项目；只开回环 HTTPS，禁止复用正式卷或触发外部发送。"""
import argparse
import hashlib
import io
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tarfile
import time
from urllib.parse import quote


def run(args, **kwargs):
    # Compose 输出可能含业务配置，执行日志只写入私有目录，不回显命令或环境。
    result = subprocess.run(args, capture_output=True, **kwargs)
    with (target / 'execution.log').open('ab') as log:
        log.write(result.stdout or b'')
        log.write(result.stderr or b'')
    if result.returncode:
        raise RuntimeError('演练步骤失败，请检查私有 execution.log；不得将其作为公开报告附件')
    return result.stdout


def safe_extract(data, destination):
    """外层和卷归档均拒绝链接、设备和越界路径，避免恢复备份时写出指定目录。"""
    with tarfile.open(fileobj=io.BytesIO(data)) as archive:
        for member in archive:
            path = (destination / member.name).resolve()
            if not path.is_relative_to(destination.resolve()) or not (member.isfile() or member.isdir()):
                raise ValueError('备份含越界路径或非普通文件')
        archive.extractall(destination, filter='data')


def wait_healthy(services, timeout=600):
    end = time.monotonic() + timeout
    while time.monotonic() < end:
        ids = run(dc + ['ps', '-q', *services]).decode().split()
        if ids:
            # 健康轮询不读取或记录容器环境变量，避免复制不必要的凭据到诊断日志。
            statuses = run(['docker', 'inspect', '--format', '{{.State.Health.Status}}', *ids]).decode().splitlines()
            if len(statuses) == len(services) and all(status == 'healthy' for status in statuses):
                return
        time.sleep(2)
    raise RuntimeError('恢复服务健康检查超时，尚未通过演练')


def https_get(path, credentials=None):
    """严格验证演练 CA；S3 凭据经标准输入传给 curl，不写入参数、公开日志或全局信任库。"""
    command = ['curl', '--silent', '--show-error', '--fail', '--max-time', '45', '--noproxy', '*',
        '--cacert', str(target / 'root.crt'), '--resolve', 'restore.runshang.test:28443:127.0.0.1', '--config', '-']
    if os.name == 'nt':
        # 演练私有 CA 无公共吊销端点；Schannel 仍验证证书链、域名和已有吊销信息。
        command += ['--ssl-revoke-best-effort']
    private_config = b''
    if credentials:
        access, secret, region = credentials
        if any(ord(c) < 32 for c in access + secret) or not re.fullmatch(r'[a-z0-9-]+', region):
            raise ValueError('S3 签名配置格式无效')
        private_config = ('user = ' + json.dumps(access + ':' + secret, ensure_ascii=False) + '\n').encode()
        command += ['--aws-sigv4', 'aws:amz:' + region + ':s3']
    result = subprocess.run(command + ['https://restore.runshang.test:28443' + path], input=private_config, capture_output=True)
    if result.returncode:
        raise RuntimeError('恢复后的 HTTPS 或私有对象读取失败，不能判为通过')
    return result.stdout


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--backup', type=Path, required=True)
    parser.add_argument('--key-file', type=Path, required=True)
    parser.add_argument('--sha256', required=True, help='通过独立可信通道取得的加密包摘要')
    parser.add_argument('--target', type=Path, required=True)
    parser.add_argument('--project', required=True)
    parser.add_argument('--definitions-volume', required=True, help='已有病毒库只读源卷；不修改该卷')
    parser.add_argument('--keytool', default=shutil.which('keytool'), help='维护机 JDK 21 的 keytool 路径')
    args = parser.parse_args()
    if not re.fullmatch(r'runshang-restore-[a-z0-9-]{4,40}', args.project):
        parser.error('演练项目必须使用独立 runshang-restore- 前缀')
    target = args.target.resolve()
    if target.exists():
        parser.error('目标目录必须不存在，拒绝覆盖或重复恢复')
    encrypted = args.backup.read_bytes()
    if hashlib.sha256(encrypted).hexdigest() != args.sha256 or encrypted[:8] != b'Salted__':
        parser.error('加密包摘要或格式不符')
    if not args.keytool or not Path(args.keytool).is_file():
        parser.error('需要维护机 JDK 21 keytool，禁止依赖加固应用镜像内不存在的 Shell')
    if subprocess.check_output(['docker', 'ps', '-aq', '--filter', 'label=com.docker.compose.project=' + args.project]).strip():
        parser.error('项目已有容器，拒绝复用')
    # 密钥只从独立文件读取；PBKDF2/AES 参数与 backup.sh 一致，报告仅保存摘要和数量。
    from cryptography.hazmat.primitives import hashes, padding
    from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes
    from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC
    os.umask(0o077)
    started = time.monotonic()
    target.mkdir(parents=True, mode=0o700)
    secret = args.key_file.read_bytes().splitlines()[0]
    derived = PBKDF2HMAC(algorithm=hashes.SHA256(), length=48, salt=encrypted[8:16], iterations=200000).derive(secret)
    decryptor = Cipher(algorithms.AES(derived[:32]), modes.CBC(derived[32:])).decryptor()
    padded = decryptor.update(encrypted[16:]) + decryptor.finalize()
    unpadder = padding.PKCS7(128).unpadder()
    safe_extract(unpadder.update(padded) + unpadder.finalize(), target)
    expected_files = set()
    for line in (target / 'manifest.sha256').read_text(encoding='utf-8').splitlines():
        digest, name = line.split('  ', 1)
        path = (target / name).resolve()
        if not path.is_relative_to(target) or not path.is_file() or hashlib.sha256(path.read_bytes()).hexdigest() != digest:
            raise ValueError('包内清单校验失败')
        expected_files.add(path)
    if expected_files != {p.resolve() for p in target.rglob('*') if p.is_file() and p.name != 'manifest.sha256'}:
        raise ValueError('包内文件缺失或未被清单覆盖')
    config = target / 'config'
    compose = json.loads(subprocess.check_output(['docker', 'compose', '--env-file', str(config / '.env'), '-f', str(config / 'compose.yml'), 'config', '--format', 'json']))
    compose['name'] = args.project
    # 业务和数据服务只连接封闭网络；网关单独获得主机回环入口所需返程路由，不给后端开放外发。
    compose['networks'] = {'data': {'internal': True, 'ipam': {'config': [{'subnet': '172.31.213.0/24'}]}}, 'edge': {}}
    for name, spec in compose['volumes'].items():
        volume = args.project + '_' + name
        if subprocess.run(['docker', 'volume', 'inspect', volume], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL).returncode == 0:
            raise ValueError('目标卷已经存在，拒绝覆盖')
        spec['name'] = volume
    services = compose['services']
    services.pop('migrate', None)
    for service in services.values():
        service.pop('depends_on', None)
        service.pop('ports', None)
        service.pop('restart', None)
        service['networks'] = {'data': {}}
    backend, web = services['backend'], services['web']
    backend['networks']['data'] = {'ipv4_address': '172.31.213.10'}
    web['networks']['edge'] = {}
    web['networks']['data'] = {'ipv4_address': '172.31.213.11', 'aliases': ['restore.runshang.test']}
    web['ports'] = [{'target': 28443, 'published': '28443', 'host_ip': '127.0.0.1', 'protocol': 'tcp'}]
    environment = backend['environment']
    endpoint = 'https://restore.runshang.test:28443'
    environment.update(APP_ALLOWED_ORIGINS=endpoint, APP_TRUSTED_PROXIES='172.31.213.11', APP_FILES_ENDPOINT=endpoint, APP_REGISTRATION_PUBLIC_BASE_URL=endpoint, APP_WECHAT_ENABLED='false', APP_WECHAT_APP_ID='', APP_WECHAT_APP_SECRET='')
    services['clamav']['environment']['FRESHCLAM_CHECKS'] = '0'
    # 离线演练只启动扫描引擎，病毒库取已有只读副本，不在演练环境下载或发送数据。
    services['clamav']['entrypoint'] = ['clamd']
    services['clamav']['command'] = ['--foreground=true', '--config-file=/etc/clamav/clamd.conf']
    bucket = environment['APP_FILES_BUCKET']
    if not re.fullmatch(r'[a-z0-9-]+', bucket):
        raise ValueError('存储桶名称无效')
    (config / 'DrillCaddyfile').write_text('''# 恢复入口仅用于隔离演练；私有对象仍由 S3 签名授权。
{
 auto_https disable_redirects
}
https://restore.runshang.test:28443 {
 tls internal
 @api path /api/* /actuator/health
 handle @api {
  reverse_proxy 172.31.213.10:8080
 }
 @storage path /''' + bucket + '''/*
 handle @storage {
  reverse_proxy storage:8333
 }
 handle {
  root * /srv
  try_files {path} /index.html
  file_server
 }
}
''', encoding='utf-8')
    for mount in web['volumes']:
        if mount['target'] == '/etc/caddy/Caddyfile':
            mount['source'] = str(config / 'DrillCaddyfile')
    backend['volumes'] = [{'type': 'bind', 'source': str(target / 'cacerts'), 'target': '/run/drill/cacerts', 'read_only': True}]
    environment['JAVA_TOOL_OPTIONS'] = '-XX:MaxRAMPercentage=65 -Dfile.encoding=UTF-8 -Djava.awt.headless=true -Djavax.net.ssl.trustStore=/run/drill/cacerts -Djavax.net.ssl.trustStorePassword=changeit'
    path = target / 'drill-compose.json'
    path.write_text(json.dumps(compose, indent=2), encoding='utf-8')
    # bind 源必须先是普通文件，避免 Docker 在创建尚未启动的后端时把它自动建成目录。
    (target / 'cacerts').touch()
    dc = ['docker', 'compose', '-f', str(path), '-p', args.project]
    run(dc + ['create'])
    helper = services['postgres']['image']
    # 卷恢复前再次检查归属；卷内容先安全解包，再以普通文件复制，拒绝归档链接攻击。
    for name in ['storage_data', 'caddy_data', 'caddy_config']:
        unpacked = target / name
        unpacked.mkdir()
        safe_extract((target / (name + '.tar')).read_bytes(), unpacked)
        volume = args.project + '_' + name
        label = run(['docker','volume','inspect',volume,'--format','{{index .Labels "com.docker.compose.project"}}']).decode().strip()
        if label != args.project:
            raise ValueError('卷归属不符')
        # 用已校验的原卷归档恢复数字 UID，避免 Windows 中转丢失属主导致非 root 存储无法读取。
        run(['docker','run','--rm','--network','none','--user','0','--mount','type=bind,source='+str(target/(name+'.tar'))+',target=/source.tar,readonly','--mount','type=volume,source='+volume+',target=/dest','--entrypoint','sh',helper,'-c','tar -xpf /source.tar -C /dest'])
    run(['docker','run','--rm','--network','none','--user','0','--mount','type=volume,source='+args.definitions_volume+',target=/source,readonly','--mount','type=volume,source='+args.project+'_clamav_data,target=/dest','--entrypoint','sh',helper,'-c','cp -a /source/. /dest/; chmod -R a+rX /dest'])
    run(dc + ['up', '-d', 'postgres', 'redis', 'storage', 'clamav', 'web'])
    # 离线病毒库首次加载在维护机负载下可超过 10 分钟，仍以真实健康检查完成为准。
    wait_healthy(['postgres', 'redis', 'storage', 'clamav'], timeout=1200)
    # 恢复原 ACL，保留审计表不可改写等最小权限约束；空 Redis 刻意失效源系统的旧会话。
    database = services['postgres']['environment']['POSTGRES_DB']
    # 初始化脚本给未来新表的宽泛默认授权会先于 pg_restore 的 ACL 生效；先清除，避免还原时多出写权限。
    run(dc + ['exec','-T','postgres','psql','-U','runshang_dbadmin','-d',database,'-v','ON_ERROR_STOP=1','-c',
        'ALTER DEFAULT PRIVILEGES FOR ROLE runshang_migrator IN SCHEMA public REVOKE ALL ON TABLES FROM runshang_runtime; '
        'ALTER DEFAULT PRIVILEGES FOR ROLE runshang_migrator IN SCHEMA public REVOKE ALL ON SEQUENCES FROM runshang_runtime;'])
    run(dc + ['exec','-T','postgres','pg_restore','--exit-on-error','--single-transaction','--no-owner','-U','runshang_dbadmin','--role=runshang_migrator','-d',database], input=(target/'database.dump').read_bytes())
    web_id = run(dc + ['ps','-q','web']).decode().strip()
    for attempt in range(30):
        result = subprocess.run(['docker','cp',web_id+':/data/caddy/pki/authorities/local/root.crt',str(target/'root.crt')], capture_output=True)
        if result.returncode == 0:
            break
        time.sleep(1)
    else:
        raise RuntimeError('演练 CA 未生成')
    # 加固应用镜像没有 Shell；复制其原始信任库，在维护机添加演练 CA，始终保留 TLS 校验。
    settings = subprocess.check_output(['docker','run','--rm','--network','none','--entrypoint','java',backend['image'],'-XshowSettings:properties','-version'], stderr=subprocess.STDOUT).decode()
    java_home = re.search(r'^\s*java.home = (/[-a-zA-Z0-9_./]+)\s*$', settings, re.MULTILINE).group(1)
    backend_id = run(dc + ['ps','-a','-q','backend']).decode().strip()
    run(['docker','cp','-L',backend_id+':'+java_home+'/lib/security/cacerts',str(target/'cacerts')])
    run([args.keytool,'-importcert','-noprompt','-alias','runshang-restore','-file',str(target/'root.crt'),'-keystore',str(target/'cacerts'),'-storepass','changeit'])
    run(dc + ['up','-d','backend'])
    wait_healthy(['backend'])
    if json.loads(https_get('/actuator/health')).get('status') != 'UP':
        raise RuntimeError('恢复后的 HTTPS 应用健康检查未通过')
    summary = run(dc + ['exec','-T','postgres','psql','-U','runshang_dbadmin','-d',database,'-At','-c',"SELECT (SELECT version FROM flyway_schema_history WHERE success ORDER BY installed_rank DESC LIMIT 1), (SELECT count(*) FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE');"]).decode().strip()
    acl = run(dc + ['exec','-T','postgres','psql','-U','runshang_dbadmin','-d',database,'-At','-c',"SELECT bool_and(has_table_privilege('runshang_app', t, 'SELECT') AND has_table_privilege('runshang_app', t, 'INSERT') AND NOT has_table_privilege('runshang_app', t, 'UPDATE') AND NOT has_table_privilege('runshang_app', t, 'DELETE') AND NOT has_table_privilege('runshang_app', t, 'TRUNCATE')) FROM unnest(ARRAY['auth_login_log','business_audit_log']) t;"]).decode().strip()
    if acl != 't':
        raise RuntimeError('恢复后审计权限边界发生变化')
    # 通过恢复后的 S3 服务逐个读取数据库引用的对象，比对解密后字节，而非仅检查卷归档存在。
    tables = run(dc + ['exec','-T','postgres','psql','-U','runshang_dbadmin','-d',database,'-At','-c',"SELECT table_name FROM information_schema.tables WHERE table_schema='public';"]).decode().splitlines()
    stores = [name for name in ['material_file_version','resource_file_version','race_background'] if name in tables]
    query = ' UNION ALL '.join('SELECT object_key,sha256,size_bytes FROM ' + name for name in stores)
    objects = json.loads(run(dc + ['exec','-T','postgres','psql','-U','runshang_dbadmin','-d',database,'-At','-c',"SELECT COALESCE(json_agg(o),'[]'::json) FROM (" + query + ') o;']))
    verified_bytes = 0
    for item in objects:
        data = https_get('/' + bucket + '/' + quote(item['object_key'], safe='/'),
            (environment['APP_FILES_ACCESS_KEY'], environment['APP_FILES_SECRET_KEY'], environment['APP_FILES_REGION']))
        if len(data) != item['size_bytes'] or hashlib.sha256(data).hexdigest() != item['sha256']:
            raise RuntimeError('恢复后的私有对象与数据库摘要不一致')
        verified_bytes += len(data)
    proof = {'status':'PASS','backupSha256':args.sha256,'project':args.project,'destination':'LOCAL_DOCKER_DESKTOP','dataNetworkInternal':True,'backendHasNoOutboundNetwork':True,'loopbackHttpsOnly':True,'externalBusinessSendingDisabled':True,'sourceSessionsInvalidated':True,'httpsHealth':'UP','auditAppendOnlyPrivileges':True,'verifiedStoredObjects':len(objects),'verifiedStoredBytes':verified_bytes,'databaseVersionAndTableCount':summary,'restoredVolumes':['storage_data','caddy_data','caddy_config'],'seconds':round(time.monotonic()-started,2)}
    (target/'restore-result.json').write_text(json.dumps(proof, indent=2), encoding='utf-8')
    print(json.dumps(proof), flush=True)
