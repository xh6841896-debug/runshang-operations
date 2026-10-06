-- V3 增加会话即时撤销版本，并把两类审计表强化为数据库级只追加。
ALTER TABLE iam_employee
    ADD COLUMN security_version BIGINT NOT NULL DEFAULT 1;

-- 员工自身关键安全字段变化时自动递增版本，并拒绝人为把版本调低。
CREATE OR REPLACE FUNCTION bump_employee_security_version()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.security_version := GREATEST(NEW.security_version, OLD.security_version);

    IF NEW.department_id IS DISTINCT FROM OLD.department_id
        OR NEW.password_hash IS DISTINCT FROM OLD.password_hash
        OR NEW.status IS DISTINCT FROM OLD.status
        OR NEW.locked_until IS DISTINCT FROM OLD.locked_until
        OR NEW.mfa_required IS DISTINCT FROM OLD.mfa_required THEN
        NEW.security_version := GREATEST(NEW.security_version, OLD.security_version + 1);
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_employee_security_version
BEFORE UPDATE ON iam_employee
FOR EACH ROW EXECUTE FUNCTION bump_employee_security_version();

-- 分配、移除或替换员工角色都会使其现有会话失效。
CREATE OR REPLACE FUNCTION bump_employee_version_from_role_membership()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        UPDATE iam_employee
        SET security_version = security_version + 1
        WHERE id = NEW.employee_id;
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        UPDATE iam_employee
        SET security_version = security_version + 1
        WHERE id = OLD.employee_id;
        RETURN OLD;
    ELSE
        UPDATE iam_employee
        SET security_version = security_version + 1
        WHERE id IN (OLD.employee_id, NEW.employee_id);
        RETURN NEW;
    END IF;
END;
$$;

CREATE TRIGGER trg_employee_role_security_version
AFTER INSERT OR UPDATE OR DELETE ON iam_employee_role
FOR EACH ROW EXECUTE FUNCTION bump_employee_version_from_role_membership();

-- 角色编码、重要性或启用状态变化时，撤销所有使用该角色员工的旧会话。
CREATE OR REPLACE FUNCTION bump_employee_version_from_role_change()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    UPDATE iam_employee employee
    SET security_version = security_version + 1
    WHERE EXISTS (
        SELECT 1
        FROM iam_employee_role membership
        WHERE membership.employee_id = employee.id
          AND membership.role_id IN (OLD.id, NEW.id)
    );
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_role_security_version
AFTER UPDATE OF code, important_role, status ON iam_role
FOR EACH ROW
WHEN (
    OLD.code IS DISTINCT FROM NEW.code
    OR OLD.important_role IS DISTINCT FROM NEW.important_role
    OR OLD.status IS DISTINCT FROM NEW.status
)
EXECUTE FUNCTION bump_employee_version_from_role_change();

-- 角色的权限集合变化时，撤销所有间接受影响员工的旧会话。
CREATE OR REPLACE FUNCTION bump_employee_version_from_permission_membership()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        UPDATE iam_employee employee
        SET security_version = security_version + 1
        WHERE EXISTS (
            SELECT 1 FROM iam_employee_role membership
            WHERE membership.employee_id = employee.id
              AND membership.role_id = NEW.role_id
        );
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        UPDATE iam_employee employee
        SET security_version = security_version + 1
        WHERE EXISTS (
            SELECT 1 FROM iam_employee_role membership
            WHERE membership.employee_id = employee.id
              AND membership.role_id = OLD.role_id
        );
        RETURN OLD;
    ELSE
        UPDATE iam_employee employee
        SET security_version = security_version + 1
        WHERE EXISTS (
            SELECT 1 FROM iam_employee_role membership
            WHERE membership.employee_id = employee.id
              AND membership.role_id IN (OLD.role_id, NEW.role_id)
        );
        RETURN NEW;
    END IF;
END;
$$;

CREATE TRIGGER trg_role_permission_security_version
AFTER INSERT OR UPDATE OR DELETE ON iam_role_permission
FOR EACH ROW EXECUTE FUNCTION bump_employee_version_from_permission_membership();

-- 原子权限编码改变会影响实际授权结论，因此同样递增关联员工版本。
CREATE OR REPLACE FUNCTION bump_employee_version_from_permission_change()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    UPDATE iam_employee employee
    SET security_version = security_version + 1
    WHERE EXISTS (
        SELECT 1
        FROM iam_employee_role membership
        JOIN iam_role_permission role_permission ON role_permission.role_id = membership.role_id
        WHERE membership.employee_id = employee.id
          AND role_permission.permission_id = NEW.id
    );
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_permission_security_version
AFTER UPDATE OF code ON iam_permission
FOR EACH ROW
WHEN (OLD.code IS DISTINCT FROM NEW.code)
EXECUTE FUNCTION bump_employee_version_from_permission_change();

-- 两类审计表共用的只追加保护：拒绝 UPDATE、DELETE 和 TRUNCATE。
CREATE OR REPLACE FUNCTION reject_audit_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    RAISE EXCEPTION '% is append-only', TG_TABLE_NAME;
END;
$$;

CREATE TRIGGER trg_auth_login_audit_no_update
BEFORE UPDATE OR DELETE ON auth_login_log
FOR EACH ROW EXECUTE FUNCTION reject_audit_mutation();

CREATE TRIGGER trg_auth_login_audit_no_truncate
BEFORE TRUNCATE ON auth_login_log
FOR EACH STATEMENT EXECUTE FUNCTION reject_audit_mutation();

CREATE TRIGGER trg_business_audit_no_truncate
BEFORE TRUNCATE ON business_audit_log
FOR EACH STATEMENT EXECUTE FUNCTION reject_audit_mutation();

-- ENABLE ALWAYS 让复制角色等特殊会话也不能绕过触发器。
ALTER TABLE auth_login_log ENABLE ALWAYS TRIGGER trg_auth_login_audit_no_update;
ALTER TABLE auth_login_log ENABLE ALWAYS TRIGGER trg_auth_login_audit_no_truncate;
ALTER TABLE business_audit_log ENABLE ALWAYS TRIGGER trg_business_audit_no_update;
ALTER TABLE business_audit_log ENABLE ALWAYS TRIGGER trg_business_audit_no_truncate;

-- 触发器之外再收紧 SQL 权限，形成纵深防御。
REVOKE UPDATE, DELETE, TRUNCATE ON auth_login_log, business_audit_log FROM PUBLIC;

-- 运行角色可能由部署脚本稍后创建，因此仅在其已存在时授予最小审计权限。
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'runshang_runtime') THEN
        GRANT SELECT, INSERT ON auth_login_log, business_audit_log TO runshang_runtime;
        REVOKE UPDATE, DELETE, TRUNCATE ON auth_login_log, business_audit_log FROM runshang_runtime;
    END IF;
END;
$$;
