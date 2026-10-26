-- 跨部门播放采用逐场点名授权，不扩大员工原有角色、项目范围或赛事管理权限。
CREATE TABLE race_viewer (
    race_id uuid NOT NULL REFERENCES race_session(id),
    employee_id uuid NOT NULL REFERENCES iam_employee(id),
    granted_by uuid NOT NULL REFERENCES iam_employee(id),
    granted_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (race_id,employee_id)
);
CREATE INDEX race_viewer_employee_idx ON race_viewer(employee_id,race_id);

-- 删除只关闭业务入口；保留成绩、背景引用和只追加的计分审计，禁止物理清空比赛记录。
ALTER TABLE race_session
    ADD COLUMN deleted_at timestamptz,
    ADD COLUMN deleted_by uuid REFERENCES iam_employee(id),
    ADD CONSTRAINT race_session_deletion_pair CHECK ((deleted_at IS NULL)=(deleted_by IS NULL));

-- 仅授权名单可撤销；已有场次、指令和背景表的防删除权限维持原配置。
DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='runshang_runtime') THEN
        GRANT SELECT,INSERT,DELETE ON race_viewer TO runshang_runtime;
        REVOKE UPDATE,TRUNCATE ON race_viewer FROM runshang_runtime;
    END IF;
END $$;
