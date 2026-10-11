"""监控回归只操作临时目录和模拟服务，禁止通过测试制造真实停机或发送真实邮件。"""

import hashlib
import json
import os
import smtplib
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch

import monitor
import observer


class AlertTests(unittest.TestCase):
    # 验证持续故障、发送失败重试及恢复去重，避免“记录成功”掩盖未送达的告警。
    def test_three_failures_then_retry_until_email_succeeds(self):
        checks = {"service.backend": {"ok": False, "detail": "后端不可用"}}
        alerts = {}
        for now in (100, 160):
            alerts, events = monitor.advance_alerts(alerts, checks, now)
            self.assertEqual(events, [])
        alerts, events = monitor.advance_alerts(alerts, checks, 220)
        self.assertEqual(events[0]["kind"], "ALERT")
        alerts, events = monitor.advance_alerts(alerts, checks, 280)
        self.assertEqual(len(events), 1)
        monitor.acknowledge_events(alerts, events, 280)
        alerts, events = monitor.advance_alerts(alerts, checks, 340)
        self.assertEqual(events, [])
        alerts, events = monitor.advance_alerts(alerts, checks, 280 + 21600)
        self.assertEqual(len(events), 1)

    def test_recovery_is_not_sent_without_an_announced_failure(self):
        checks = {"disk": {"ok": False, "detail": "容量不足", "failures": 1}}
        alerts, events = monitor.advance_alerts({}, checks, 100)
        checks["disk"]["ok"] = True
        _, recovered = monitor.advance_alerts(alerts, checks, 160)
        self.assertEqual(recovered, [])
        monitor.acknowledge_events(alerts, events, 100)
        alerts, recovered = monitor.advance_alerts(alerts, checks, 160)
        self.assertEqual(recovered[0]["kind"], "RECOVERED")
        monitor.acknowledge_events(alerts, recovered, 160)
        _, repeated = monitor.advance_alerts(alerts, checks, 220)
        self.assertEqual(repeated, [])

    def test_maintenance_does_not_erase_existing_alert_state(self):
        old = {"https.available": {"count": 4, "active": True, "notifiedAt": 100}}
        alerts, events = monitor.advance_alerts(old, {}, 160)
        self.assertEqual(alerts, old)
        self.assertEqual(events, [])

    def test_backup_age_detects_missed_job_and_old_copied_archive(self):
        now = 200000
        checks = monitor.backup_checks({"lastSuccessAt": now - 31 * 3600}, {"createdAt": now - 37 * 3600, "copiedAt": now}, now)
        self.assertFalse(checks["backup.last_success"]["ok"])
        self.assertFalse(checks["backup.offsite"]["ok"])

    def test_backup_failure_is_visible_before_age_threshold(self):
        checks = monitor.backup_checks({"lastSuccessAt": 190000, "error": "核验失败"}, {}, 200000)
        self.assertTrue(checks["backup.last_success"]["ok"])
        self.assertFalse(checks["backup.job"]["ok"])

    def test_manual_backup_mode_skips_age_checks_but_keeps_failure_detection(self):
        # 暂停每日任务后，旧恢复点不再触发漏跑告警；手动备份失败仍需被发现。
        checks = monitor.backup_checks({"lastSuccessAt": 1, "error": "核验失败"}, {"createdAt": 1}, 200000, freshness_enabled=False)
        self.assertEqual(set(checks), {"backup.job"})
        self.assertFalse(checks["backup.job"]["ok"])

    @unittest.skipIf(os.name == "nt", "服务器检查使用 Linux fcntl，部署前另在 Linux 完整验证")
    def test_disabled_age_alerts_are_removed_without_erasing_service_alerts(self):
        # 主动停用不冒充故障恢复；只清理备份时效状态，保留维护期间省略的服务故障。
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / "monitoring").mkdir()
            monitor.write_json(root / "monitoring/config.json", {"backup_freshness_enabled": False, "smtp": {"enabled": False}})
            old = {key: {"count": 3, "active": True, "notifiedAt": 100} for key in ("backup.last_success", "backup.offsite", "service.backend")}
            monitor.write_json(root / "monitoring/status.json", {"alerts": old})
            checks = {"backup.job": {"ok": True, "detail": "备份任务正常"}}
            with patch.object(monitor, "recover_backup"), patch.object(monitor, "collect", return_value=(checks, {}, [])), patch.object(monitor, "send_mail") as send, patch("builtins.print"):
                monitor.check(root)
            report = monitor.read_json(root / "monitoring/status.json")
            self.assertNotIn("backup.last_success", report["alerts"])
            self.assertNotIn("backup.offsite", report["alerts"])
            self.assertTrue(report["alerts"]["service.backend"]["active"])
            send.assert_not_called()

    def test_api_only_counts_current_server_errors(self):
        entries = [
            {"logger": "http.log.access.runshang_api", "ts": 200, "status": 500},
            {"logger": "http.log.access.runshang_api", "ts": 200, "status": 401},
            {"logger": "http.log.access.runshang_api", "ts": 50, "status": 503},
            {"logger": "runtime", "ts": 200, "status": 502},
        ]
        self.assertEqual(monitor.api_error_counts("\n".join(map(json.dumps, entries)) + "\nnot-json", 100), (2, 1))

    def test_docker_error_stream_is_collected_without_polluting_json_queries(self):
        # 病毒库更新错误可能只写入容器 stderr；不能漏采，也不能把诊断拼入 docker inspect 的 JSON。
        result = subprocess.CompletedProcess([], 0, stdout="normal\n", stderr="ERROR: update failed\n")
        with patch.object(monitor.subprocess, "run", return_value=result):
            self.assertEqual(monitor.command("docker", "logs", "clamav", merge_stderr=True), "normal\nERROR: update failed\n")
            self.assertEqual(monitor.command("docker", "inspect", "clamav"), "normal\n")

    def test_container_inspection_recovers_after_a_reported_failure(self):
        # Docker 重新可读后必须清除采集故障，不能因正常分支漏写状态而永久保留旧告警。
        containers = [{"Config": {"Labels": {"com.docker.compose.service": name}},
                       "State": {"Status": "running", "Health": {"Status": "healthy"}}} for name in monitor.SERVICES]

        def fake_command(*args, **kwargs):
            if args[1] == "ps":
                return "a" * 64
            if args[1] == "inspect":
                return json.dumps(containers)
            if args[1] == "exec":
                return "Build time: 11 Oct 2026 06:00 +0000"
            if args[1] == "logs":
                return ""
            self.fail("出现未预期的外部命令")

        now = 1791718800
        metrics = {"cpuPercent": 1, "memoryPercent": 30}
        disk = MagicMock(f_bavail=90, f_blocks=100, f_favail=90, f_files=100)
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / "monitoring").mkdir()
            with patch.object(monitor, "host_metrics", return_value=metrics), patch.object(monitor.os, "statvfs", return_value=disk, create=True), patch.object(monitor, "command", side_effect=fake_command), patch.object(monitor, "https_probe", return_value=now + 10 * 86400):
                checks, _, _ = monitor.collect(root, {"host": "example.com", "smtp": {"enabled": False}}, {}, now)
        self.assertTrue(checks["service.inspect"]["ok"])
        old = {"service.inspect": {"count": 3, "active": True, "notifiedAt": now - 60}}
        _, events = monitor.advance_alerts(old, {"service.inspect": checks["service.inspect"]}, now)
        self.assertEqual(events[0]["kind"], "RECOVERED")


class BackupTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        (self.root / "monitoring").mkdir()
        (self.root / "backups").mkdir()

    def archive(self, name, content=b"encrypted-test-data"):
        file = self.root / "backups" / name
        file.write_bytes(content)
        digest = hashlib.sha256(content).hexdigest()
        file.with_name(name + ".sha256").write_text(digest + "  " + name)
        return monitor.backup_metadata(self.root, name)

    def test_rejects_traversal_and_inconsistent_checksum_name(self):
        with self.assertRaises(ValueError):
            monitor.backup_metadata(self.root, "../backup.key")
        name = "runshang_full_20261011T000000_1234abcd.tar.enc"
        self.archive(name)
        (self.root / "backups" / (name + ".sha256")).write_text("a" * 64 + "  another-file")
        with self.assertRaises(ValueError):
            monitor.backup_metadata(self.root, name)

    def test_failed_restore_preserves_last_success_and_old_backup(self):
        old = self.archive("runshang_full_20261010T000000_1234abcd.tar.enc")
        monitor.write_json(self.root / "monitoring/backup-status.json", {"lastSuccessAt": 100, "latest": old})

        def fake_run(args, **kwargs):
            if args[-1] == "backup-full":
                self.archive("runshang_full_20261011T000000_abcd1234.tar.enc")
                return subprocess.CompletedProcess(args, 0)
            raise subprocess.CalledProcessError(1, args)

        with patch.object(monitor.subprocess, "run", side_effect=fake_run), patch.object(monitor.shutil, "disk_usage", return_value=MagicMock(free=10 * 1024**3)):
            with self.assertRaises(subprocess.CalledProcessError):
                monitor.run_backup(self.root)
        status = monitor.read_json(self.root / "monitoring/backup-status.json")
        self.assertEqual(status["lastSuccessAt"], 100)
        self.assertEqual(status["latest"], old)
        self.assertFalse(status["running"])
        self.assertTrue(status["error"])
        self.assertTrue((self.root / "backups" / old["name"]).exists())

    @unittest.skipIf(os.name == "nt", "fcntl 为服务器 Linux 锁，部署前另在 Linux 运行完整用例")
    def test_recovery_only_restarts_recorded_project_containers(self):
        container_id = "a" * 64
        monitor.write_json(self.root / "monitoring/paused-services.json", {"ids": [container_id]})
        monitor.write_json(self.root / "monitoring/backup-status.json", {"running": True, "lastSuccessAt": 100})
        inspected = [{"Config": {"Labels": {"com.docker.compose.project": "runshang-server-trial", "com.docker.compose.service": "backend"}}, "State": {"Running": False}}]
        with patch.object(monitor.subprocess, "run", return_value=MagicMock(returncode=0, stdout=json.dumps(inspected))), patch.object(monitor, "command") as start:
            monitor.recover_backup(self.root)
        start.assert_called_once_with("docker", "start", container_id, timeout=60)
        self.assertFalse((self.root / "monitoring/paused-services.json").exists())
        self.assertFalse(monitor.read_json(self.root / "monitoring/backup-status.json")["running"])

    def test_corrupted_offsite_download_never_acknowledges_success(self):
        metadata = self.archive("runshang_full_20261011T000000_1234abcd.tar.enc")
        config = {"backup_directory": str(self.root / "copies")}

        def corrupt_ssh(config, remote, output=None):
            if output:
                output.write(b"corrupt")

        with patch.object(observer, "ssh", side_effect=corrupt_ssh) as remote:
            with self.assertRaises(ValueError):
                observer.copy_backup(config, metadata)
        self.assertEqual(remote.call_count, 1)
        self.assertFalse((self.root / "copies" / metadata["name"]).exists())
        self.assertEqual(list((self.root / "copies").glob("*.partial")), [])

    def test_shell_characters_in_remote_checksum_are_rejected(self):
        metadata = {"name": "runshang_full_20261011T000000_1234abcd.tar.enc", "sha256": ";" * 64, "bytes": 5}
        with self.assertRaises(ValueError):
            observer.copy_backup({}, metadata)


class MailTests(unittest.TestCase):
    def test_disabled_mail_does_not_connect(self):
        with patch.object(monitor.smtplib, "SMTP_SSL") as connect:
            self.assertEqual(monitor.send_mail(Path("."), {"smtp": {"enabled": False}}, "test", "test"), "UNCONFIGURED")
            connect.assert_not_called()

    def test_authentication_error_is_redacted_and_not_success(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / "monitoring").mkdir()
            password = root / "monitoring/smtp.password"
            password.write_text("fake-application-password")
            os.chmod(password, 0o600)
            config = {"smtp": {"enabled": True, "sender": "sender@example.com", "recipient": "owner@example.com", "username": "sender@example.com", "host": "smtp.example.com", "port": 465, "tls": "ssl"}}
            connection = MagicMock()
            connection.__enter__.return_value = connection
            connection.login.side_effect = smtplib.SMTPAuthenticationError(535, b"secret response")
            with patch.object(monitor.smtplib, "SMTP_SSL", return_value=connection):
                result = monitor.send_mail(root, config, "test", "test")
            self.assertEqual(result, "FAILED")
            connection.send_message.assert_not_called()


if __name__ == "__main__":
    unittest.main()
