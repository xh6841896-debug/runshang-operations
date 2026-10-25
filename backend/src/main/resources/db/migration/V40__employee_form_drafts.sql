-- 表单草稿只归当前员工所有，独立于正式业务记录；修订号防止多个窗口互相覆盖。
CREATE TABLE employee_form_draft (
    employee_id uuid NOT NULL REFERENCES iam_employee(id),
    draft_key varchar(160) NOT NULL,
    content jsonb NOT NULL CHECK (jsonb_typeof(content) = 'object'),
    revision bigint NOT NULL DEFAULT 1,
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (employee_id, draft_key)
);
DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='runshang_runtime') THEN
        GRANT SELECT, INSERT, UPDATE, DELETE ON employee_form_draft TO runshang_runtime;
    END IF;
END $$;
