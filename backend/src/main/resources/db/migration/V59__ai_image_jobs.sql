-- GPU任务独立于项目档案，按发起员工隔离输入、历史和私有产物。
CREATE TABLE ai_image_job (
    id uuid PRIMARY KEY,
    created_by uuid NOT NULL REFERENCES iam_employee(id),
    kind varchar(10) NOT NULL CHECK (kind IN ('GENERATE','EDIT','SPLIT')),
    prompt varchar(2000) NOT NULL,
    format varchar(12) NOT NULL CHECK (format IN ('LANDSCAPE','PORTRAIT','SQUARE')),
    megapixels integer NOT NULL CHECK (megapixels IN (4,16)),
    source_key varchar(200),
    status varchar(10) NOT NULL CHECK (status IN ('QUEUED','RUNNING','SUCCEEDED','FAILED')),
    lease uuid,
    lease_until timestamptz,
    image_key varchar(200),
    psd_key varchar(200),
    created_at timestamptz NOT NULL DEFAULT now(),
    finished_at timestamptz,
    failure varchar(40),
    CHECK ((kind = 'GENERATE') = (source_key IS NULL)),
    CHECK ((status = 'RUNNING') = (lease IS NOT NULL AND lease_until IS NOT NULL)),
    CHECK ((status = 'SUCCEEDED') = (image_key IS NOT NULL)),
    CHECK (psd_key IS NULL OR kind = 'SPLIT')
);
CREATE INDEX ai_image_job_owner ON ai_image_job(created_by,created_at DESC);
CREATE INDEX ai_image_job_queue ON ai_image_job(created_at) WHERE status='QUEUED';
-- 多个连接也只能领取一个GPU任务；领取事务不等待模型推理。
CREATE UNIQUE INDEX ai_image_job_single_gpu ON ai_image_job((1)) WHERE status='RUNNING';
DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='runshang_runtime') THEN
        GRANT SELECT,INSERT,UPDATE ON ai_image_job TO runshang_runtime;
        REVOKE DELETE,TRUNCATE ON ai_image_job FROM runshang_runtime;
    END IF;
END $$;
