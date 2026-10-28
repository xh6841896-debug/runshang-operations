"""从 CLI 验证镜像安装清单补全与失败边界；全部使用合成文件，不调用 Docker 或扫描服务。"""
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest


class CompleteImageSbomTest(unittest.TestCase):
    """验证实际包清单不会漏扫，且拒绝占位、损坏清单和缺失的 Clam 实体证据。"""

    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.root = Path(self.temporary.name)
        self.filesystem = self.root / 'filesystem'
        self.filesystem.mkdir()
        self.sbom = self.root / 'scout.json'
        self.output = self.root / 'complete.json'
        self.write_sbom()

    def write(self, name, contents):
        path = self.filesystem / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(contents, encoding='utf-8')

    def write_sbom(self, purls=()):
        packages = [{'name': 'filesystem', 'SPDXID': 'SPDXRef-Root'}]
        packages += [{'name': 'component', 'SPDXID': 'SPDXRef-App-' + str(index),
                      'externalRefs': [{'referenceType': 'purl', 'referenceLocator': purl}]}
                     for index, purl in enumerate(purls)]
        self.sbom.write_text(json.dumps({'spdxVersion': 'SPDX-2.3', 'SPDXID': 'SPDXRef-DOCUMENT',
            'packages': packages, 'relationships': []}), encoding='utf-8')

    def invoke(self, *extra, output=None):
        return subprocess.run([sys.executable, str(Path(__file__).with_name('complete-image-sbom.py')),
            '--filesystem', str(self.filesystem), '--sbom', str(self.sbom),
            '--output', str(output or self.output), *extra], capture_output=True, text=True,
            encoding='utf-8', errors='replace')

    def purls(self):
        return {reference['referenceLocator'] for package in json.loads(self.output.read_text())['packages']
                for reference in package.get('externalRefs', []) if reference.get('referenceType') == 'purl'}

    def alpine(self, installed='P:libssl3\nV:3.5.7-r0\nA:x86_64\no:openssl\n'):
        self.write('etc/os-release', 'ID=alpine\nVERSION_ID="3.24.1"\n')
        self.write('lib/apk/db/installed', installed)

    def test_alpine_replaces_invalid_os_purl_and_preserves_maven(self):
        self.alpine()
        app = 'pkg:maven/org.example/service@1.0.0'
        self.write_sbom(['pkg:alpine/libssl3@3.5.7-r0', app])
        original = hashlib.sha256(self.sbom.read_bytes()).hexdigest()
        result = self.invoke()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(self.purls(), {app,
            'pkg:apk/alpine/libssl3@3.5.7-r0?arch=x86_64&distro=alpine-3.24.1&os_name=alpine&os_version=3.24',
            'pkg:apk/alpine/openssl@3.5.7-r0?arch=x86_64&distro=alpine-3.24.1&os_name=alpine&os_version=3.24'})
        self.assertEqual(hashlib.sha256(self.sbom.read_bytes()).hexdigest(), original)
        coverage = json.loads(Path(str(self.output) + '.coverage.json').read_text())
        self.assertEqual(coverage['installedPackageCount'], 1)
        self.assertEqual(coverage['coveredPackages'], 1)
        self.assertEqual(coverage['appPurls'], [app])

    def test_debian_preserves_binary_and_distinct_source_version(self):
        self.write('etc/os-release', 'ID=debian\nVERSION_ID="13"\n')
        self.write('var/lib/dpkg/status', 'Package: libexample1\nStatus: install ok installed\n'
            'Version: 2.1+deb13u1\nArchitecture: amd64\nSource: example (2.0+deb13u2)\n\n'
            'Package: removed\nStatus: deinstall ok config-files\nVersion: 1\nArchitecture: all\n')
        result = self.invoke()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(self.purls(), {
            'pkg:deb/debian/libexample1@2.1%2Bdeb13u1?arch=amd64&distro=debian-13&os_name=debian&os_version=13',
            'pkg:deb/debian/example@2.0%2Bdeb13u2?arch=source&distro=debian-13&os_name=debian&os_version=13'})

    def test_alpine_virtual_runtime_dependency_package_is_included(self):
        # 正式 Redis 镜像含 APK 虚拟运行依赖包；既不能漏扫，也不能把合法的前导点判成坏库存。
        self.alpine('P:.redis-rundeps\nV:20260921.173659\nA:noarch\n')
        result = self.invoke()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('pkg:apk/alpine/.redis-rundeps@20260921.173659?arch=noarch&distro=alpine-3.24.1&os_name=alpine&os_version=3.24', self.purls())

    def test_os_release_entity_is_used_when_etc_symlink_was_not_extracted(self):
        # Docker 导出器不还原符号链接；发行版原文件仍须支持完整库存扫描，避免 Redis 镜像漏扫。
        self.write('usr/lib/os-release', 'ID=debian\nVERSION_ID=13\n')
        self.write('var/lib/dpkg/status', 'Package: redis-server\nStatus: install ok installed\n'
            'Version: 8.10.2\nArchitecture: amd64\n')
        result = self.invoke()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('pkg:deb/debian/redis-server@8.10.2?arch=amd64&distro=debian-13&os_name=debian&os_version=13', self.purls())

    def test_replacing_mixed_os_references_does_not_drop_application(self):
        self.alpine()
        app = 'pkg:maven/org.example/service@1.0.0'
        self.write_sbom([app])
        original = json.loads(self.sbom.read_text())
        original['packages'][1]['externalRefs'].append({'referenceType': 'purl',
            'referenceLocator': 'pkg:alpine/libssl3@3.5.7-r0'})
        self.sbom.write_text(json.dumps(original), encoding='utf-8')
        result = self.invoke()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn(app, self.purls())
        self.assertNotIn('pkg:alpine/libssl3@3.5.7-r0', self.purls())

    def test_debian_held_packages_are_still_installed_inventory(self):
        self.write('etc/os-release', 'ID=debian\nVERSION_ID=13\n')
        self.write('var/lib/dpkg/status', 'Package: held-library\nStatus: hold ok installed\n'
            'Version: 1.2-3\nArchitecture: amd64\n')
        result = self.invoke()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('pkg:deb/debian/held-library@1.2-3?arch=amd64&distro=debian-13&os_name=debian&os_version=13', self.purls())

    def test_debian_partial_installation_is_not_silently_skipped(self):
        self.write('etc/os-release', 'ID=debian\nVERSION_ID=13\n')
        self.write('var/lib/dpkg/status', 'Package: broken-library\nStatus: install ok unpacked\n'
            'Version: 1.2-3\nArchitecture: amd64\n')
        self.write_sbom(['pkg:golang/example.org/gateway@v1.2.3'])
        result = self.invoke()
        self.assertNotEqual(result.returncode, 0)
        self.assertFalse(self.output.exists())

    def test_scratch_requires_a_versioned_application_purl(self):
        self.assertNotEqual(self.invoke().returncode, 0)
        self.assertFalse(self.output.exists())
        self.write_sbom(['pkg:golang/example.org/gateway'])
        self.assertNotEqual(self.invoke().returncode, 0)
        self.write_sbom(['pkg:golang/example.org/gateway@v1.2.3'])
        result = self.invoke()
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_rejects_missing_or_empty_package_database_for_known_distro(self):
        self.write('etc/os-release', 'ID=debian\nVERSION_ID=13\n')
        self.write_sbom(['pkg:golang/example.org/gateway@v1.2.3'])
        self.assertNotEqual(self.invoke().returncode, 0)
        self.write('var/lib/dpkg/status', '')
        self.assertNotEqual(self.invoke().returncode, 0)
        self.assertFalse(self.output.exists())

    def test_rejects_incomplete_installed_package(self):
        self.alpine('P:libssl3\nA:x86_64\no:openssl\n')
        self.assertNotEqual(self.invoke().returncode, 0)
        self.assertFalse(self.output.exists())

    def test_clamav_requires_numeric_version_and_both_real_files(self):
        self.alpine()
        self.assertNotEqual(self.invoke('--clamav-version', 'clamav').returncode, 0)
        self.assertNotEqual(self.invoke('--clamav-version', '1.5.4').returncode, 0)
        self.write('usr/bin/clamscan', 'synthetic scanner executable')
        self.assertNotEqual(self.invoke('--clamav-version', '1.5.4').returncode, 0)
        self.write('usr/sbin/clamd', 'synthetic daemon executable')
        result = self.invoke('--clamav-version', '1.5.4')
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('pkg:generic/clamav@1.5.4', self.purls())

    def test_rejects_clamav_files_without_runtime_version_argument(self):
        self.alpine()
        self.write('usr/bin/clamscan', 'synthetic scanner executable')
        self.write('usr/sbin/clamd', 'synthetic daemon executable')
        self.assertNotEqual(self.invoke().returncode, 0)
        self.assertFalse(self.output.exists())

    def test_refuses_to_overwrite_original_scan(self):
        self.alpine()
        original = self.sbom.read_bytes()
        self.assertNotEqual(self.invoke(output=self.sbom).returncode, 0)
        self.assertEqual(self.sbom.read_bytes(), original)


if __name__ == '__main__':
    unittest.main()
