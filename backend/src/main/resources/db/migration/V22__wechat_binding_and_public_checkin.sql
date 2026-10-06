-- 微信身份只绑定活动名单，不创建员工账号；个人链接是随机凭证，不能用于查询整场名单。
CREATE TABLE activity_wechat_binding (
    roster_id UUID PRIMARY KEY,project_id UUID NOT NULL,activity_id UUID NOT NULL,
    token VARCHAR(43) NOT NULL UNIQUE,app_id VARCHAR(64),open_id VARCHAR(128),bound_at TIMESTAMPTZ,
    FOREIGN KEY(project_id,activity_id,roster_id) REFERENCES activity_roster(project_id,activity_id,id),
    UNIQUE(activity_id,app_id,open_id),
    CHECK((app_id IS NULL AND open_id IS NULL AND bound_at IS NULL) OR
          (app_id IS NOT NULL AND open_id IS NOT NULL AND bound_at IS NOT NULL))
);

-- 收据还绑定提交者微信摘要，代报名重试不能被另一微信拿来领取个人绑定链接。
ALTER TABLE activity_registration_submission ADD COLUMN submitter_wechat_digest VARCHAR(64);

-- 每个签到节点独立设置开放时间；复合外键防止把二维码拼接到另一项目或场次。
CREATE TABLE activity_checkin_link (
    node_id UUID PRIMARY KEY,project_id UUID NOT NULL,activity_id UUID NOT NULL,
    token VARCHAR(43) NOT NULL UNIQUE,enabled BOOLEAN NOT NULL DEFAULT TRUE,
    starts_at TIMESTAMPTZ NOT NULL,ends_at TIMESTAMPTZ NOT NULL,
    FOREIGN KEY(project_id,activity_id,node_id) REFERENCES attendance_node(project_id,activity_id,id),
    CHECK(ends_at>starts_at)
);

-- 外部签到不冒用员工身份；工作人员登记仍必须有操作者，首次扫码时间不随人工修正丢失。
ALTER TABLE attendance_record ALTER COLUMN actor_id DROP NOT NULL;
ALTER TABLE attendance_record ADD COLUMN source VARCHAR(16) NOT NULL DEFAULT 'STAFF';
ALTER TABLE attendance_record ADD COLUMN checked_in_at TIMESTAMPTZ;
ALTER TABLE attendance_record ADD CONSTRAINT ck_attendance_actor_source CHECK
    ((source='STAFF' AND actor_id IS NOT NULL) OR
     (source='WECHAT' AND actor_id IS NULL AND checked_in_at IS NOT NULL));

-- 运行账号可维护绑定和入口，不能删除凭证表；审计继续沿用原只追加权限。
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='runshang_runtime') THEN
        GRANT SELECT,INSERT,UPDATE ON activity_wechat_binding,activity_checkin_link TO runshang_runtime;
        REVOKE DELETE,TRUNCATE ON activity_wechat_binding,activity_checkin_link FROM runshang_runtime;
    END IF;
END;
$$;
