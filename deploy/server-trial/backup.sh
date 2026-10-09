#!/usr/bin/env bash
# 仅备份 PostgreSQL 业务数据；密钥与备份分开保管，不导出密码或复制本地试用数据。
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
cleanup() {
  local rc=$?
  trap - EXIT
  [[ -z "$partial" ]] || rm -f -- "$partial" "$partial.sha256"
  # 无论核验成功还是失败，清理范围都限于本次随机创建的隔离库；绝不使用业务库名。
  if [[ $restore_created -eq 1 ]]; then
    if [[ $restore_db =~ ^runshang_restore_check_[0-9]{14}_[a-f0-9]{8}$ && $restore_db != "$DB" ]]; then
      "${DC[@]}" exec -T postgres dropdb -U runshang_dbadmin --if-exists --force "$restore_db" || rc=1
    else
      echo '隔离库名校验失败，拒绝清理。' >&2; rc=1
    fi
  fi
  exit "$rc"
}
trap cleanup EXIT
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
    restore_db="runshang_restore_check_$(date -u +%Y%m%d%H%M%S)_$(openssl rand -hex 4)"
    "${DC[@]}" exec -T postgres createdb -U runshang_dbadmin -T template0 "$restore_db"
    restore_created=1
    openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass "file:$KEY" -in "$file" |
      "${DC[@]}" exec -T postgres pg_restore -U runshang_dbadmin -d "$restore_db" --exit-on-error --no-owner --no-acl
    # 核验真实还原结果：迁移历史必须存在且全成功，账号、项目、资源和审计核心表必须齐全。
    check=$("${DC[@]}" exec -T postgres psql -U runshang_dbadmin -d "$restore_db" -At -v ON_ERROR_STOP=1 -c "
      SELECT CASE WHEN EXISTS (SELECT 1 FROM flyway_schema_history WHERE success)
        AND NOT EXISTS (SELECT 1 FROM flyway_schema_history WHERE NOT success)
        AND NOT EXISTS (SELECT 1 FROM unnest(ARRAY['iam_employee','project_record','business_resource','business_audit_log']) t WHERE to_regclass('public.' || t) IS NULL)
        THEN 'ok' ELSE 'bad' END;")
    [[ $check == ok ]] || { echo '还原后的迁移记录或核心表核验失败。' >&2; exit 1; }
    version=$("${DC[@]}" exec -T postgres psql -U runshang_dbadmin -d "$restore_db" -At -v ON_ERROR_STOP=1 -c 'SELECT version FROM flyway_schema_history WHERE success AND version IS NOT NULL ORDER BY installed_rank DESC LIMIT 1')
    printf '隔离还原核验通过，Flyway 版本：%s；正在删除测试库。\n' "$version"
    ;;
  *) echo '用法：backup.sh backup | backup.sh verify <backup-file>' >&2; exit 1 ;;
esac
