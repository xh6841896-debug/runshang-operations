-- 员工个人日程永久保存于数据库，所有读写以服务端会话所有人为条件，不复用会过期的草稿。
CREATE TABLE employee_calendar_event (
    id uuid PRIMARY KEY,
    employee_id uuid NOT NULL REFERENCES iam_employee(id),
    title varchar(160) NOT NULL CHECK (length(btrim(title)) > 0),
    start_date date NOT NULL,
    end_date date NOT NULL CHECK (end_date >= start_date),
    color varchar(16) NOT NULL CHECK (color IN ('primary', 'success', 'warning', 'danger')),
    revision bigint NOT NULL DEFAULT 1 CHECK (revision > 0),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX employee_calendar_event_owner_dates ON employee_calendar_event(employee_id, start_date, end_date);

-- 与既有迁移相同，仅授予受限应用角色业务表读写权，不提升数据库管理权限。
DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'runshang_runtime') THEN
        GRANT SELECT, INSERT, UPDATE, DELETE ON employee_calendar_event TO runshang_runtime;
    END IF;
END $$;
