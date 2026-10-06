-- V1 建立身份、角色权限和审计的最小数据库骨架。
-- pgcrypto 只用于在数据库侧生成随机 UUID，不用于保存明文密码。
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 部门支持树状组织关系；manager_employee_id 在员工表创建后再补外键，解决循环依赖。
CREATE TABLE iam_department (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    parent_id UUID REFERENCES iam_department(id),
    code VARCHAR(64) NOT NULL UNIQUE,
    name VARCHAR(128) NOT NULL,
    status VARCHAR(16) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'DISABLED')),
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 仅内部员工进入账号表；密码列始终保存带算法标识的哈希。
CREATE TABLE iam_employee (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    department_id UUID NOT NULL REFERENCES iam_department(id),
    employee_no VARCHAR(64) UNIQUE,
    username VARCHAR(128) NOT NULL,
    display_name VARCHAR(128) NOT NULL,
    email VARCHAR(254),
    phone VARCHAR(32),
    password_hash VARCHAR(255) NOT NULL,
    status VARCHAR(16) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'DISABLED')),
    locked_until TIMESTAMPTZ,
    mfa_required BOOLEAN NOT NULL DEFAULT FALSE,
    password_changed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_login_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 账号和邮箱按不区分大小写的业务语义保持唯一。
CREATE UNIQUE INDEX uk_iam_employee_username_ci ON iam_employee (lower(username));
CREATE UNIQUE INDEX uk_iam_employee_email_ci ON iam_employee (lower(email)) WHERE email IS NOT NULL;
CREATE INDEX idx_iam_employee_department ON iam_employee (department_id);

ALTER TABLE iam_department
    ADD COLUMN manager_employee_id UUID REFERENCES iam_employee(id);

-- 角色负责权限聚合，important_role 用于标识必须启用 MFA 的高权限角色。
CREATE TABLE iam_role (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(64) NOT NULL UNIQUE,
    name VARCHAR(128) NOT NULL,
    description VARCHAR(512),
    system_role BOOLEAN NOT NULL DEFAULT FALSE,
    important_role BOOLEAN NOT NULL DEFAULT FALSE,
    status VARCHAR(16) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'DISABLED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 权限是“资源 + 动作”的原子能力，code 供应用层直接执行授权判断。
CREATE TABLE iam_permission (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(128) NOT NULL UNIQUE,
    resource VARCHAR(64) NOT NULL,
    action VARCHAR(64) NOT NULL,
    description VARCHAR(512),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (resource, action)
);

-- 两张关联表分别表达“员工拥有哪些角色”和“角色拥有哪些权限”。
CREATE TABLE iam_employee_role (
    employee_id UUID NOT NULL REFERENCES iam_employee(id) ON DELETE CASCADE,
    role_id UUID NOT NULL REFERENCES iam_role(id) ON DELETE RESTRICT,
    assigned_by UUID REFERENCES iam_employee(id),
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (employee_id, role_id)
);

CREATE TABLE iam_role_permission (
    role_id UUID NOT NULL REFERENCES iam_role(id) ON DELETE CASCADE,
    permission_id UUID NOT NULL REFERENCES iam_permission(id) ON DELETE CASCADE,
    granted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (role_id, permission_id)
);

-- 认证审计保留成功、失败、限流、MFA 门禁和退出事件。
CREATE TABLE auth_login_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID REFERENCES iam_employee(id),
    username VARCHAR(128) NOT NULL,
    result VARCHAR(32) NOT NULL CHECK (result IN ('SUCCESS', 'FAILURE', 'THROTTLED', 'MFA_REQUIRED', 'LOGOUT')),
    failure_reason VARCHAR(64),
    ip_address VARCHAR(64),
    user_agent VARCHAR(512),
    request_id VARCHAR(128),
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_auth_login_log_employee_time ON auth_login_log (employee_id, occurred_at DESC);
CREATE INDEX idx_auth_login_log_username_time ON auth_login_log (lower(username), occurred_at DESC);

-- 业务审计预留变更前后 JSON 快照及部门、项目范围，后续业务模块直接复用。
CREATE TABLE business_audit_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_employee_id UUID REFERENCES iam_employee(id),
    action VARCHAR(128) NOT NULL,
    resource_type VARCHAR(128) NOT NULL,
    resource_id VARCHAR(128),
    department_id UUID REFERENCES iam_department(id),
    project_id UUID,
    request_id VARCHAR(128),
    ip_address VARCHAR(64),
    reason VARCHAR(1024),
    before_data JSONB,
    after_data JSONB,
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_business_audit_actor_time ON business_audit_log (actor_employee_id, occurred_at DESC);
CREATE INDEX idx_business_audit_resource ON business_audit_log (resource_type, resource_id, occurred_at DESC);
CREATE INDEX idx_business_audit_project_time ON business_audit_log (project_id, occurred_at DESC);

-- 审计表只允许追加；应用误执行 UPDATE/DELETE 时由数据库最终拒绝。
CREATE OR REPLACE FUNCTION reject_business_audit_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    RAISE EXCEPTION 'business_audit_log is append-only';
END;
$$;

CREATE TRIGGER trg_business_audit_no_update
BEFORE UPDATE OR DELETE ON business_audit_log
FOR EACH ROW EXECUTE FUNCTION reject_business_audit_mutation();
