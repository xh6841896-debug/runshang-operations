#!/usr/bin/env python3
"""从未启动的镜像容器导出最终文件系统，规避分层归档解析阻塞；不读取正式容器、配置或业务卷。"""
import argparse
import hashlib
import json
from pathlib import Path
import re
import shutil
import subprocess
import tarfile
import uuid


def docker(*args):
    result = subprocess.run(['docker', *args], capture_output=True, check=True)
    return result.stdout


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--image-id', required=True)
    parser.add_argument('--output', required=True, type=Path)
    args = parser.parse_args()
    if not re.fullmatch(r'sha256:[a-f0-9]{64}', args.image_id):
        parser.error('必须指定完整且不可变的本机镜像 ID')
    target = args.output.resolve()
    if target.exists():
        parser.error('导出目录必须不存在，拒绝混入旧文件')
    image = json.loads(docker('image', 'inspect', args.image_id))[0]
    if image['Id'] != args.image_id:
        parser.error('镜像身份不符')
    target.mkdir(parents=True)
    archive_path = target / 'rootfs.tar'
    filesystem = target / 'filesystem'
    filesystem.mkdir()
    name = 'runshang-image-audit-' + uuid.uuid4().hex
    docker('create', '--pull=never', '--name', name, '--network', 'none',
        '--label', 'runshang.image-audit=true', args.image_id)
    try:
        # 容器始终不启动；仅导出镜像内容，绝不挂载宿主凭据、已有容器或正式卷。
        docker('export', '--output', str(archive_path), name)
    finally:
        container = json.loads(docker('container', 'inspect', name))[0]
        if container['State']['Running'] or container['Config']['Labels'].get('runshang.image-audit') != 'true':
            raise RuntimeError('导出容器状态或归属改变，拒绝清理')
        docker('rm', '--volumes', name)
    count = 0
    with tarfile.open(archive_path, 'r:') as archive:
        # 扫描所有实体普通文件；不创建设备、管道或符号链接，硬链接指向的实体文件仍会被扫描。
        for member in archive:
            destination = (filesystem / member.name).resolve()
            if not destination.is_relative_to(filesystem):
                raise ValueError('镜像归档路径越界')
            if not member.isfile():
                continue
            destination.parent.mkdir(parents=True, exist_ok=True)
            with archive.extractfile(member) as source, destination.open('xb') as output:
                shutil.copyfileobj(source, output)
            count += 1
    if not count or json.loads(docker('image', 'inspect', args.image_id))[0]['Id'] != args.image_id:
        raise RuntimeError('镜像内容为空或身份改变')
    with archive_path.open('rb') as stream:
        archive_hash = hashlib.file_digest(stream, 'sha256').hexdigest()
    # 原始归档摘要关联最终文件系统与不可变镜像；排除的是镜像声明的数据卷，不是软件包目录。
    proof = {'imageId': args.image_id, 'platform': image['Os'] + '/' + image['Architecture'], 'filesystemSha256': archive_hash,
        'regularFiles': count, 'containerNeverStarted': True,
        'excludedDataVolumes': list((image['Config'].get('Volumes') or {}).keys())}
    (target / 'identity.json').write_text(json.dumps(proof, indent=2), encoding='utf-8')
    print(json.dumps(proof))
