#!/usr/bin/env python3
"""维护机独立验证公网入口并拉取加密备份；本机离线时不会冒充异地监控仍在运行。"""

import argparse
import hashlib
import json
import re
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

from monitor import BACKUP_NAME, acknowledge_events, advance_alerts, https_probe, read_json, write_json


def ssh(config, remote, output=None):
    # 密钥保持在原受限目录；不关闭主机密钥校验，不把密码放在命令、配置或日志中。
    args = ["ssh", "-i", config["ssh_key"], "-p", str(config.get("ssh_port", 22)),
            "-o", "BatchMode=yes", "-o", "ConnectTimeout=10", config["ssh_user"] + "@" + config["ssh_host"], remote]
    result = subprocess.run(args, stdout=output or subprocess.PIPE, stderr=subprocess.PIPE, timeout=600 if output else 30)
    if result.returncode:
        raise OSError("SSH 访问失败，未更新异地备份成功记录")
    return result.stdout


def copy_backup(config, metadata):
    """只复制加密包和摘要；完整哈希一致后才提交副本成功回执，失败的临时文件不算备份。"""
    name, digest, size = metadata["name"], metadata["sha256"], metadata["bytes"]
    if not BACKUP_NAME.fullmatch(name) or not re.fullmatch(r"[a-f0-9]{64}", digest):
        raise ValueError("服务器备份清单无效")
    destination = Path(config["backup_directory"])
    destination.mkdir(parents=True, exist_ok=True)
    path = destination / name
    if not path.exists():
        if shutil.disk_usage(destination).free < size + 512 * 1024**2:
            raise OSError("维护机磁盘空闲不足")
        temporary = None
        try:
            with tempfile.NamedTemporaryFile("wb", dir=destination, prefix="." + name + ".", suffix=".partial", delete=False) as output:
                temporary = Path(output.name)
                ssh(config, "sudo -n cat -- /opt/runshang-trial/backups/" + name, output)
            if temporary.stat().st_size != size or file_hash(temporary) != digest:
                raise ValueError("异地备份下载校验失败")
            temporary.replace(path)
        finally:
            if temporary:
                temporary.unlink(missing_ok=True)
    if path.stat().st_size != size or file_hash(path) != digest:
        raise ValueError("本机现有备份校验失败，不向服务器回报成功")
    (destination / (name + ".sha256")).write_text(digest + "  " + name + "\n", encoding="ascii")
    ssh(config, "sudo -n python3 /opt/runshang-trial/monitoring/monitor.py record-copy " + name + " " + digest)
    # 本机仅删除本目录中超过十四天的匹配加密包，不触碰恢复密钥或其他文件。
    for old in destination.glob("runshang_full_*.tar.enc"):
        if old != path and not old.is_symlink() and BACKUP_NAME.fullmatch(old.name) and old.stat().st_mtime < time.time() - 14 * 86400:
            old.unlink()
            old.with_name(old.name + ".sha256").unlink(missing_ok=True)
    return {"name": name, "sha256": digest, "verified": True}


def file_hash(path):
    with path.open("rb") as source:
        return hashlib.file_digest(source, "sha256").hexdigest()


def observe(config_path, acknowledge=False):
    config = read_json(config_path)
    state_path = config_path.with_name("observer-status.json")
    previous = read_json(state_path)
    now = time.time()
    if acknowledge:
        if acknowledge != previous.get("notificationId"):
            raise ValueError("通知状态已变化，拒绝确认未发送的告警")
        acknowledge_events(previous["alerts"], previous["events"], now)
        previous["events"] = []
        write_json(state_path, previous)
        print("EMAIL_ACKNOWLEDGED")
        return
    checks, details = {}, {}
    try:
        expiry = https_probe(config["host"])
        checks["public.https"] = {"ok": True, "detail": "维护机公网 HTTPS、登录页、证书及无身份 API 验证通过"}
        checks["public.certificate"] = {"ok": expiry - now > 36 * 3600, "failures": 1, "detail": "公网证书即将到期或正常续期检查"}
    except (OSError, ValueError):
        checks["public.https"] = {"ok": False, "detail": "维护机无法通过公网 HTTPS 验证登录页、后端接口或证书"}
    try:
        status = json.loads(ssh(config, "sudo -n python3 /opt/runshang-trial/monitoring/monitor.py status"))
        checks["monitor.freshness"] = {"ok": now - status.get("checkedAt", 0) < 300, "detail": "服务器监控心跳超过五分钟或正常"}
        metadata = json.loads(ssh(config, "sudo -n python3 /opt/runshang-trial/monitoring/monitor.py latest-backup"))
        details["backup"] = copy_backup(config, metadata)
        checks["offsite.copy"] = {"ok": now - metadata["createdAt"] < 36 * 3600, "detail": "已复制并校验加密备份，检查副本生成时间是否超过 36 小时"}
        details["pendingSetup"] = status.get("pendingSetup", [])
    except (OSError, subprocess.SubprocessError, ValueError, KeyError):
        checks["offsite.copy"] = {"ok": False, "detail": "无法取得服务器监控状态或完成已校验的异地备份复制"}
    # 外部采样频率较低，首次故障即通知；健康时不发信，持续故障六小时提醒一次。
    for check in checks.values():
        check.setdefault("failures", 1)
    alerts, events = advance_alerts(previous.get("alerts", {}), checks, now)
    report = {"checkedAt": now, "checks": checks, "alerts": alerts, "events": events, **details}
    report["notificationId"] = hashlib.sha256(json.dumps([now, events], sort_keys=True).encode()).hexdigest()
    write_json(state_path, report)
    print(json.dumps({"checkedAt": now, "notificationId": report["notificationId"], "shouldNotify": bool(events), "events": events, **details}, ensure_ascii=False))


def main():
    # Windows 默认终端编码可能不是 UTF-8；定时任务需稳定读取中文告警 JSON。
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--config", type=Path, required=True)
    parser.add_argument("--ack-email", metavar="NOTIFICATION_ID")
    args = parser.parse_args()
    observe(args.config, args.ack_email)


if __name__ == "__main__":
    main()
