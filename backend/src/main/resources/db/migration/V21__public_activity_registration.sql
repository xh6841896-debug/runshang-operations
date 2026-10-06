-- 用户新增的企业扫码报名只开放活动级入口；复合外键禁止把报名写入另一个项目。
CREATE TABLE activity_registration_link (
    project_id UUID NOT NULL,
    activity_id UUID PRIMARY KEY,
    token VARCHAR(43) NOT NULL UNIQUE,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    created_by UUID NOT NULL REFERENCES iam_employee(id),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    FOREIGN KEY(project_id,activity_id) REFERENCES project_activity(project_id,id)
);

-- 提交编号和内容摘要用于网络重试去重；不保存第二份姓名、手机号或企业资料。
CREATE TABLE activity_registration_submission (
    project_id UUID NOT NULL,
    activity_id UUID NOT NULL,
    submission_id UUID NOT NULL,
    payload_digest VARCHAR(64) NOT NULL,
    roster_ids UUID[] NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY(activity_id,submission_id),
    FOREIGN KEY(project_id,activity_id) REFERENCES project_activity(project_id,id),
    CHECK(cardinality(roster_ids) BETWEEN 1 AND 20)
);

-- 公开入口的批量手机号核对使用规范化索引，避免每次报名读取或扫描整场名单。
CREATE INDEX idx_roster_registration_phone ON activity_roster(project_id,activity_id,(replace(replace(phone,' ',''),'-','')));

-- 姓名与手机号仍只存现有名单表；运行账号不能删除报名提交及其审计依据。
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='runshang_runtime') THEN
        GRANT SELECT,INSERT,UPDATE ON activity_registration_link TO runshang_runtime;
        GRANT SELECT,INSERT ON activity_registration_submission TO runshang_runtime;
        REVOKE UPDATE ON activity_registration_submission FROM runshang_runtime;
        REVOKE DELETE,TRUNCATE ON activity_registration_link,activity_registration_submission FROM runshang_runtime;
    END IF;
END;
$$;
