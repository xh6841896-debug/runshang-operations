#!/usr/bin/env python3
"""审计实际可运行 JAR 的全部公开 Maven 坐标；未知依赖或查询失败一律不能判定通过。"""
import argparse
import hashlib
import io
import json
import os
from pathlib import Path
import shutil
import subprocess
import urllib.request
import zipfile


def fetch(url, body=None):
    # Windows 使用系统 TLS 通道，避免当前网络下 OpenSSL 握手被重置；仍严格验证证书。
    if os.name == 'nt':
        code = "$OutputEncoding=[Console]::OutputEncoding=[Text.UTF8Encoding]::new(); $p=[Console]::In.ReadToEnd()|ConvertFrom-Json; if($null -eq $p.body){$r=Invoke-RestMethod -Uri $p.url -TimeoutSec 45}else{$r=Invoke-RestMethod -Uri $p.url -Method Post -ContentType 'application/json' -Body ($p.body|ConvertTo-Json -Depth 100 -Compress) -TimeoutSec 45}; $r|ConvertTo-Json -Depth 100 -Compress"
        result = subprocess.run([shutil.which('pwsh') or 'powershell.exe','-NoProfile','-NonInteractive','-Command',code], input=json.dumps({'url':url,'body':body}).encode(), capture_output=True, check=True)
        return json.loads(result.stdout.decode('utf-8-sig'))
    request = urllib.request.Request(url, data=None if body is None else json.dumps(body).encode(), headers={'Content-Type':'application/json','User-Agent':'Runshang-Release-Audit'})
    with urllib.request.urlopen(request, timeout=45) as response:
        return json.load(response)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--jar', type=Path, required=True)
    parser.add_argument('--maven-cache', type=Path, required=True)
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    args.output.parent.mkdir(parents=True, exist_ok=True)
    # 先撤销旧结果；中断、缺包或公告接口失败不能留下上次的绿色结论。
    args.output.write_text(json.dumps({'status':'BLOCKED','reason':'AUDIT_INCOMPLETE'}), encoding='utf-8')
    cached = {}
    for path in args.maven_cache.rglob('*.jar'):
        parts = path.relative_to(args.maven_cache).parts
        if len(parts) >= 4:
            cached.setdefault(path.name, set()).add(('.'.join(parts[:-3]), parts[-3], parts[-2]))
    packages, unknown = {}, []
    with zipfile.ZipFile(args.jar) as outer:
        libraries = [name for name in outer.namelist() if name.startswith('BOOT-INF/lib/') and name.endswith('.jar')]
        for name in libraries:
            coordinates = set()
            with zipfile.ZipFile(io.BytesIO(outer.read(name))) as nested:
                # shaded JAR 内可能包含多个清单，逐个查询，不能只取第一个软件包。
                for metadata in nested.namelist():
                    if metadata.startswith('META-INF/maven/') and metadata.endswith('/pom.properties'):
                        properties = dict(line.split('=',1) for line in nested.read(metadata).decode(errors='replace').splitlines() if '=' in line and not line.startswith('#'))
                        if all(key in properties for key in ('groupId','artifactId','version')):
                            coordinates.add(tuple(properties[key] for key in ('groupId','artifactId','version')))
            coordinates = coordinates or cached.get(Path(name).name, set())
            if not coordinates:
                unknown.append(Path(name).name)
            for group, artifact, version in coordinates:
                packages[(group + ':' + artifact, version)] = {'name':group + ':' + artifact,'version':version,'jar':Path(name).name}
    ordered = list(packages.values())
    if not libraries or not ordered:
        raise RuntimeError('未发现可运行 JAR 的依赖，拒绝空审计')
    result = fetch('https://api.osv.dev/v1/querybatch', {'queries':[{'package':{'ecosystem':'Maven','name':p['name']},'version':p['version']} for p in ordered]})
    if len(result['results']) != len(ordered):
        raise RuntimeError('公告查询响应不完整')
    findings = []
    for package, row in zip(ordered, result['results']):
        if row.get('error') or row.get('next_page_token'):
            raise RuntimeError('公告查询未完成，不能忽略分页或错误')
        for advisory in row.get('vulns', []):
            findings.append({'package':package,'id':advisory['id']})
    details = {identifier:fetch('https://api.osv.dev/v1/vulns/' + identifier) for identifier in sorted({f['id'] for f in findings})}
    proof = {'status':'PASS' if not findings and not unknown else 'FAIL','artifactSha256':hashlib.sha256(args.jar.read_bytes()).hexdigest(),'runtimeJarCount':len(libraries),'queriedCoordinates':len(ordered),'unmatchedJars':unknown,'findings':findings,'advisories':details,'packages':ordered,'source':'https://api.osv.dev/v1/querybatch'}
    args.output.write_text(json.dumps(proof, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps({key:proof[key] for key in ('status','runtimeJarCount','queriedCoordinates','unmatchedJars','findings')}, ensure_ascii=False))
    raise SystemExit(0 if proof['status'] == 'PASS' else 1)
