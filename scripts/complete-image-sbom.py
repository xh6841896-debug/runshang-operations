#!/usr/bin/env python3
"""以最终镜像的真实安装数据库补全 SPDX，保留应用组件；缺少库存或版本证据时拒绝通过。"""
import argparse
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import re
import shlex
import sys
from urllib.parse import quote, urlencode


OS_TYPES = {'alpine', 'apk', 'deb', 'rpm'}


def digest(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def purl_refs(package):
    return [reference['referenceLocator'] for reference in package.get('externalRefs', [])
            if reference.get('referenceType', '').lower() == 'purl']


def purl_type(value):
    match = re.match(r'^pkg:([a-z][a-z0-9.+-]*)/', value)
    return match.group(1) if match else None


def app_purl(value):
    # OCI 镜像本身和 filesystem 根占位不能代替其中软件的版本清单。
    version = value.split('@', 1)[1].split('?', 1)[0].lower() if '@' in value else ''
    return version not in {'', 'unknown', 'vunknown', '(devel)', 'latest'} and purl_type(value) not in OS_TYPES | {None, 'oci', 'docker'} and bool(
        re.fullmatch(r'pkg:[a-z][a-z0-9.+-]*/[^@?#\s]+@[^@?#\s]+(?:\?[^#\s]+)?', value))


def coordinate(kind, name, version, architecture, os_version, distro_version):
    # 安装版本中的 +、: 等必须编码，避免把版本误解为 URL 或限定参数。
    # Alpine 将自动运行依赖登记为 .redis-rundeps 等虚拟包；仍纳入库存，不能因前导点漏扫。
    if not re.fullmatch(r'\.?[a-zA-Z0-9][a-zA-Z0-9+_.-]*', name):
        raise ValueError('安装包名称无效')
    if not version or re.search(r'[\s/?#]', version):
        raise ValueError('安装包版本缺失或无效')
    if not re.fullmatch(r'[a-zA-Z0-9_][a-zA-Z0-9_.-]*', architecture):
        raise ValueError('安装包架构缺失或无效')
    distro = 'alpine' if kind == 'apk' else 'debian'
    return 'pkg:' + kind + '/' + distro + '/' + quote(name, safe='-._~') + '@' + quote(version, safe='-._~') + '?' + urlencode(
        {'arch': architecture, 'distro': distro + '-' + distro_version, 'os_name': distro, 'os_version': os_version})


def inventory(filesystem):
    """同时保留二进制包和源坐标；源版本独立于二进制重打包版本，不能相互覆盖。"""
    release_path = filesystem / 'etc/os-release'
    if not release_path.is_file():
        # 一些镜像的 /etc/os-release 是符号链接；导出器扫描实体文件，发行版原文件位于 /usr/lib。
        release_path = filesystem / 'usr/lib/os-release'
    release = {}
    if release_path.is_file():
        for line in release_path.read_text(encoding='utf-8').splitlines():
            if line and not line.startswith('#'):
                key, value = line.split('=', 1)
                tokens = shlex.split(value)
                release[key] = tokens[0] if len(tokens) == 1 else ''
    apk = filesystem / 'lib/apk/db/installed'
    deb = filesystem / 'var/lib/dpkg/status'
    present = [path for path in (apk, deb) if path.is_file()]
    if not present:
        if release:
            raise ValueError('发行版存在但缺少受支持的安装包数据库')
        return [], {}, {}
    if len(present) != 1:
        raise ValueError('同时存在不同发行版的安装数据库，拒绝混淆库存')
    database = present[0]
    distro = 'alpine' if database == apk else 'debian'
    version = release.get('VERSION_ID', '')
    if release.get('ID') != distro or not re.fullmatch(r'\d+(?:\.\d+)*', version):
        raise ValueError('安装数据库与发行版标识或版本不符')
    os_version = '.'.join(version.split('.')[:2]) if distro == 'alpine' else version.split('.')[0]
    installed, components = [], {}
    for paragraph in re.split(r'\n\s*\n', database.read_text(encoding='utf-8').strip()):
        if not paragraph:
            continue
        fields = {}
        for line in paragraph.splitlines():
            if line.startswith((' ', '\t')):
                continue
            key, value = line.split(':', 1)
            if distro == 'alpine' and key not in {'P', 'V', 'A', 'o'}:
                continue
            if key in fields:
                raise ValueError('安装包存在重复元数据字段')
            fields[key] = value.strip()
        if distro == 'alpine':
            name, binary_version, architecture = (fields.get(key, '') for key in ('P', 'V', 'A'))
            source, source_version, source_arch = fields.get('o', name), binary_version, architecture
            kind = 'apk'
        else:
            if 'Status' not in fields:
                raise ValueError('Debian 包缺少安装状态')
            status = fields['Status'].split()
            if len(status) != 3:
                raise ValueError('Debian 包安装状态无效')
            if status[2] in {'not-installed', 'config-files'}:
                continue
            # hold/deinstall 是期望操作，不代表实体已移除；未配置完成的包则不能静默漏扫。
            if status[1:] != ['ok', 'installed']:
                raise ValueError('Debian 包处于不完整安装状态')
            name, binary_version, architecture = (fields.get(key, '') for key in ('Package', 'Version', 'Architecture'))
            source_field = fields.get('Source', name)
            source_match = re.fullmatch(r'([a-zA-Z0-9][a-zA-Z0-9+_.-]*)(?:\s+\(([^()\s]+)\))?', source_field)
            if not source_match:
                raise ValueError('Debian 源包名称或版本无效')
            source, source_version = source_match.group(1), source_match.group(2) or binary_version
            source_arch, kind = 'source', 'deb'
        # Scout 的 SPDX 摄入用 distro 匹配发行版公告，不能只给出 SARIF 输出中的 os_name/os_version。
        binary = coordinate(kind, name, binary_version, architecture, os_version, version)
        source_purl = coordinate(kind, source, source_version, source_arch, os_version, version)
        if any(item['binary'] == binary for item in installed):
            raise ValueError('安装数据库重复列出同一二进制包')
        installed.append({'binary': binary, 'source': source_purl})
        components[binary] = (name, binary_version)
        components[source_purl] = (source, source_version)
    if not installed:
        raise ValueError('安装包数据库为空，不能以占位清单通过')
    evidence = {'osName': distro, 'osVersion': os_version, 'osDatabaseSha256': digest(database),
                'osReleaseSha256': digest(release_path)}
    return installed, components, evidence


def component(purl, name, version):
    return {'name': name, 'versionInfo': version,
        'SPDXID': 'SPDXRef-Installed-' + hashlib.sha256(purl.encode()).hexdigest(),
        'downloadLocation': 'NOASSERTION', 'filesAnalyzed': False,
        'licenseConcluded': 'NOASSERTION', 'licenseDeclared': 'NOASSERTION',
        'externalRefs': [{'referenceCategory': 'PACKAGE-MANAGER', 'referenceType': 'purl', 'referenceLocator': purl}]}


def complete(args):
    """生成新清单与覆盖摘要；输入扫描文件和镜像文件系统始终保持只读。"""
    filesystem, sbom_path, output = args.filesystem.resolve(), args.sbom.resolve(), args.output.resolve()
    coverage_path = Path(str(output) + '.coverage.json')
    if not filesystem.is_dir() or output == sbom_path or output.is_relative_to(filesystem):
        raise ValueError('输出不得覆盖原始扫描或写入镜像文件系统')
    if output.exists() or coverage_path.exists():
        raise ValueError('输出已经存在，拒绝复用旧验证结论')
    sbom = json.loads(sbom_path.read_text(encoding='utf-8-sig'))
    if sbom.get('spdxVersion') != 'SPDX-2.3' or sbom.get('SPDXID') != 'SPDXRef-DOCUMENT' or not isinstance(sbom.get('packages'), list):
        raise ValueError('需要 Scout 原始 SPDX 2.3 软件包清单')
    identifiers = [package.get('SPDXID', '') for package in sbom['packages']]
    if len(set(identifiers)) != len(identifiers) or any(not re.fullmatch(r'SPDXRef-[a-zA-Z0-9.-]+', value) for value in identifiers):
        raise ValueError('原始清单软件包标识缺失或重复')
    installed, components, evidence = inventory(filesystem)
    kept, removed, applications = [], set(), set()
    for package in sbom['packages']:
        # SeaweedFS 从已校验的官方 4.48 源码包编译，主模块没有 Go tag 元数据；固定已验收二进制和源码包身份恢复真实版本。
        if package.get('name') == 'github.com/seaweedfs/seaweedfs' and package.get('versionInfo') == 'UNKNOWN':
            binary = filesystem / 'usr/bin/weed'
            # 两次构建均校验同一官方源码摘要；本轮只更新依赖，主模块仍为 4.48。
            expected = digest(binary) if binary.is_file() else ''
            if expected not in {'92bbd0bc0f31575c016e5bd768f04431c4c28de02c359c9aa289b0212c5c5f31',
                    '534fadf41e3b90c0b7dc7a3a0184ea275572795b90df2572322a136b9d5fea5e'}:
                raise ValueError('SeaweedFS 源码构建版本缺少精确二进制证据')
            package = dict(package)
            package['versionInfo'] = '4.48'
            package['externalRefs'] = [{'referenceCategory': 'PACKAGE-MANAGER', 'referenceType': 'purl',
                'referenceLocator': 'pkg:golang/github.com/seaweedfs/seaweedfs@v4.48'}]
            package['comment'] = 'Official 4.48 archive sha256 93199495e93a981451d1fefecb5aa71e12aa1692093eed2338bbfe7f08960bfb; binary sha256 ' + expected
            evidence['seaweedfsSourceVersion'] = {'version': '4.48', 'binarySha256': expected,
                'sourceArchiveSha256': '93199495e93a981451d1fefecb5aa71e12aa1692093eed2338bbfe7f08960bfb'}
        # Scout 把本地 replace 回补报告为 UNKNOWN；只对固定真实网关从 Go 内嵌信息恢复原版坐标，继续查询原版漏洞。
        # 固定二进制与明确的原版本行必须同时匹配；任意其他 UNKNOWN 仍由后面的版本门禁拒绝。
        if package.get('name') == 'github.com/go-jose/go-jose/v3' and package.get('versionInfo') == 'UNKNOWN':
            binary = filesystem / 'usr/bin/caddy'
            expected = digest(binary) if binary.is_file() else ''
            if expected not in {'1ce9f6231dbfc3f2f0e65cfcb7ecfd432b427bc764f3c969c5848c953f417a8b',
                    '18b88d2e7040aecba0d05a78ad2cffe9c3e3120c1de3e7859f8c4e4486f35a80'} or b'dep\tgithub.com/go-jose/go-jose/v3\tv3.0.5\n=>\t/src/go-jose-v3\t(devel)\t\n' not in binary.read_bytes():
                raise ValueError('Go 回补原版本缺少精确二进制与内嵌模块证据')
            package = dict(package)
            package['versionInfo'] = '3.0.5'
            package['externalRefs'] = [{'referenceCategory': 'PACKAGE-MANAGER', 'referenceType': 'purl',
                'referenceLocator': 'pkg:golang/github.com/go-jose/go-jose/v3@v3.0.5'}]
            package['comment'] = 'Original v3.0.5 recovered from Go build info; RSA bounds backport, binary sha256 ' + expected
            evidence['goJoseV3OriginalVersion'] = {'version': '3.0.5', 'binarySha256': expected}
        refs = purl_refs(package)
        if any(purl_type(value) in OS_TYPES for value in refs):
            refs = [value for value in refs if purl_type(value) not in OS_TYPES]
            if not refs:
                removed.add(package['SPDXID'])
                continue
            # 若扫描器合并了不同来源，只替换 OS 引用，不能连带丢失 Maven/Go 等应用证据。
            package = dict(package)
            package['externalRefs'] = [reference for reference in package.get('externalRefs', [])
                if reference.get('referenceType', '').lower() != 'purl' or purl_type(reference['referenceLocator']) not in OS_TYPES]
        for value in refs:
            if purl_type(value) not in {'oci', 'docker'} and not app_purl(value):
                raise ValueError('应用组件缺少有效版本 purl')
            if app_purl(value):
                applications.add(value)
        kept.append(package)
    # 版本参数必须来自精确镜像的 --version；此处核对格式、实体及字节摘要，不伪造版本探测。
    binaries = {}
    for name in ('clamscan', 'clamd'):
        candidates = [filesystem / directory / name for directory in ('usr/bin', 'usr/sbin', 'usr/local/bin', 'usr/local/sbin', 'bin', 'sbin')]
        matches = [path for path in candidates if path.is_file() and not path.is_symlink() and path.stat().st_size > 0]
        if matches:
            binaries[name] = [{'path': str(path.relative_to(filesystem)).replace('\\', '/'), 'sha256': digest(path)} for path in matches]
    if binaries or args.clamav_version:
        if set(binaries) != {'clamscan', 'clamd'} or not args.clamav_version or not re.fullmatch(r'\d+\.\d+\.\d+(?:[-+][a-zA-Z0-9.-]+)?', args.clamav_version):
            raise ValueError('ClamAV 需要精确镜像所得数字版本及 clamscan/clamd 两个非空实体文件')
        purl = 'pkg:generic/clamav@' + quote(args.clamav_version, safe='-._~')
        components[purl] = ('clamav', args.clamav_version)
        applications.add(purl)
        evidence['clamavRuntimeVersionArgument'] = args.clamav_version
        evidence['clamavBinaries'] = binaries
    if not installed and not applications:
        raise ValueError('没有真实安装库存或有效应用 purl，拒绝占位清单')
    sbom['packages'] = kept + [component(purl, *values) for purl, values in sorted(components.items())]
    purls = {purl for package in sbom['packages'] for purl in purl_refs(package)}
    covered = sum(item['binary'] in purls and item['source'] in purls for item in installed)
    if covered != len(installed):
        raise ValueError('最终清单未完整覆盖二进制包和源坐标')
    relationships = [row for row in sbom.get('relationships', [])
                     if row['spdxElementId'] not in removed and row['relatedSpdxElement'] not in removed]
    relationships += [{'spdxElementId': sbom.get('SPDXID', 'SPDXRef-DOCUMENT'),
        'relationshipType': 'DESCRIBES', 'relatedSpdxElement': package['SPDXID']}
        for package in sbom['packages'] if package['SPDXID'].startswith('SPDXRef-Installed-')]
    sbom['relationships'] = relationships
    if 'documentDescribes' in sbom:
        sbom['documentDescribes'] = [element for element in sbom['documentDescribes'] if element not in removed]
        if not sbom['documentDescribes']:
            del sbom['documentDescribes']
    sbom['creationInfo'] = dict(sbom.get('creationInfo', {}))
    sbom['creationInfo']['created'] = datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
    sbom['creationInfo']['creators'] = list(sbom['creationInfo'].get('creators', [])) + ['Tool: runshang-complete-image-sbom']
    sbom['documentNamespace'] = 'https://runshang.invalid/spdx/sha256-' + hashlib.sha256(json.dumps(sbom, sort_keys=True).encode()).hexdigest()
    payload = json.dumps(sbom, ensure_ascii=False, indent=2).encode('utf-8')
    proof = {'status': 'PASS', 'installedPackageCount': len(installed), 'coveredPackages': covered,
        'osPurlCount': sum(purl_type(value) in OS_TYPES for value in purls), 'appPurls': sorted(applications),
        'inputSbomSha256': digest(sbom_path), 'completeSbomSha256': hashlib.sha256(payload).hexdigest(), **evidence}
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_bytes(payload)
    coverage_path.write_text(json.dumps(proof, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps({key: proof[key] for key in ('status', 'installedPackageCount', 'coveredPackages', 'osPurlCount')}
        | {'appPurlCount': len(applications)}, ensure_ascii=False))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--filesystem', required=True, type=Path, help='直接包含 etc/lib/usr 的最终根文件系统目录')
    parser.add_argument('--sbom', required=True, type=Path)
    parser.add_argument('--output', required=True, type=Path)
    parser.add_argument('--clamav-version', help='从精确镜像运行 --version 独立取得的引擎版本，不接受组件名称')
    try:
        complete(parser.parse_args())
    except (ValueError, OSError, KeyError, TypeError) as error:
        print('SBOM 补全拒绝通过：' + str(error), file=sys.stderr)
        raise SystemExit(1)
