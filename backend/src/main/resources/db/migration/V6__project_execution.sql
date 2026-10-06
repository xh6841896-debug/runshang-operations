-- 通用执行记录独立于不可变模板快照；已有草稿在首次提交立项时生成计划副本。
ALTER TABLE project_record ADD COLUMN confirmer_id UUID REFERENCES iam_employee(id);
ALTER TABLE project_record ADD COLUMN confirmed_by UUID REFERENCES iam_employee(id);
ALTER TABLE project_record ADD COLUMN confirmed_at TIMESTAMPTZ;
ALTER TABLE project_record ADD COLUMN execution_initialized BOOLEAN NOT NULL DEFAULT false;

-- 执行权限仍须与当前项目成员及具体分配相交，领导和部门负责人不会因查看权获得编辑权。
INSERT INTO iam_permission(code,resource,action,description)
VALUES ('project:execute','project','execute','更新本人获分配任务与事项的进度和过程');
INSERT INTO iam_role_permission(role_id,permission_id)
SELECT r.id,p.id FROM iam_role r CROSS JOIN iam_permission p
WHERE r.code IN ('SYSTEM_ADMIN','PROJECT_MANAGER','PROJECT_MEMBER') AND p.code='project:execute';
-- 角色权限扩展后使已有会话重新登录，避免沿用缺少执行权限的旧身份快照。
UPDATE iam_employee SET security_version=security_version+1 WHERE id IN (
    SELECT er.employee_id FROM iam_employee_role er JOIN iam_role r ON r.id=er.role_id
    WHERE r.code IN ('SYSTEM_ADMIN','PROJECT_MANAGER','PROJECT_MEMBER')
);

-- 阶段、里程碑、任务、事项和问题共用计划字段，kind 限定业务类别，不接受任意表单。
CREATE TABLE project_work (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES project_record(id),
    kind VARCHAR(16) NOT NULL CHECK (kind IN ('STAGE','MILESTONE','TASK','EXECUTION','ISSUE')),
    name VARCHAR(160) NOT NULL,
    description VARCHAR(3000) NOT NULL DEFAULT '',
    stage_id UUID,
    execution_id UUID,
    execution_type VARCHAR(100) NOT NULL DEFAULT '',
    owner_id UUID REFERENCES iam_employee(id),
    collaborators UUID[] NOT NULL DEFAULT '{}',
    start_date DATE,
    due_date DATE,
    priority VARCHAR(12) NOT NULL DEFAULT 'NORMAL' CHECK (priority IN ('LOW','NORMAL','HIGH')),
    status VARCHAR(16) NOT NULL DEFAULT 'NOT_STARTED' CHECK (status IN ('NOT_STARTED','IN_PROGRESS','COMPLETED','BLOCKED','CANCELLED')),
    progress INTEGER NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
    location VARCHAR(500) NOT NULL DEFAULT '',
    participants VARCHAR(1000) NOT NULL DEFAULT '',
    result VARCHAR(3000) NOT NULL DEFAULT '',
    revision BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (project_id,id),
    FOREIGN KEY (project_id,stage_id) REFERENCES project_work(project_id,id),
    FOREIGN KEY (project_id,execution_id) REFERENCES project_work(project_id,id),
    CHECK (start_date IS NULL OR due_date IS NULL OR due_date>=start_date)
);
CREATE INDEX idx_project_work_list ON project_work(project_id,kind,created_at,id);
CREATE INDEX idx_project_work_due ON project_work(owner_id,due_date) WHERE status NOT IN ('COMPLETED','CANCELLED');

-- 指标明确保存人工填报口径；后续专用模块接入前不伪造自动统计。
CREATE TABLE project_indicator (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES project_record(id),
    name VARCHAR(100) NOT NULL,
    unit VARCHAR(30) NOT NULL,
    target NUMERIC(12,3) NOT NULL CHECK (target>=0),
    actual NUMERIC(12,3) NOT NULL DEFAULT 0 CHECK (actual>=0),
    calculation VARCHAR(1000) NOT NULL,
    explanation VARCHAR(3000) NOT NULL DEFAULT '',
    revision BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_project_indicator_list ON project_indicator(project_id,created_at,id);

-- 过程日志只能追加，撤销或改正通过新记录说明，原始过程不得静默覆盖。
CREATE TABLE project_work_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES project_record(id),
    work_id UUID NOT NULL,
    actor_id UUID NOT NULL REFERENCES iam_employee(id),
    content VARCHAR(3000) NOT NULL,
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    FOREIGN KEY (project_id,work_id) REFERENCES project_work(project_id,id)
);
CREATE INDEX idx_project_work_log ON project_work_log(project_id,work_id,occurred_at DESC);
CREATE TRIGGER trg_work_log_immutable BEFORE UPDATE OR DELETE ON project_work_log
    FOR EACH ROW EXECUTE FUNCTION reject_audit_mutation();
CREATE TRIGGER trg_work_log_no_truncate BEFORE TRUNCATE ON project_work_log
    FOR EACH STATEMENT EXECUTE FUNCTION reject_audit_mutation();
ALTER TABLE project_work_log ENABLE ALWAYS TRIGGER trg_work_log_immutable;
ALTER TABLE project_work_log ENABLE ALWAYS TRIGGER trg_work_log_no_truncate;

-- 抵消部署默认 DELETE 授权；执行数据没有物理删除入口，日志只追加。
DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='runshang_runtime') THEN
        GRANT SELECT,INSERT,UPDATE ON project_work,project_indicator TO runshang_runtime;
        REVOKE DELETE,TRUNCATE ON project_work,project_indicator FROM runshang_runtime;
        GRANT SELECT,INSERT ON project_work_log TO runshang_runtime;
        REVOKE UPDATE,DELETE,TRUNCATE ON project_work_log FROM runshang_runtime;
    END IF;
END $$;
