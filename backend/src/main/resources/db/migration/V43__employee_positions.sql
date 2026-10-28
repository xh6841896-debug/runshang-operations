-- 岗位只描述组织职责，不参与角色授权；停用保留历史关联，新分配仅接受启用岗位。
CREATE TABLE iam_position (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(64) NOT NULL UNIQUE,
    name VARCHAR(128) NOT NULL,
    description VARCHAR(512) NOT NULL DEFAULT '',
    status VARCHAR(16) NOT NULL CHECK (status IN ('ACTIVE','DISABLED')),
    sort_order INTEGER NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
    revision BIGINT NOT NULL DEFAULT 1 CHECK (revision > 0)
);
CREATE TABLE iam_employee_position (
    employee_id UUID NOT NULL REFERENCES iam_employee(id),
    position_id UUID NOT NULL REFERENCES iam_position(id),
    assigned_by UUID NOT NULL REFERENCES iam_employee(id),
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY(employee_id, position_id)
);
CREATE INDEX employee_position_position_idx ON iam_employee_position(position_id);

-- 运行账号不拥有表结构权限；岗位停用保留记录，员工分配可在已审计的事务内增删。
DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='runshang_runtime') THEN
        GRANT SELECT,INSERT,UPDATE ON iam_position TO runshang_runtime;
        GRANT SELECT,INSERT,DELETE ON iam_employee_position TO runshang_runtime;
    END IF;
END $$;
