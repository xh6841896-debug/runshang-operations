-- 主视觉只保存不可变的私有素材引用；活动素材不能被其他活动或共享底图读取。
CREATE TABLE venue_visual_asset (
    id uuid PRIMARY KEY,
    venue_id uuid NOT NULL REFERENCES business_resource(id),
    project_id uuid REFERENCES project_record(id),
    activity_id uuid REFERENCES project_activity(id),
    object_key varchar(200) NOT NULL UNIQUE,
    content_type varchar(40) NOT NULL CHECK (content_type IN ('image/png','image/jpeg')),
    size_bytes integer NOT NULL CHECK (size_bytes BETWEEN 1 AND 1000000),
    created_by uuid NOT NULL REFERENCES iam_employee(id),
    created_at timestamptz NOT NULL DEFAULT now(),
    CHECK ((project_id IS NULL)=(activity_id IS NULL))
);
CREATE INDEX venue_visual_asset_scope ON venue_visual_asset(venue_id,project_id,activity_id);
DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='runshang_runtime') THEN
        GRANT SELECT,INSERT ON venue_visual_asset TO runshang_runtime;
    END IF;
END $$;
