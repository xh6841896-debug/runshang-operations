#!/usr/bin/env bash
# 只在全新正式卷执行；数据库管理、结构迁移和业务运行三个身份互不混用。
set -Eeuo pipefail
: "${DB_MIGRATION_PASSWORD:?migration password is required}"
: "${APP_DB_PASSWORD:?runtime password is required}"
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
  --set=database="$POSTGRES_DB" --set=migration_password="$DB_MIGRATION_PASSWORD" \
  --set=app_password="$APP_DB_PASSWORD" <<'SQL'
-- 迁移账号只能管理本库；应用账号不能继承数据库所有者或管理角色。
CREATE ROLE runshang_migrator LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION PASSWORD :'migration_password';
CREATE ROLE runshang_runtime NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
CREATE ROLE runshang_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION PASSWORD :'app_password';
ALTER DATABASE :"database" OWNER TO runshang_migrator;
REVOKE ALL ON DATABASE :"database" FROM PUBLIC;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT CONNECT ON DATABASE :"database" TO runshang_runtime;
GRANT USAGE ON SCHEMA public TO runshang_runtime;
GRANT runshang_runtime TO runshang_app;
-- 后续迁移为所有新业务表赋予基础权限；各历史迁移继续收紧审计和归档表权限。
ALTER DEFAULT PRIVILEGES FOR ROLE runshang_migrator IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO runshang_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE runshang_migrator IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO runshang_runtime;
SQL
