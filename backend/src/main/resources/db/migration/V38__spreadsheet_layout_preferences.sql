-- 表格模板偏好按员工和业务类型隔离，不改变业务数据的项目、部门授权范围。
CREATE TABLE spreadsheet_layout_preference (
    employee_id uuid NOT NULL REFERENCES iam_employee(id),
    kind varchar(24) NOT NULL,
    configuration jsonb NOT NULL CHECK (jsonb_typeof(configuration)='object'),
    revision bigint NOT NULL DEFAULT 1,
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY(employee_id,kind)
);
DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='runshang_runtime') THEN
        GRANT SELECT,INSERT,UPDATE ON spreadsheet_layout_preference TO runshang_runtime;
    END IF;
END $$;
