#!/usr/bin/env python3
"""服务器监控与备份入口：只采集运行指标，不读取业务记录或在日志中输出凭据。"""

import argparse
import datetime as dt
import json
import os
import re
import shutil
import smtplib
import socket
import ssl
import subprocess
import tempfile
import time
import urllib.request
from email.message import EmailMessage
from pathlib import Path

UTC = dt.timezone.utc
BACKUP_NAME = re.compile(r"runshang_full_[0-9]{8}T[0-9]{6}_[a-f0-9]{8}\.tar\.enc")
SERVICES = ("web", "backend", "postgres", "redis", "storage", "clamav")


def read_json(path, default=None):
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else (default or {})


def write_json(path, value):
    # 原子替换避免定时检查读到半份状态；运行目录及文件只供维护账号读取。
    with tempfile.NamedTemporaryFile("w", dir=path.parent, encoding="utf-8", delete=False) as output:
        temporary = Path(output.name)
        os.chmod(temporary, 0o600)
        json.dump(value, output, ensure_ascii=False, indent=2)
    temporary.replace(path)


def command(*args, timeout=15, merge_stderr=False):
    result = subprocess.run(args, check=True, capture_output=True, text=True, timeout=timeout)
    # docker logs 将容器的错误流保留为 stderr，采集更新失败时必须一起检查；JSON 查询仍只读 stdout。
    return result.stdout + (result.stderr if merge_stderr else "")


def send_mail(root, config, subject, body):
    """仅允许加密 SMTP；授权码保存在独立私有文件，异常信息不包含服务端响应或凭据。"""
    smtp = config["smtp"]
    password_file = root / "monitoring/smtp.password"
    if not smtp.get("enabled") or not password_file.exists() or not password_file.read_text().strip():
        return "UNCONFIGURED"
    message = EmailMessage()
    message["From"], message["To"], message["Subject"] = smtp["sender"], smtp["recipient"], subject
    message.set_content(body)
    context = ssl.create_default_context()
    try:
        if os.name == "posix" and password_file.stat().st_mode & 0o077:
            raise ValueError("SMTP 授权码文件必须仅供属主读取")
        if smtp["tls"] == "ssl":
            connection = smtplib.SMTP_SSL(smtp["host"], smtp["port"], timeout=15, context=context)
        elif smtp["tls"] == "starttls":
            connection = smtplib.SMTP(smtp["host"], smtp["port"], timeout=15)
            connection.starttls(context=context)
        else:
            raise ValueError("SMTP 必须启用 TLS")
        with connection:
            connection.login(smtp["username"], password_file.read_text().strip())
            refused = connection.send_message(message)
            return "FAILED" if refused else "SENT"
    except (OSError, smtplib.SMTPException, ValueError):
        return "FAILED"


def advance_alerts(previous, checks, now, repeat_seconds=21600):
    """连续失败达到门槛才通知，持续故障六小时提醒；发送失败保留待发送状态，恢复只通知一次。"""
    alerts, events = {key: dict(value) for key, value in previous.items()}, []
    for key, check in checks.items():
        old = previous.get(key, {})
        count = old.get("count", 0) + 1 if not check["ok"] else 0
        active = count >= check.get("failures", 3)
        notified = old.get("notifiedAt", 0)
        recovered = check["ok"] and (old.get("recovered", False) or (old.get("active", False) and notified > 0))
        alert = {"count": count, "active": active, "notifiedAt": notified, "recovered": recovered,
                 "level": check.get("level", "warning"), "detail": check["detail"]}
        due = active and (not notified or now - notified >= repeat_seconds or (old.get("level") != alert["level"]))
        if due or recovered:
            events.append({"key": key, "kind": "RECOVERED" if recovered else "ALERT", "detail": check["detail"]})
        alerts[key] = alert
    return alerts, events


def acknowledge_events(alerts, events, now):
    for event in events:
        alert = alerts[event["key"]]
        alert["notifiedAt"] = now if event["kind"] == "ALERT" else 0
        alert["recovered"] = False


def percent_check(value, warning, critical, label, failures=3):
    return {"ok": value < warning, "level": "critical" if value >= critical else "warning",
            "detail": f"{label} {value:.1f}%（提醒阈值 {warning}%）", "failures": failures}


