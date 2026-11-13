#!/usr/bin/env python3
"""按经审查的增量清单执行定向测试；文件超出范围或字节改变时阻断，不回退到全量测试或空测试。"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]


def validate_scope(working_tree=False):
    """基线固定到上次已验收源码；每个变更文件核对 Git 规范化内容，避免后续改动沿用过期范围。"""
    scope = json.loads((ROOT / 'scripts/ci-test-scope.json').read_text(encoding='utf-8'))
    base = scope['baseline']
    if len(base) != 40 or any(c not in '0123456789abcdef' for c in base):
        raise RuntimeError('定向验证基线无效')
    command = ['git', 'diff', '--name-only', '-z', base]
    if not working_tree:
        command.append('HEAD')
    changed = set(filter(None, subprocess.check_output(command, cwd=ROOT).decode().split('\0')))
    if working_tree:
        changed.update(filter(None, subprocess.check_output(['git', 'ls-files', '--others', '--exclude-standard', '-z'], cwd=ROOT).decode().split('\0')))
    allowed = set(scope['files']) | {'scripts/ci-test-scope.json'}
    if changed - allowed:
        raise RuntimeError('发现未评估影响的文件，请更新测试范围：' + ', '.join(sorted(changed - allowed)))
    for name, expected in scope['files'].items():
        path = ROOT / name
        if not path.is_file() or not path.resolve().is_relative_to(ROOT):
            raise RuntimeError('范围文件不存在或越出源码目录：' + name)
        # 规范化换行使 Windows 工作树与 Linux CI 使用同一份已核对源码，锁文件同样参与。
        actual = hashlib.sha256(path.read_bytes().replace(b'\r\n', b'\n')).hexdigest()
        if actual != expected:
            raise RuntimeError('文件已改变，请重新评估测试范围：' + name)
    return scope


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('mode', choices=['validate', 'impacts', 'unit', 'browser', 'backend'])
    parser.add_argument('--working-tree', action='store_true')
    args = parser.parse_args()
    scope=validate_scope(args.working_tree)
    if args.mode=='impacts':
        # 先通过路径及字节守卫，再按实际受影响模块调度 CI；仅前端修复不重复后端容器回归。
        names=subprocess.check_output(['git','diff','--name-only',scope['baseline'],'HEAD'],cwd=ROOT).decode().splitlines()
        flags={'frontend':any(name.startswith('frontend/') for name in names),'backend':any(name.startswith(('backend/','deploy/','render/')) for name in names)}
        output=''.join(f'{name}={str(value).lower()}\n' for name,value in flags.items())
        if os.environ.get('GITHUB_OUTPUT'):
            with open(os.environ['GITHUB_OUTPUT'],'a',encoding='utf-8') as stream:stream.write(output)
        print(output,end='')
        raise SystemExit(0)
    commands = {
        # 只检查场地工作台、测距摆放、机位和主视觉；共享业务模块不做无关回归。
        'unit': ('frontend', ['pnpm', 'exec', 'vitest', 'run', 'tests/venue-camera.spec.ts', 'tests/venue-measurement.spec.ts', 'tests/blueprint-model.spec.ts', 'tests/venue-layout.spec.ts', 'tests/VenueRenderPanel.spec.ts', '--maxWorkers=1']),
        # 直接调用已锁定的项目CLI，避免Windows的pnpm.cmd把正则中的竖线解释成Shell管道。
        'browser': ('frontend', ['node', 'node_modules/@playwright/test/cli.js', 'test', 'tests/e2e/venue-export.spec.ts', '--grep', '专业工作台|主视觉与命名机位|未完成描图|建模可直接安装窗户|图纸自动生成|只读场地的平面', '--config', 'playwright.release.config.ts', '--workers=1', '--timeout=90000']),
        'backend': ('backend', ['mvn', '--batch-mode', '--no-transfer-progress', '-Dtest=VenueDeepSeekServiceTest,VenueRenderAvailabilityTest,VenueLayoutDocumentTest,VenueVisualAssetServiceTest,VenueDraftTest,VenueRenderClientTest,VenueRenderWorkerTest', 'test']),
    }
    if args.mode == 'validate':
        print('PASS: reviewed source scope')
    else:
        # 渲染输入边界只用标准库检查，不启动Blender或收费GPU；失败即阻断后续构建。
        if args.mode == 'backend':
            subprocess.run([sys.executable,'-m','unittest','test_contract','test_server'],cwd=ROOT/'render/venue',check=True)
        folder, command = commands[args.mode]
        raise SystemExit(subprocess.call(command, cwd=ROOT / folder))
