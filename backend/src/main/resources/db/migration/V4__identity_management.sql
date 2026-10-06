-- 管理接口使用修订号检测过期编辑，避免两个管理员静默覆盖对方的变更。
ALTER TABLE iam_department ADD COLUMN revision BIGINT NOT NULL DEFAULT 1;
ALTER TABLE iam_employee ADD COLUMN revision BIGINT NOT NULL DEFAULT 1;
ALTER TABLE iam_role ADD COLUMN revision BIGINT NOT NULL DEFAULT 1;
ALTER TABLE iam_employee ADD COLUMN password_change_required BOOLEAN NOT NULL DEFAULT FALSE;

-- TOTP 密钥仅存 AES-GCM 密文；恢复码仅存摘要，不进入员工列表或审计快照。
CREATE TABLE iam_mfa (
    employee_id UUID PRIMARY KEY REFERENCES iam_employee(id),
    encrypted_secret TEXT NOT NULL,
    last_step BIGINT NOT NULL DEFAULT -1,
    recovery_hashes TEXT[] NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 所有管理字段变化均递增修订号；账号资料变化同时撤销旧身份快照。
CREATE FUNCTION advance_identity_revision() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    NEW.revision := OLD.revision + 1;
    NEW.updated_at := now();
    RETURN NEW;
END;
$$;
CREATE TRIGGER trg_department_revision BEFORE UPDATE ON iam_department
FOR EACH ROW EXECUTE FUNCTION advance_identity_revision();
-- 最近登录时间不改变管理修订号，避免员工正常登录使管理员的资料编辑无故冲突。
CREATE TRIGGER trg_employee_revision BEFORE UPDATE OF department_id, username, display_name,
    password_hash, status, locked_until, mfa_required, password_change_required, security_version ON iam_employee
FOR EACH ROW EXECUTE FUNCTION advance_identity_revision();
CREATE TRIGGER trg_role_revision BEFORE UPDATE ON iam_role
FOR EACH ROW EXECUTE FUNCTION advance_identity_revision();

CREATE FUNCTION revoke_identity_snapshot() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    NEW.security_version := GREATEST(NEW.security_version, OLD.security_version + 1);
    RETURN NEW;
END;
$$;
CREATE TRIGGER trg_employee_profile_security BEFORE UPDATE OF username, display_name, password_change_required ON iam_employee
FOR EACH ROW EXECUTE FUNCTION revoke_identity_snapshot();

-- 本次新表沿用部署创建的最小权限运行组，迁移所有者仍独立管理结构。
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'runshang_runtime') THEN
        GRANT SELECT, INSERT, UPDATE, DELETE ON iam_mfa TO runshang_runtime;
    END IF;
END;
$$;
