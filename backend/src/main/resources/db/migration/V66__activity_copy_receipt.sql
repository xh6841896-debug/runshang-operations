-- 与新活动及其清单在同一事务落库，按员工、项目、来源及请求标识复用成功结果。
CREATE TABLE activity_copy_receipt (
    project_id uuid NOT NULL,
    source_activity_id uuid NOT NULL,
    actor_id uuid NOT NULL REFERENCES iam_employee(id),
    request_id uuid NOT NULL,
    target_activity_id uuid NOT NULL,
    request_sha256 varchar(64) NOT NULL,
    PRIMARY KEY (project_id,source_activity_id,actor_id,request_id),
    FOREIGN KEY (project_id,source_activity_id) REFERENCES project_activity(project_id,id),
    FOREIGN KEY (project_id,target_activity_id) REFERENCES project_activity(project_id,id)
);

-- 应用运行账号只能建立和读取回执，避免重试时改写已经确认的结果。
DO $$
BEGIN
    IF EXISTS (SELECT FROM pg_roles WHERE rolname='runshang_runtime') THEN
        GRANT SELECT,INSERT ON activity_copy_receipt TO runshang_runtime;
        REVOKE UPDATE,DELETE,TRUNCATE ON activity_copy_receipt FROM runshang_runtime;
    END IF;
END
$$;
