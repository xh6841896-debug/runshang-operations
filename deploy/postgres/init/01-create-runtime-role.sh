#!/usr/bin/env bash
# 任一错误、未定义变量或管道错误都应让初始化失败。
set -Eeuo pipefail

# 应用数据库账号必须由 .env 注入，脚本不提供弱默认值。
: "${APP_DB_USER:?APP_DB_USER is required}"
: "${APP_DB_PASSWORD:?APP_DB_PASSWORD is required}"

psql -v ON_ERROR_STOP=1 \
  --username "$POSTGRES_USER" \
  --dbname "$POSTGRES_DB" \
  --set=app_user="$APP_DB_USER" \
  --set=app_password="$APP_DB_PASSWORD" \
  --set=database="$POSTGRES_DB" \
  --set=owner="$POSTGRES_USER" <<'EOSQL'
-- NOLOGIN 角色作为最小权限模板，真实应用账号通过成员关系继承权限。
SELECT 'CREATE ROLE runshang_runtime NOLOGIN'
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'runshang_runtime')
\gexec

SELECT format('CREATE ROLE %I LOGIN PASSWORD %L', :'app_user', :'app_password')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'app_user')
\gexec

-- 应用只连接目标数据库并使用 public schema，不取得建库或超级用户能力。
GRANT runshang_runtime TO :"app_user";
GRANT CONNECT ON DATABASE :"database" TO runshang_runtime;
GRANT USAGE ON SCHEMA public TO runshang_runtime;

-- Flyway 后续创建的新表和序列自动授予运行角色所需的基础访问权。
ALTER DEFAULT PRIVILEGES FOR ROLE :"owner" IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO runshang_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE :"owner" IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO runshang_runtime;
EOSQL