def host_metrics(previous, now):
    """用相邻采样的差值计算 CPU 和公网网卡流量，内存使用率扣除可回收缓存。"""
    values = list(map(int, Path("/proc/stat").read_text().splitlines()[0].split()[1:9]))
    total, idle = sum(values), values[3] + values[4]
    memory = {line.split(":")[0]: int(line.split()[1]) for line in Path("/proc/meminfo").read_text().splitlines()}
    metrics = {"cpuTotal": total, "cpuIdle": idle, "time": now,
               "memoryPercent": 100 * (1 - memory["MemAvailable"] / memory["MemTotal"])}
    if total > previous.get("cpuTotal", total):
        metrics["cpuPercent"] = 100 * (1 - (idle - previous["cpuIdle"]) / (total - previous["cpuTotal"]))
    interfaces = {line.split()[0] for line in Path("/proc/net/route").read_text().splitlines()[1:] if line.split()[1] == "00000000"}
    rx = tx = 0
    for line in Path("/proc/net/dev").read_text().splitlines()[2:]:
        name, counters = line.split(":")
        if name.strip() in interfaces:
            parts = list(map(int, counters.split()))
            rx += parts[0]
            tx += parts[8]
    metrics.update(rxBytes=rx, txBytes=tx)
    elapsed = now - previous.get("time", now)
    if elapsed > 0 and rx >= previous.get("rxBytes", rx) and tx >= previous.get("txBytes", tx):
        metrics["rxMbps"] = (rx - previous.get("rxBytes", rx)) * 8 / elapsed / 1e6
        metrics["txMbps"] = (tx - previous.get("txBytes", tx)) * 8 / elapsed / 1e6
    return metrics


def https_probe(host):
    """证书链、主机名与 HTTP 结果均须真实通过；只访问登录页和无身份的 CSRF 接口。"""
    with socket.create_connection((host, 443), timeout=8) as raw:
        with ssl.create_default_context().wrap_socket(raw, server_hostname=host) as tls:
            expiry = ssl.cert_time_to_seconds(tls.getpeercert()["notAfter"])
    for path in ("/login", "/api/v1/auth/csrf"):
        with urllib.request.urlopen("https://" + host + path, timeout=8) as response:
            content = response.read(131072)
            if response.status != 200:
                raise ValueError("HTTPS 响应异常")
            if path.endswith("csrf") and json.loads(content).get("code") != "OK":
                raise ValueError("后端接口响应异常")
            if path == "/login" and b'id="app"' not in content:
                raise ValueError("登录页内容异常")
    return expiry


def api_error_counts(logs, after):
    # 网关先删除完整请求和响应头；这里只保留时间及状态计数，不保存 URL、账号或 Cookie。
    requests = errors = 0
    for line in logs.splitlines():
        try:
            entry = json.loads(line)
        except json.JSONDecodeError:
            continue
        if entry.get("logger") == "http.log.access.runshang_api" and entry.get("ts", 0) >= after:
            requests += 1
            errors += int(entry.get("status", 0) >= 500)
    return requests, errors


def backup_metadata(root, name):
    """只允许本项目备份目录的普通加密归档，拒绝路径穿越和符号链接。"""
    if not BACKUP_NAME.fullmatch(name):
        raise ValueError("备份文件名无效")
    path = root / "backups" / name
    checksum = path.with_name(name + ".sha256")
    if path.is_symlink() or checksum.is_symlink() or not path.is_file() or not checksum.is_file():
        raise ValueError("备份或校验文件无效")
    digest, recorded = checksum.read_text().split()
    if recorded != name or not re.fullmatch(r"[a-f0-9]{64}", digest):
        raise ValueError("备份校验记录无效")
    return {"name": name, "sha256": digest, "bytes": path.stat().st_size, "createdAt": path.stat().st_mtime}


