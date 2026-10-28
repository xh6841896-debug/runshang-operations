#!/usr/bin/env python3
"""按经审查的增量清单执行定向测试；文件超出范围或字节改变时阻断，不回退到全量测试或空测试。"""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess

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
    parser.add_argument('mode', choices=['validate', 'unit', 'browser', 'backend'])
    parser.add_argument('--working-tree', action='store_true')
    args = parser.parse_args()
    validate_scope(args.working_tree)
    commands = {
        'unit': ('frontend', ['pnpm', 'exec', 'vitest', 'run', 'tests/Races.spec.ts', 'tests/RaceOutput.spec.ts', 'tests/RaceElementLayout.spec.ts', 'tests/SmartArchive.spec.ts', 'tests/SmartArchiveDialog.spec.ts', 'tests/PrivateDocumentPreview.spec.ts', 'tests/ResourceFilesDialog.spec.ts', 'tests/UploadQueue.spec.ts', 'tests/ArtSelect.spec.ts', '--maxWorkers=2']),
        'browser': ('frontend', ['pnpm', 'exec', 'playwright', 'test', 'tests/e2e/race-history-20261028.spec.ts', 'tests/e2e/art-controls-refinement.spec.ts', '--grep', '整包|2026 原生舞台|私有 PDF|连续列表|归档分区|赛事列表|手风琴|深色下拉', '--config', 'playwright.release.config.ts', '--workers=2']),
        'backend': ('backend', ['mvn', '--batch-mode', '--no-transfer-progress', '-Dtest=Competition2026RulesTest,RaceIntegrationTest,WorkflowOptimizationIntegrationTest#historicalImportPreservesClosedStateAndIsIdempotent+historicalDuplicateDoesNotBypassRevocationAfterScan+historicalSharingUsesOneObjectAndKeepsAuthorizedSource+privateContentRechecksRevocationAndNeverExposesStorageKeys+historicalResourceResolutionIsIdempotentAndFlagsAmbiguousNames', 'verify']),
    }
    if args.mode == 'validate':
        print('PASS: reviewed source scope')
    else:
        folder, command = commands[args.mode]
        raise SystemExit(subprocess.call(command, cwd=ROOT / folder))
