-- 导入预览绑定操作者和项目，行结果独立提交；重复点击不会再插入已成功行。
CREATE TABLE project_import_batch (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),project_id UUID NOT NULL REFERENCES project_record(id),
    activity_id UUID NOT NULL,subject_id UUID,kind VARCHAR(16) NOT NULL CHECK(kind IN ('ROSTER','ATTENDANCE','ONLINE','EVALUATION')),
    actor_id UUID NOT NULL REFERENCES iam_employee(id),expires_at TIMESTAMPTZ NOT NULL DEFAULT now()+interval '30 minutes',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),FOREIGN KEY(project_id,activity_id) REFERENCES project_activity(project_id,id)
);
CREATE TABLE project_import_row (
    batch_id UUID NOT NULL REFERENCES project_import_batch(id),row_number INTEGER NOT NULL,
    data JSONB NOT NULL,error VARCHAR(1000) NOT NULL DEFAULT '',warning VARCHAR(1000) NOT NULL DEFAULT '',
    applied_id UUID,PRIMARY KEY(batch_id,row_number)
);
DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='runshang_runtime') THEN
        GRANT SELECT,INSERT,UPDATE,DELETE ON project_import_batch,project_import_row TO runshang_runtime;
        REVOKE TRUNCATE ON project_import_batch,project_import_row FROM runshang_runtime;
    END IF;
END $$;