def backup_checks(job, copied, now, freshness_enabled=True):
    success = job.get("lastSuccessAt", 0)
    running = job.get("running", False)
    elapsed = now - job.get("startedAt", now)
    checks = {
        "backup.last_success": {"ok": success > 0 and now - success < 30 * 3600, "failures": 1,
                                "detail": "最近成功且通过恢复核验的全量备份超过 30 小时或尚不存在" if not success or now - success >= 30 * 3600 else "全量备份及恢复核验在 30 小时内完成"},
        "backup.job": {"ok": not job.get("error") and (not running or elapsed < 1800), "failures": 1,
                       "detail": job.get("error") or ("备份持续超过 30 分钟" if running and elapsed >= 1800 else "备份任务状态正常")},
        "backup.offsite": {"ok": copied.get("createdAt", 0) > 0 and now - copied["createdAt"] < 36 * 3600, "failures": 1,
                           "detail": "电脑端已校验的异地副本超过 36 小时或尚不存在" if now - copied.get("createdAt", 0) >= 36 * 3600 else "电脑端异地副本在 36 小时内"},
    }
    # 试用期仅手动备份时，不要求每日恢复点与异地副本；任务失败或超时仍保留监测。
    return checks if freshness_enabled else {"backup.job": checks["backup.job"]}


