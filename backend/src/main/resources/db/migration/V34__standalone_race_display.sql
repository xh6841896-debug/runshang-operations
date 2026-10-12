-- 比赛场次独立于项目创建；部门和创建人定义访问范围，项目仅作为可选归档关联。
CREATE TABLE race_session (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name varchar(160) NOT NULL,
    department_id uuid NOT NULL REFERENCES iam_department(id),
    created_by uuid NOT NULL REFERENCES iam_employee(id),
    project_id uuid REFERENCES project_record(id),
    state jsonb NOT NULL CHECK (jsonb_typeof(state)='object'),
    revision bigint NOT NULL DEFAULT 0 CHECK (revision>=0),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX race_session_department_time_idx ON race_session(department_id,updated_at DESC,id);

-- 每笔控制指令都有独立标识和内容摘要，网络重试不会再次加分；记录只追加。
CREATE TABLE race_command (
    race_id uuid NOT NULL REFERENCES race_session(id),
    command_id uuid NOT NULL,
    payload_hash varchar(64) NOT NULL,
    revision bigint NOT NULL,
    action varchar(20) NOT NULL,
    phase varchar(12) NOT NULL,
    team_name varchar(32),
    delta integer,
    actor_employee_id uuid NOT NULL REFERENCES iam_employee(id),
    reason varchar(1000) NOT NULL DEFAULT '',
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (race_id,command_id)
);

-- 主视觉沿用扫描、重编码和私有对象存储；数据库只保存随机对象键及文件元数据。
CREATE TABLE race_background (
    id uuid PRIMARY KEY,
    race_id uuid NOT NULL REFERENCES race_session(id),
    screen varchar(5) NOT NULL CHECK (screen IN ('left','right')),
    object_key varchar(300) NOT NULL UNIQUE,
    filename varchar(160) NOT NULL,
    content_type varchar(40) NOT NULL CHECK (content_type IN ('image/png','image/jpeg')),
    size_bytes bigint NOT NULL CHECK (size_bytes>0),
    sha256 varchar(64) NOT NULL,
    uploaded_by uuid NOT NULL REFERENCES iam_employee(id),
    uploaded_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX race_background_session_idx ON race_background(race_id,id);

-- 独立权限不扩大项目或共享资源权限；具体场次仍由服务端执行部门、创建人及关联项目校验。
INSERT INTO iam_permission(code,resource,action,description) VALUES
    ('race:read','race','read','查看授权范围内赛事场次与大屏'),
    ('race:manage','race','manage','创建赛事场次及控制授权范围内大屏');
INSERT INTO iam_role_permission(role_id,permission_id)
SELECT r.id,p.id FROM iam_role r CROSS JOIN iam_permission p
WHERE p.code='race:read' AND r.code IN ('SYSTEM_ADMIN','CHAIRMAN','COMPANY_LEADER','DEPARTMENT_MANAGER','PROJECT_MANAGER','PROJECT_MEMBER');
INSERT INTO iam_role_permission(role_id,permission_id)
SELECT r.id,p.id FROM iam_role r CROSS JOIN iam_permission p
WHERE p.code='race:manage' AND r.code IN ('SYSTEM_ADMIN','DEPARTMENT_MANAGER','PROJECT_MANAGER','PROJECT_MEMBER');

-- 显式授予最小运行权限，不依赖迁移身份的默认授权；指令及背景元数据只追加。
DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='runshang_runtime') THEN
        GRANT SELECT,INSERT,UPDATE ON race_session TO runshang_runtime;
        REVOKE DELETE,TRUNCATE ON race_session FROM runshang_runtime;
        GRANT SELECT,INSERT ON race_command,race_background TO runshang_runtime;
        REVOKE UPDATE,DELETE,TRUNCATE ON race_command,race_background FROM runshang_runtime;
    END IF;
END $$;
