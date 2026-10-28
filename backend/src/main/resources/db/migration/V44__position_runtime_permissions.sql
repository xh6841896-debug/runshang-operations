-- 兼容部署侧历史默认授权：岗位只允许停用，不允许运行账号删除或截断；分配关系不需要直接更新。
DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='runshang_runtime') THEN
        REVOKE DELETE,TRUNCATE ON iam_position FROM runshang_runtime;
        REVOKE UPDATE,TRUNCATE ON iam_employee_position FROM runshang_runtime;
    END IF;
END $$;