def collect(root, config, previous, now):
    checks, pending = {}, []
    metrics = host_metrics(previous.get("metrics", {}), now)
    checks["host.memory"] = percent_check(metrics["memoryPercent"], 85, 95, "内存使用率")
    if "cpuPercent" in metrics:
        checks["host.cpu"] = percent_check(metrics["cpuPercent"], 90, 98, "CPU 使用率", 5)
    disk = os.statvfs(root)
    metrics["diskPercent"] = 100 * (1 - disk.f_bavail / disk.f_blocks)
    metrics["inodePercent"] = 100 * (1 - disk.f_favail / disk.f_files)
    checks["host.disk"] = percent_check(metrics["diskPercent"], 85, 95, "磁盘使用率")
    checks["host.inodes"] = percent_check(metrics["inodePercent"], 85, 95, "磁盘文件索引使用率")
    if config.get("outbound_mbps"):
        usage = metrics.get("txMbps", 0) / config["outbound_mbps"] * 100
        checks["host.bandwidth"] = percent_check(usage, 85, 95, "公网出站带宽使用率", 5)
    else:
        pending.append("公网带宽上限尚未填写，已采集流量，未启用带宽占用比例告警")
    job = read_json(root / "monitoring/backup-status.json")
    copied = read_json(root / "monitoring/offsite-status.json")
    freshness_enabled = config.get("backup_freshness_enabled", True)
    checks.update(backup_checks(job, copied, now, freshness_enabled))
    if not freshness_enabled:
        pending.append("手动备份模式：每日备份与异地副本时效检查已停用")
    maintenance = job.get("running", False) and now - job.get("startedAt", 0) < 1800
    try:
        ids = command("docker", "ps", "-aq", "--filter", "label=com.docker.compose.project=runshang-server-trial").split()
        containers = json.loads(command("docker", "inspect", *ids)) if ids else []
        services = {c["Config"]["Labels"]["com.docker.compose.service"]: c for c in containers}
        for name in SERVICES:
            state = services.get(name, {}).get("State", {})
            healthy = state.get("Status") == "running" and state.get("Health", {}).get("Status", "healthy") == "healthy"
            suspended = maintenance and name in ("web", "backend", "storage")
            if not suspended:
                checks["service." + name] = {"ok": healthy, "detail": name + " 容器状态：" + state.get("Status", "missing") + "/" + state.get("Health", {}).get("Status", "无独立健康检查")}
        if not maintenance:
            logs = command("docker", "logs", "--since", "5m", "--tail", "5001", "runshang-server-trial-web-1", merge_stderr=True)
            requests, errors = api_error_counts(logs, now - 300)
            metrics.update(apiRequests5m=requests, apiErrors5m=errors)
            checks["api.errors"] = {"ok": errors < 5 or errors / max(requests, 1) < .1,
                                    "detail": f"近 5 分钟 API 请求 {requests} 次，5xx {errors} 次"}
            checks["api.log_capacity"] = {"ok": len(logs.splitlines()) <= 5000, "detail": "API 日志采样窗口达到上限，需扩容采集"}
        # 成功采集也显式写入结果，让此前的 Docker 查询故障能够产生恢复通知。
        checks["service.inspect"] = {"ok": True, "detail": "容器运行状态与所需日志采集正常"}
    except (OSError, subprocess.SubprocessError, ValueError, KeyError):
        checks["service.inspect"] = {"ok": False, "detail": "无法读取容器健康状态或 API 状态统计"}
    if not maintenance:
        try:
            expiry = https_probe(config["host"])
            hours = (expiry - now) / 3600
            metrics["certificateExpiryUtc"] = dt.datetime.fromtimestamp(expiry, UTC).isoformat()
            checks["https.available"] = {"ok": True, "detail": "服务器 HTTPS 入口及后端无身份接口可用"}
            checks["https.certificate"] = {"ok": hours > 36, "level": "critical" if hours <= 12 else "warning", "failures": 1,
                                          "detail": f"HTTPS 证书剩余 {hours:.1f} 小时（短期证书提前 36 小时提醒）"}
        except (OSError, ValueError):
            checks["https.available"] = {"ok": False, "detail": "服务器 HTTPS 入口、证书校验或后端无身份接口失败"}
    try:
        info = ""
        for filename in ("daily.cld", "daily.cvd"):
            try:
                info = command("docker", "exec", "runshang-server-trial-clamav-1", "sigtool", "--info", "/var/lib/clamav/" + filename)
                break
            except subprocess.CalledProcessError:
                continue
        build = re.search(r"Build time: (.+)", info)
        built_at = dt.datetime.strptime(build[1].strip(), "%d %b %Y %H:%M %z").timestamp() if build else 0
        age = (now - built_at) / 3600
        metrics["virusSignatureAgeHours"] = round(age, 2)
        checks["clamav.signatures"] = {"ok": built_at > 0 and age < 72, "failures": 1, "detail": f"每日病毒库年龄 {age:.1f} 小时（上限 72 小时）" if built_at else "无法读取已验证的每日病毒库版本"}
    except (OSError, subprocess.SubprocessError, ValueError):
        checks["clamav.signatures"] = {"ok": False, "detail": "无法核验病毒库版本和时效"}
    try:
        # 一次短暂下载故障不告警；连续六小时没有后续成功更新才提醒，同时独立检查库本身年龄。
        update_logs = command("docker", "logs", "--timestamps", "--since", "12h", "--tail", "500", "runshang-server-trial-clamav-1", merge_stderr=True)
        successes, failures = [], []
        for line in update_logs.splitlines():
            stamp, _, message = line.partition(" ")
            if not re.search(r"(database is up-to-date|daily\.(cld|cvd) updated|ERROR|\b(?:429|403)\b)", message, re.I):
                continue
            timestamp = dt.datetime.fromisoformat(stamp.replace("Z", "+00:00")).timestamp()
            (failures if re.search(r"ERROR|\b(?:429|403)\b", message) else successes).append(timestamp)
        last_success = max(successes, default=0)
        unresolved = [failure for failure in failures if failure > last_success]
        checks["clamav.updates"] = {"ok": not unresolved or now - min(unresolved) < 6 * 3600,
                                    "detail": "病毒库更新连续失败超过六小时" if unresolved and now - min(unresolved) >= 6 * 3600 else "未发现持续六小时的病毒库更新故障"}
    except (OSError, subprocess.SubprocessError, ValueError):
        checks["clamav.updates"] = {"ok": False, "detail": "无法检查病毒库自动更新记录"}
    domain_status = read_json(root / "monitoring/domain-status.json")
    if config.get("domain_rdap"):
        if now - domain_status.get("fetchedAt", 0) > 86400 and now - domain_status.get("attemptedAt", 0) > 3600:
            domain_status["attemptedAt"] = now
            try:
                with urllib.request.urlopen(config["domain_rdap"], timeout=8) as response:
                    record = json.loads(response.read(262144))
                expiry = next(event["eventDate"] for event in record["events"] if event["eventAction"] == "expiration")
                domain_status.update(fetchedAt=now, expires=dt.datetime.fromisoformat(expiry.replace("Z", "+00:00")).date().isoformat())
            except (OSError, ValueError, KeyError, StopIteration):
                pass
            write_json(root / "monitoring/domain-status.json", domain_status)
        checks["domain.lookup"] = {"ok": now - domain_status.get("fetchedAt", 0) < 7 * 86400,
                                    "detail": "主域名到期信息的注册局查询已超过七天未成功或正常"}
    for name in ("server", "domain"):
        date = (domain_status.get("expires") or config.get("domain_expires")) if name == "domain" else config.get(name + "_expires")
        if date:
            remaining = (dt.date.fromisoformat(date) - dt.datetime.fromtimestamp(now, UTC).date()).days
            checks["expiry." + name] = {"ok": remaining > 30, "failures": 1, "level": "critical" if remaining <= 7 else "warning", "detail": f"{'服务器' if name == 'server' else '主域名'}到期日 {date}，剩余 {remaining} 天"}
        else:
            pending.append(("服务器" if name == "server" else "主域名") + "到期日期尚未确认")
    if not config["smtp"].get("enabled") or not (root / "monitoring/smtp.password").exists() or not (root / "monitoring/smtp.password").stat().st_size:
        pending.append("SMTP 尚未启用，邮件告警未接通")
    return checks, metrics, pending


