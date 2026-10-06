-- 阶段三只建立类型、模板发布版本和项目草稿；具体执行记录在后续模块向前迁移。
CREATE TABLE project_type (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(64) NOT NULL UNIQUE,
    name VARCHAR(100) NOT NULL,
    description VARCHAR(1000) NOT NULL DEFAULT '',
    status VARCHAR(16) NOT NULL CHECK (status IN ('ACTIVE', 'DISABLED')),
    sort_order INTEGER NOT NULL DEFAULT 0,
    revision BIGINT NOT NULL DEFAULT 0
);
CREATE TABLE project_template (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    type_id UUID NOT NULL REFERENCES project_type(id),
    code VARCHAR(64) NOT NULL UNIQUE,
    name VARCHAR(100) NOT NULL,
    description VARCHAR(1000) NOT NULL DEFAULT '',
    status VARCHAR(16) NOT NULL CHECK (status IN ('ACTIVE', 'DISABLED')),
    definition JSONB NOT NULL,
    published_version INTEGER NOT NULL DEFAULT 0,
    revision BIGINT NOT NULL DEFAULT 0
);

-- 发布版只追加，类型和模板名称一并冻结；草稿编辑不影响当前可用发布版。
CREATE TABLE project_template_version (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    template_id UUID NOT NULL REFERENCES project_template(id),
    version INTEGER NOT NULL CHECK (version > 0),
    snapshot JSONB NOT NULL,
    published_by UUID NOT NULL REFERENCES iam_employee(id),
    published_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (template_id, version)
);
CREATE TRIGGER trg_template_version_immutable BEFORE UPDATE OR DELETE ON project_template_version
    FOR EACH ROW EXECUTE FUNCTION reject_audit_mutation();
CREATE TRIGGER trg_template_version_no_truncate BEFORE TRUNCATE ON project_template_version
    FOR EACH STATEMENT EXECUTE FUNCTION reject_audit_mutation();
ALTER TABLE project_template_version ENABLE ALWAYS TRIGGER trg_template_version_immutable;
ALTER TABLE project_template_version ENABLE ALWAYS TRIGGER trg_template_version_no_truncate;

-- 编号由数据库分配，避免客户端重复提交编号或并发创建时覆盖其他项目。
CREATE SEQUENCE project_number;
CREATE TABLE project_record (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(64) NOT NULL UNIQUE DEFAULT ('PRJ-' || lpad(nextval('project_number')::text, 8, '0')),
    type_id UUID NOT NULL REFERENCES project_type(id),
    template_version_id UUID NOT NULL REFERENCES project_template_version(id),
    template_snapshot JSONB NOT NULL,
    name VARCHAR(160) NOT NULL,
    department_id UUID NOT NULL REFERENCES iam_department(id),
    manager_id UUID NOT NULL REFERENCES iam_employee(id),
    service_unit VARCHAR(200) NOT NULL DEFAULT '',
    region VARCHAR(100) NOT NULL DEFAULT '',
    target_audience VARCHAR(500) NOT NULL DEFAULT '',
    objective VARCHAR(3000) NOT NULL DEFAULT '',
    start_date DATE,
    end_date DATE,
    status VARCHAR(24) NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','PENDING_CONFIRMATION','ACTIVE','PENDING_CLOSE','CLOSED','CANCELLED')),
    revision BIGINT NOT NULL DEFAULT 0,
    created_by UUID NOT NULL REFERENCES iam_employee(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (start_date IS NULL OR end_date IS NULL OR end_date >= start_date)
);
CREATE INDEX idx_project_department ON project_record(department_id, created_at DESC);
CREATE INDEX idx_project_manager ON project_record(manager_id, created_at DESC);

-- 每次加入单独保留，退出仅结束当前关系；项目权限每次请求查当前有效关系。
CREATE TABLE project_membership (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES project_record(id),
    employee_id UUID NOT NULL REFERENCES iam_employee(id),
    responsibility VARCHAR(16) NOT NULL CHECK (responsibility IN ('MANAGER','MEMBER')),
    duties VARCHAR(500) NOT NULL DEFAULT '',
    joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    left_at TIMESTAMPTZ,
    CHECK (left_at IS NULL OR left_at >= joined_at)
);
CREATE UNIQUE INDEX uq_project_current_member ON project_membership(project_id, employee_id) WHERE left_at IS NULL;
CREATE INDEX idx_project_member_scope ON project_membership(employee_id, project_id) WHERE left_at IS NULL;

-- 项目的模板来源不可被普通 UPDATE 改写，保证后续模板编辑不改变历史项目依据。
CREATE FUNCTION protect_project_snapshot() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.type_id IS DISTINCT FROM OLD.type_id OR NEW.template_version_id IS DISTINCT FROM OLD.template_version_id
        OR NEW.template_snapshot IS DISTINCT FROM OLD.template_snapshot THEN
        RAISE EXCEPTION 'Project template origin is immutable' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER trg_project_snapshot BEFORE UPDATE ON project_record
    FOR EACH ROW EXECUTE FUNCTION protect_project_snapshot();

-- 模板管理单独设权限，不能因拥有项目管理权而修改全公司模板。
INSERT INTO iam_permission(code, resource, action, description)
VALUES ('template:manage','template','manage','维护项目类型、模板草稿及发布版本');
INSERT INTO iam_role_permission(role_id, permission_id)
SELECT r.id, p.id FROM iam_role r CROSS JOIN iam_permission p
WHERE r.code='SYSTEM_ADMIN' AND p.code='template:manage';

-- 受限运行账号仅对可维护对象写入；发布版与业务审计继续只追加。
DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='runshang_runtime') THEN
        GRANT SELECT, INSERT, UPDATE ON project_type, project_template, project_record, project_membership TO runshang_runtime;
        -- 部署默认授权可能包含 DELETE；本阶段只有停用和退出，没有物理删除业务。
        REVOKE DELETE, TRUNCATE ON project_type, project_template, project_record, project_membership FROM runshang_runtime;
        GRANT SELECT, INSERT ON project_template_version TO runshang_runtime;
        REVOKE UPDATE, DELETE, TRUNCATE ON project_template_version FROM runshang_runtime;
        GRANT USAGE, SELECT ON SEQUENCE project_number TO runshang_runtime;
    END IF;
END $$;
