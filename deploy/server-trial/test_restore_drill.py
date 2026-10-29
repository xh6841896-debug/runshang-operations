"""通过恢复 CLI 验证危险输入在接触业务卷前被拒绝，不依赖脚本内部函数。"""
import hashlib
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest


class RestoreBoundaryTest(unittest.TestCase):
    """从命令行确认生产项目、已有目录和损坏包均不会触发恢复写入。"""
    def invoke(self, root, project='runshang-restore-test', digest=None, destination=None):
        backup = root / 'backup.enc'
        backup.write_bytes(b'Salted__' + b'0' * 24)
        key = root / 'backup.key'
        key.write_text('synthetic-test-key', encoding='utf-8')
        return subprocess.run([sys.executable, str(Path(__file__).with_name('restore-drill.py')),
            '--backup', str(backup), '--key-file', str(key), '--sha256', digest or hashlib.sha256(backup.read_bytes()).hexdigest(),
            '--target', str(destination or root / 'restore'), '--project', project, '--definitions-volume', 'synthetic-readonly-volume'],
            capture_output=True, text=True, encoding='utf-8', errors='replace')

    def test_refuses_production_project(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            result = self.invoke(root, project='runshang-server-trial')
            self.assertEqual(result.returncode, 2)
            self.assertFalse((root / 'restore').exists())

    def test_refuses_existing_directory_without_changing_files(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            destination = root / 'existing'
            destination.mkdir()
            sentinel = destination / 'keep.txt'
            sentinel.write_text('keep', encoding='utf-8')
            result = self.invoke(root, destination=destination)
            self.assertEqual(result.returncode, 2)
            self.assertEqual(sentinel.read_text(encoding='utf-8'), 'keep')

    def test_refuses_corrupt_encrypted_backup(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            result = self.invoke(root, digest='0' * 64)
            self.assertEqual(result.returncode, 2)
            self.assertFalse((root / 'restore').exists())


if __name__ == '__main__':
    unittest.main()