def check(root):
    import fcntl
    # 同一台服务器只允许一个检查进程推进去重状态；正常、并发退出及异常路径都明确释放锁。
    with (root / "monitoring/.check.lock").open("a") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            return
        recover_backup(root)
        config = read_json(root / "monitoring/config.json")
        previous = read_json(root / "monitoring/status.json")
        now = time.time()
        checks, metrics, pending = collect(root, config, previous, now)
        previous_alerts = previous.get("alerts", {})
        if not config.get("backup_freshness_enabled", True):
            # 主动停用检查不代表故障恢复，只移除相关时效告警；服务故障与手动备份失败继续保留。
            previous_alerts = {key: alert for key, alert in previous_alerts.items() if key not in ("backup.last_success", "backup.offsite")}
        alerts, events = advance_alerts(previous_alerts, checks, now)
        mail_status = previous.get("mailStatus", "UNTESTED") if config["smtp"].get("enabled") else "UNCONFIGURED"
        if events:
            body = f"润商项目管理系统\n主机：{config['host']}\n时间：{dt.datetime.now(UTC).isoformat()}\n\n"
            body += "\n".join(("恢复：" if e["kind"] == "RECOVERED" else "告警：") + e["key"] + " — " + e["detail"] for e in events)
            mail_status = send_mail(root, config, "润商系统监控：故障或恢复通知", body)
            if mail_status == "SENT":
                acknowledge_events(alerts, events, now)
        report = {"checkedAt": now, "checks": checks, "metrics": metrics, "alerts": alerts, "mailStatus": mail_status,
                  "pendingSetup": pending, "maintenance": read_json(root / "monitoring/backup-status.json").get("running", False)}
        write_json(root / "monitoring/status.json", report)
        print(json.dumps({"checkedAt": now, "activeAlerts": [k for k, v in alerts.items() if v["active"]], "mailStatus": mail_status, "pendingSetup": pending}, ensure_ascii=False))


