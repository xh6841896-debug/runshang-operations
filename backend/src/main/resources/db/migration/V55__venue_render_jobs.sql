-- 渲染任务和不可变几何快照持久化；图片仍放私有对象存储，不依赖浏览器或FC临时磁盘。
CREATE TABLE venue_render_job (
    id uuid PRIMARY KEY,
    venue_id uuid NOT NULL REFERENCES business_resource(id),
    project_id uuid REFERENCES project_record(id),
    activity_id uuid REFERENCES project_activity(id),
    created_by uuid NOT NULL REFERENCES iam_employee(id),
    status varchar(16) NOT NULL CHECK (status IN ('QUEUED','RUNNING','SUCCEEDED','FAILED')),
    scene jsonb NOT NULL,
    object_key varchar(200),
    image_sha256 varchar(64),
    metadata jsonb,
    message varchar(200) NOT NULL DEFAULT '',
    created_at timestamptz NOT NULL DEFAULT now(),
    started_at timestamptz,
    finished_at timestamptz,
    CHECK ((project_id IS NULL) = (activity_id IS NULL)),
    CHECK ((status='SUCCEEDED') = (object_key IS NOT NULL))
);
CREATE INDEX venue_render_scope ON venue_render_job(venue_id,project_id,activity_id,created_at DESC);
-- 全部后端实例共用单任务约束，避免并行调用消耗首轮试用额度。
CREATE UNIQUE INDEX venue_render_one_running ON venue_render_job((1)) WHERE status='RUNNING';
DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='runshang_runtime') THEN
        GRANT SELECT,INSERT,UPDATE ON venue_render_job TO runshang_runtime;
        REVOKE DELETE,TRUNCATE ON venue_render_job FROM runshang_runtime;
    END IF;
END $$;
