-- 提醒仍实时计算，已读只记录当前员工对某个风险版本的阅读，不保存过期授权数据副本。
CREATE TABLE project_notice_read (
    employee_id UUID NOT NULL REFERENCES iam_employee(id),item_id UUID NOT NULL,kind VARCHAR(40) NOT NULL,
    fingerprint VARCHAR(64) NOT NULL,read_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY(employee_id,item_id,kind)
);
ALTER TABLE project_material ADD FOREIGN KEY(project_id,activity_id,agenda_id) REFERENCES activity_agenda(project_id,activity_id,id);
DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='runshang_runtime') THEN
        GRANT SELECT,INSERT,UPDATE,DELETE ON project_notice_read TO runshang_runtime;
        REVOKE TRUNCATE ON project_notice_read FROM runshang_runtime;
    END IF;
END $$;
