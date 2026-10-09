-- 新编号按上海业务年份独立递增；历史 PRJ 编号和手工编号保持原值，不做回填。
CREATE TABLE project_annual_number (
    business_year INTEGER PRIMARY KEY CHECK (business_year BETWEEN 2000 AND 9999),
    last_number BIGINT NOT NULL CHECK (last_number > 0)
);

-- 同一年度的自动/手工创建共用事务锁；手工占用的 RS 编号跳过，数据库唯一约束是最终防线。
CREATE FUNCTION next_project_code() RETURNS text LANGUAGE plpgsql AS $$
DECLARE
    project_year INTEGER := extract(year FROM timezone('Asia/Shanghai', now()))::integer;
    allocated BIGINT;
    candidate TEXT;
BEGIN
    PERFORM pg_advisory_xact_lock(712091028, project_year);
    LOOP
        INSERT INTO project_annual_number(business_year, last_number) VALUES (project_year, 1)
        ON CONFLICT (business_year) DO UPDATE SET last_number = project_annual_number.last_number + 1
        RETURNING last_number INTO allocated;
        candidate := 'RS-' || project_year || '-' || lpad(allocated::text, greatest(3, length(allocated::text)), '0');
        IF NOT EXISTS (SELECT 1 FROM project_record WHERE code = candidate) THEN
            RETURN candidate;
        END IF;
    END LOOP;
END;
$$;
ALTER TABLE project_record ALTER COLUMN code SET DEFAULT next_project_code();

-- 编号分配只允许应用运行身份使用，计数表不可删除或清空，旧序列保留以兼容历史审计和回滚检查。
REVOKE EXECUTE ON FUNCTION next_project_code() FROM PUBLIC;
DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='runshang_runtime') THEN
        GRANT SELECT, INSERT, UPDATE ON project_annual_number TO runshang_runtime;
        REVOKE DELETE, TRUNCATE ON project_annual_number FROM runshang_runtime;
        GRANT EXECUTE ON FUNCTION next_project_code() TO runshang_runtime;
    END IF;
END $$;