def run_backup(root):
    """只有完整备份和隔离恢复均通过才推进成功时间；失败保留此前成功备份，不删除业务卷。"""
    status_path = root / "monitoring/backup-status.json"
    status = read_json(status_path)
    status.update(running=True, startedAt=time.time(), error=None)
    write_json(status_path, status)
    before = set((root / "backups").glob("runshang_full_*.tar.enc"))
    try:
        latest_size = max((p.stat().st_size for p in before), default=0)
        if shutil.disk_usage(root).free < max(2 * 1024**3, latest_size * 7):
            raise ValueError("磁盘空闲不足，拒绝启动全量备份")
        log_path = root / "monitoring/backup.log"
        if log_path.exists() and log_path.stat().st_size > 1024 * 1024:
            log_path.replace(log_path.with_suffix(".previous.log"))
        with log_path.open("a") as log:
            os.chmod(log_path, 0o600)
            subprocess.run(["bash", str(root / "backup.sh"), "backup-full"], stdout=log, stderr=subprocess.STDOUT, check=True)
            created = set((root / "backups").glob("runshang_full_*.tar.enc")) - before
            if len(created) != 1:
                raise ValueError("无法唯一确认本次完整备份")
            file = created.pop()
            subprocess.run(["bash", str(root / "backup.sh"), "verify-full", str(file)], stdout=log, stderr=subprocess.STDOUT, check=True)
        metadata = backup_metadata(root, file.name)
        status.update(lastSuccessAt=time.time(), latest=metadata, error=None)
        # 只清理本目录严格匹配的旧加密包与校验对；当天新包必须先完成真实恢复核验。
        for old in before:
            if old.stat().st_mtime < time.time() - 14 * 86400 and not old.is_symlink() and BACKUP_NAME.fullmatch(old.name):
                old_metadata = backup_metadata(root, old.name)
                if old_metadata["name"] != metadata["name"]:
                    old.unlink()
                    old.with_name(old.name + ".sha256").unlink()
    except (OSError, subprocess.SubprocessError, ValueError) as error:
        status["error"] = str(error) if isinstance(error, ValueError) else "备份或恢复核验失败；请查看受限的 monitoring/backup.log"
        raise
    finally:
        status.update(running=False, finishedAt=time.time())
        write_json(status_path, status)


def recover_backup(root, service_finished=False):
    """停机备份被中断时恢复它原本暂停的容器；先取得原备份锁，绝不干扰进行中的备份或部署。"""
    import fcntl
    paused_path = root / "monitoring/paused-services.json"
    if not paused_path.exists() and not service_finished:
        return
    with (root / "backups/.backup.lock").open("a") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            return
        paused = read_json(paused_path)
        for container_id in paused.get("ids", []):
            if not re.fullmatch(r"[a-f0-9]{12,64}", container_id):
                raise ValueError("暂停容器记录无效，拒绝恢复")
            inspect = subprocess.run(["docker", "inspect", container_id], capture_output=True, text=True, timeout=15)
            if inspect.returncode:
                continue
            container = json.loads(inspect.stdout)[0]
            labels = container["Config"]["Labels"]
            if labels.get("com.docker.compose.project") != "runshang-server-trial" or labels.get("com.docker.compose.service") not in ("web", "backend", "storage"):
                raise ValueError("暂停容器不属于本项目可恢复服务")
            if not container["State"]["Running"]:
                command("docker", "start", container_id, timeout=60)
        paused_path.unlink(missing_ok=True)
        status_path = root / "monitoring/backup-status.json"
        status = read_json(status_path)
        if status.get("running"):
            status.update(running=False, finishedAt=time.time(), error="上次备份被中断，原运行服务已恢复；需要重新完成备份核验")
            write_json(status_path, status)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=("check", "backup", "recover-backup", "status", "latest-backup", "record-copy", "test-email"))
    parser.add_argument("values", nargs="*")
    args = parser.parse_args()
    root = Path(__file__).resolve().parent.parent
    if args.action == "check":
        check(root)
    elif args.action == "backup":
        run_backup(root)
    elif args.action == "recover-backup":
        recover_backup(root, service_finished=True)
    elif args.action == "status":
        print(json.dumps(read_json(root / "monitoring/status.json"), ensure_ascii=False))
    elif args.action == "latest-backup":
        latest = read_json(root / "monitoring/backup-status.json")["latest"]
        print(json.dumps(backup_metadata(root, latest["name"])))
    elif args.action == "record-copy":
        if len(args.values) != 2:
            raise SystemExit("需要已校验的备份名与 SHA-256")
        metadata = backup_metadata(root, args.values[0])
        if metadata["sha256"] != args.values[1]:
            raise SystemExit("异地副本校验不一致，未记录成功")
        write_json(root / "monitoring/offsite-status.json", {**metadata, "copiedAt": time.time()})
        print("COPY_VERIFIED")
    elif args.action == "test-email":
        result = send_mail(root, read_json(root / "monitoring/config.json"), "润商系统监控：服务器发信测试", "这封邮件由服务器独立发送，用于验证 SMTP 告警通道；没有包含账号密码或业务资料。")
        print(result)
        if result != "SENT":
            raise SystemExit(1)


if __name__ == "__main__":
    main()
