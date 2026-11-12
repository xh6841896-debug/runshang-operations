#!/usr/bin/env bash
# 数据库备份与完整备份共用独立密钥；完整包另含私有文件和运行密钥，禁止公开或与 backup.key 一起存放。
set -Eeuo pipefail
umask 077
ROOT=/opt/runshang-trial
BACKUPS="$ROOT/backups"
KEY="$ROOT/backup.key"
[[ $EUID -eq 0 ]] || { echo '请以 root 执行备份。' >&2; exit 1; }
[[ -f "$ROOT/.env" && -s "$KEY" ]] || { echo '缺少环境文件或备份密钥。' >&2; exit 1; }
install -d -m 700 "$BACKUPS"
chmod 600 "$KEY"
# 只读取数据库名；其余凭据由 Compose 内部读取，禁止 source 环境文件执行任意内容。
DB=$(sed -n 's/^POSTGRES_DB=//p' "$ROOT/.env")
[[ $DB =~ ^[a-zA-Z_][a-zA-Z0-9_]*$ ]] || { echo '数据库名无效。' >&2; exit 1; }
DC=(docker compose --project-directory "$ROOT" --env-file "$ROOT/.env" -f "$ROOT/compose.yml" -p runshang-server-trial)
exec 9>"$BACKUPS/.backup.lock"
flock -n 9 || { echo '已有备份或还原核验在运行。' >&2; exit 1; }
partial=''
restore_db=''
restore_created=0
work=''
resume_services=()
resume_record_owned=0
resume() {
  # Compose start 会连带启动依赖；按原容器 ID 恢复，避免再次启动一次性迁移任务。
  local service container
  for service in storage backend web; do
    if [[ " ${resume_services[*]} " == *" $service "* ]]; then
      container=$("${DC[@]}" ps --all --quiet "$service") || return 1
      [[ $container =~ ^[a-f0-9]{12,64}$ ]] || return 1
      docker start "$container" >/dev/null || return 1
    fi
  done
  resume_services=()
  if [[ $resume_record_owned -eq 1 ]]; then
    rm -f -- "$ROOT/monitoring/paused-services.json"
    resume_record_owned=0
  fi
}
cleanup() {
  local rc=$?
  trap - EXIT
  [[ -z "$partial" ]] || rm -f -- "$partial" "$partial.sha256"
  resume || rc=1
  # 无论核验成功还是失败，清理范围都限于本次随机创建的隔离库；绝不使用业务库名。
  if [[ $restore_created -eq 1 ]]; then
    if [[ $restore_db =~ ^runshang_restore_check_[0-9]{14}_[a-f0-9]{8}$ && $restore_db != "$DB" ]]; then
      "${DC[@]}" exec -T postgres dropdb -U runshang_dbadmin --if-exists --force "$restore_db" || rc=1
    else
      echo '隔离库名校验失败，拒绝清理。' >&2; rc=1
    fi
  fi
  # 明文只落在本次创建的 root 私有临时目录；校验绝对路径后才递归清理。
  if [[ -n "$work" ]]; then
    if [[ $(dirname -- "$(realpath -e -- "$work")") == "$BACKUPS" && $(basename -- "$work") =~ ^\.full\.[a-zA-Z0-9]{8}$ && ! -L "$work" ]]; then
      rm -rf -- "$work" || rc=1
    else
      echo '临时目录边界校验失败，拒绝清理。' >&2; rc=1
    fi
  fi
  exit "$rc"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

prepare_verify_database() {
  restore_db="runshang_restore_check_$(date -u +%Y%m%d%H%M%S)_$(openssl rand -hex 4)"
  "${DC[@]}" exec -T postgres createdb -U runshang_dbadmin -T template0 "$restore_db"
  restore_created=1
}

verify_database() {
  "${DC[@]}" exec -T postgres pg_restore -U runshang_dbadmin -d "$restore_db" --exit-on-error --no-owner --no-acl
  # 核验真实还原结果：迁移历史必须存在且全成功，账号、项目、资源和审计核心表必须齐全。
  local check version
  check=$("${DC[@]}" exec -T postgres psql -U runshang_dbadmin -d "$restore_db" -At -v ON_ERROR_STOP=1 -c "
    SELECT CASE WHEN EXISTS (SELECT 1 FROM flyway_schema_history WHERE success)
      AND NOT EXISTS (SELECT 1 FROM flyway_schema_history WHERE NOT success)
      AND NOT EXISTS (SELECT 1 FROM unnest(ARRAY['iam_employee','project_record','business_resource','business_audit_log']) t WHERE to_regclass('public.' || t) IS NULL)
      THEN 'ok' ELSE 'bad' END;")
  [[ $check == ok ]] || { echo '还原后的迁移记录或核心表核验失败。' >&2; exit 1; }
  version=$("${DC[@]}" exec -T postgres psql -U runshang_dbadmin -d "$restore_db" -At -v ON_ERROR_STOP=1 -c 'SELECT version FROM flyway_schema_history WHERE success AND version IS NOT NULL ORDER BY installed_rank DESC LIMIT 1')
  printf '隔离还原核验通过，Flyway 版本：%s；正在删除测试库。\n' "$version"
}

safe_unpack() {
  # 归档即使通过外层校验也不信任路径或链接；只允许普通文件和目录写入本次临时目录。
  python3 - "$1" "$2" <<'PY'
import pathlib, shutil, sys, tarfile
destination = pathlib.Path(sys.argv[2])
destination.mkdir(mode=0o700)
with tarfile.open(sys.argv[1], 'r:') as archive:
    members = archive.getmembers()
    seen = set()
    for member in members:
        path = pathlib.PurePosixPath(member.name)
        if path.is_absolute() or '..' in path.parts or '\\' in member.name or not (member.isdir() or member.isfile()):
            raise SystemExit('归档含不安全的路径或文件类型，拒绝展开。')
        if str(path) in seen:
            raise SystemExit('归档含重复路径，拒绝展开。')
        seen.add(str(path))
    for member in members:
        target = destination.joinpath(*pathlib.PurePosixPath(member.name).parts)
        if member.isdir():
            target.mkdir(mode=0o700, parents=True, exist_ok=True)
        else:
            target.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
            with archive.extractfile(member) as source, target.open('xb') as output:
                shutil.copyfileobj(source, output)
PY
}

backup_volume() {
  local volume=$1 expected="runshang-server-trial_$1" name mount project label
  IFS='|' read -r name mount project label < <(docker volume inspect --format '{{.Name}}|{{.Mountpoint}}|{{index .Labels "com.docker.compose.project"}}|{{index .Labels "com.docker.compose.volume"}}' "$expected")
  [[ $name == "$expected" && $project == runshang-server-trial && $label == "$volume" && $mount == /* && -d "$mount" && ! -L "$mount" ]] || {
    echo '业务卷名称、项目归属或挂载目录校验失败。' >&2; exit 1;
  }
  tar --numeric-owner --one-file-system -C "$mount" -cf "$work/$volume.tar" .
}
case "${1:-}" in
  backup)
    [[ $# -eq 1 ]] || { echo '用法：backup.sh backup' >&2; exit 1; }
    name="runshang_$(date -u +%Y%m%dT%H%M%S)_$(openssl rand -hex 4).dump.enc"
    partial=$(mktemp "$BACKUPS/.partial.XXXXXXXX")
    # 明文只经过管道；pipefail 保证导出或加密任一步失败都不会发布完整备份。
    "${DC[@]}" exec -T postgres pg_dump -U runshang_dbadmin -d "$DB" --format=custom |
      openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -pass "file:$KEY" -out "$partial"
    [[ -s "$partial" ]]
    printf '%s  %s\n' "$(sha256sum "$partial" | cut -d ' ' -f 1)" "$name" > "$partial.sha256"
    chmod 600 "$partial" "$partial.sha256"
    mv -- "$partial.sha256" "$BACKUPS/$name.sha256"
    mv -- "$partial" "$BACKUPS/$name"
    partial=''
    # 仅清理此目录中满 14 天的完整备份对；密钥和正在写入的文件不在匹配范围内。
    while IFS= read -r -d '' old; do
      [[ -f "$old.sha256" ]] && rm -f -- "$old" "$old.sha256"
    done < <(find "$BACKUPS" -maxdepth 1 -type f -name 'runshang_*.dump.enc' -mtime +13 -print0)
    printf '备份完成：%s\n' "$BACKUPS/$name"
    ;;
  verify)
    [[ $# -eq 2 ]] || { echo '用法：backup.sh verify <backup-file>' >&2; exit 1; }
    file=$(realpath -e -- "$2")
    name=$(basename -- "$file")
    [[ $(dirname -- "$file") == "$BACKUPS" && $name =~ ^runshang_[0-9]{8}T[0-9]{6}_[a-f0-9]{8}\.dump\.enc$ && -f "$file.sha256" ]] || {
      echo '只能核验备份目录中带完整校验文件的备份。' >&2; exit 1;
    }
    (cd "$BACKUPS" && sha256sum -c -- "$name.sha256")
    prepare_verify_database
    openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass "file:$KEY" -in "$file" |
      verify_database
    ;;
  backup-full)
    [[ $# -eq 1 ]] || { echo '用法：backup.sh backup-full' >&2; exit 1; }
    work=$(mktemp -d "$BACKUPS/.full.XXXXXXXX")
    install -d -m 700 "$work/config"
    # 保存本实例的公网 IP 回环配置，异机恢复时仍须先核对并重新安装 systemd 单元。
    for config in .env s3.json compose.yml Caddyfile clamd.conf runshang-public-ip-loopback.service; do
      [[ -s "$ROOT/$config" ]] || { echo "缺少运行配置：$config" >&2; exit 1; }
      cp -- "$ROOT/$config" "$work/config/$config"
    done
    [[ -s "$ROOT/postgres-init/01-create-production-roles.sh" ]]
    cp -R -- "$ROOT/postgres-init" "$work/config/postgres-init"
    # 未完成安全扫描的收费返回图仍属私有恢复数据，随完整包加密备份，不能暴露为静态资源。
    if [[ -d "$ROOT/venue-render-pending" ]]; then
      [[ ! -L "$ROOT/venue-render-pending" ]] || { echo "暂存目录不能是符号链接" >&2; exit 1; }
      cp -RP -- "$ROOT/venue-render-pending" "$work/config/venue-render-pending"
    fi
    # 监控配置与独立 SMTP 授权码只进入加密备份；不复制状态缓存，也不把 backup.key 放进归档。
    if [[ -d "$ROOT/monitoring" ]]; then
      install -d -m 700 "$work/config/monitoring"
      for config in config.json smtp.password monitor.py observer.py runshang-monitor.service runshang-monitor.timer runshang-backup.service runshang-backup.timer; do
        [[ ! -f "$ROOT/monitoring/$config" ]] || cp -- "$ROOT/monitoring/$config" "$work/config/monitoring/$config"
      done
    fi
    running=$("${DC[@]}" ps --status running --services)
    for service in web backend storage; do
      if grep -Fxq "$service" <<< "$running"; then resume_services+=("$service"); fi
    done
    # 先持久化本次暂停的原容器 ID，宿主重启或进程被强制终止后也能恢复；原备份锁阻止并发误恢复。
    if [[ -d "$ROOT/monitoring" && ${#resume_services[@]} -gt 0 ]]; then
      resume_ids=()
      for service in "${resume_services[@]}"; do
        container=$("${DC[@]}" ps --all --quiet "$service")
        [[ $container =~ ^[a-f0-9]{12,64}$ ]] || { echo '暂停容器 ID 无效。' >&2; exit 1; }
        resume_ids+=("$container")
      done
      python3 - "$ROOT/monitoring/paused-services.json" "${resume_ids[@]}" <<'PY'
import json, pathlib, sys
# 只记录非敏感容器 ID；文件继承 root 私有权限，不含运行环境或业务数据。
pathlib.Path(sys.argv[1]).write_text(json.dumps({'ids': sys.argv[2:]}))
PY
      resume_record_owned=1
    fi
    # 网关、写数据库的应用与对象存储全部停止后再取一致性边界，失败路径仍会恢复原运行容器。
    if [[ ${#resume_services[@]} -gt 0 ]]; then "${DC[@]}" stop -t 60 "${resume_services[@]}"; fi
    "${DC[@]}" exec -T postgres pg_dump -U runshang_dbadmin -d "$DB" --format=custom > "$work/database.dump"
    for volume in storage_data caddy_data caddy_config; do backup_volume "$volume"; done
    resume
    find "$work" -type d -exec chmod 700 {} +
    find "$work" -type f -exec chmod 600 {} +
    (cd "$work" && find . -type f ! -path './manifest.sha256' -print0 | LC_ALL=C sort -z | xargs -0 sha256sum > manifest.sha256)
    name="runshang_full_$(date -u +%Y%m%dT%H%M%S)_$(openssl rand -hex 4).tar.enc"
    partial=$(mktemp "$BACKUPS/.partial.XXXXXXXX")
    tar -C "$work" -cf - database.dump storage_data.tar caddy_data.tar caddy_config.tar config manifest.sha256 |
      openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -pass "file:$KEY" -out "$partial"
    [[ -s "$partial" ]]
    printf '%s  %s\n' "$(sha256sum "$partial" | cut -d ' ' -f 1)" "$name" > "$partial.sha256"
    chmod 600 "$partial" "$partial.sha256"
    mv -- "$partial.sha256" "$BACKUPS/$name.sha256"
    mv -- "$partial" "$BACKUPS/$name"
    partial=''
    printf '完整备份完成：%s；backup.key 必须另行保管。\n' "$BACKUPS/$name"
    ;;
  verify-full)
    [[ $# -eq 2 ]] || { echo '用法：backup.sh verify-full <backup-file>' >&2; exit 1; }
    command -v python3 >/dev/null
    file=$(realpath -e -- "$2")
    name=$(basename -- "$file")
    [[ $(dirname -- "$file") == "$BACKUPS" && $name =~ ^runshang_full_[0-9]{8}T[0-9]{6}_[a-f0-9]{8}\.tar\.enc$ && -f "$file.sha256" ]] || {
      echo '只能核验备份目录中带完整校验文件的完整备份。' >&2; exit 1;
    }
    read -r expected recorded < "$file.sha256"
    [[ $expected =~ ^[a-f0-9]{64}$ && $recorded == "$name" && $(sha256sum "$file" | cut -d ' ' -f 1) == "$expected" ]]
    work=$(mktemp -d "$BACKUPS/.full.XXXXXXXX")
    openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass "file:$KEY" -in "$file" -out "$work/full.tar"
    safe_unpack "$work/full.tar" "$work/unpacked"
    # 校验清单只允许本包内的普通文件，避免 sha256sum 读取包外路径；同时拒绝遗漏或额外文件。
    (cd "$work/unpacked" && find . -type f ! -path './manifest.sha256' -print0 | LC_ALL=C sort -z | xargs -0 sha256sum > "$work/manifest.actual")
    cmp -- "$work/unpacked/manifest.sha256" "$work/manifest.actual"
    for config in .env s3.json compose.yml Caddyfile clamd.conf runshang-public-ip-loopback.service postgres-init/01-create-production-roles.sh; do
      [[ -s "$work/unpacked/config/$config" ]] || { echo "完整包缺少运行配置：$config" >&2; exit 1; }
    done
    for key in STORAGE_KEK APP_MFA_ENCRYPTION_KEY POSTGRES_ADMIN_PASSWORD DB_MIGRATION_PASSWORD APP_DB_PASSWORD REDIS_PASSWORD APP_FILES_ACCESS_KEY APP_FILES_SECRET_KEY; do
      grep -qE "^$key=.+$" "$work/unpacked/config/.env" || { echo "完整包缺少密钥配置：$key" >&2; exit 1; }
    done
    python3 - "$work/unpacked/config" <<'PY'
import json, pathlib, sys
config = pathlib.Path(sys.argv[1])
environment = dict(line.split('=', 1) for line in (config / '.env').read_text().splitlines() if '=' in line and not line.startswith('#'))
access = environment['APP_FILES_ACCESS_KEY'].strip().strip('\"\'')
secret = environment['APP_FILES_SECRET_KEY'].strip().strip('\"\'')
identities = json.loads((config / 's3.json').read_text()).get('identities', [])
if not any(credential.get('accessKey') == access and credential.get('secretKey') == secret
           for identity in identities for credential in identity.get('credentials', [])):
    raise SystemExit('私有存储凭据与应用配置不一致，无法保证文件可恢复。')
PY
    for volume in storage_data caddy_data caddy_config; do safe_unpack "$work/unpacked/$volume.tar" "$work/$volume"; done
    prepare_verify_database
    verify_database < "$work/unpacked/database.dump"
    printf '完整备份核验通过：配置、私有存储、网关卷及隔离数据库均可读取；未覆盖业务卷。\n'
    ;;
  *) echo '用法：backup.sh backup | verify <backup-file> | backup-full | verify-full <backup-file>' >&2; exit 1 ;;
esac
