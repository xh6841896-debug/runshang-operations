-- 报名草稿与不可变发布历史分开保存，历史提交保留当时字段和数据，不随后续改版重解释。
CREATE TABLE activity_registration_page (
    activity_id uuid PRIMARY KEY REFERENCES project_activity(id),
    project_id uuid NOT NULL REFERENCES project_record(id),
    draft jsonb NOT NULL CHECK (jsonb_typeof(draft)='object'),
    revision bigint NOT NULL DEFAULT 1,
    published_version integer NOT NULL DEFAULT 0,
    updated_by uuid NOT NULL REFERENCES iam_employee(id),
    updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE activity_registration_page_version (
    activity_id uuid NOT NULL REFERENCES project_activity(id),
    version integer NOT NULL CHECK (version>0),
    definition jsonb NOT NULL CHECK (jsonb_typeof(definition)='object'),
    published_by uuid NOT NULL REFERENCES iam_employee(id),
    published_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY(activity_id,version)
);
CREATE TABLE registration_page_template (
    id uuid PRIMARY KEY,
    department_id uuid NOT NULL REFERENCES iam_department(id),
    name varchar(100) NOT NULL,
    definition jsonb NOT NULL CHECK (jsonb_typeof(definition)='object'),
    created_by uuid NOT NULL REFERENCES iam_employee(id),
    created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE activity_registration_submission ADD COLUMN page_version integer NOT NULL DEFAULT 0;
ALTER TABLE activity_registration_submission ADD COLUMN page_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE activity_roster ADD COLUMN registration_data jsonb NOT NULL DEFAULT '{}'::jsonb;

-- 共享场地保存可复用底图；活动另存布局副本，任何后续编辑均不能反写其他活动。
CREATE TABLE venue_layout (
    venue_id uuid PRIMARY KEY REFERENCES business_resource(id),
    document jsonb NOT NULL CHECK (jsonb_typeof(document)='object'),
    revision bigint NOT NULL DEFAULT 1,
    updated_by uuid NOT NULL REFERENCES iam_employee(id),
    updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE venue_layout_template (
    id uuid PRIMARY KEY,
    venue_id uuid NOT NULL REFERENCES business_resource(id),
    name varchar(100) NOT NULL,
    document jsonb NOT NULL CHECK (jsonb_typeof(document)='object'),
    created_by uuid NOT NULL REFERENCES iam_employee(id),
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE activity_venue_layout (
    activity_id uuid PRIMARY KEY REFERENCES project_activity(id),
    project_id uuid NOT NULL REFERENCES project_record(id),
    venue_id uuid NOT NULL REFERENCES business_resource(id),
    document jsonb NOT NULL CHECK (jsonb_typeof(document)='object'),
    revision bigint NOT NULL DEFAULT 1,
    updated_by uuid NOT NULL REFERENCES iam_employee(id),
    updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX registration_template_department ON registration_page_template(department_id,created_at DESC);
CREATE INDEX venue_template_venue ON venue_layout_template(venue_id,created_at DESC);

-- 运行身份只可追加发布历史和模板，不可删除既有版本；权限不依赖迁移账号的默认授权。
DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='runshang_runtime') THEN
        GRANT SELECT,INSERT,UPDATE ON activity_registration_page,venue_layout,activity_venue_layout TO runshang_runtime;
        GRANT SELECT,INSERT ON activity_registration_page_version,registration_page_template,venue_layout_template TO runshang_runtime;
        REVOKE UPDATE,DELETE,TRUNCATE ON activity_registration_page_version,registration_page_template,venue_layout_template FROM runshang_runtime;
    END IF;
END $$;
