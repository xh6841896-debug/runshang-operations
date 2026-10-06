-- 共享资源是业务对象，绝不引用或创建外部人员的后台账号。
CREATE TABLE business_resource (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    kind VARCHAR(16) NOT NULL CHECK(kind IN ('ENTERPRISE','LECTURER','PARTNER','VENUE')),
    name VARCHAR(160) NOT NULL,
    region VARCHAR(100) NOT NULL DEFAULT '',
    credit_code VARCHAR(18),
    profile JSONB NOT NULL,
    status VARCHAR(16) NOT NULL CHECK(status IN ('ACTIVE','DISABLED','REVIEW','MERGED')),
    merged_into UUID REFERENCES business_resource(id),
    revision BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK(credit_code IS NULL OR (kind='ENTERPRISE' AND length(credit_code)=18))
);
CREATE UNIQUE INDEX uq_enterprise_credit ON business_resource(credit_code) WHERE credit_code IS NOT NULL;
CREATE INDEX idx_resource_search ON business_resource(kind,status,region,name);

-- 使用时快照与当前主档分离。企业合并迁移主档引用，但保留 source_resource_id 和原快照。
CREATE TABLE project_resource_usage (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES project_record(id),
    resource_id UUID NOT NULL REFERENCES business_resource(id),
    source_resource_id UUID NOT NULL REFERENCES business_resource(id),
    subject_kind VARCHAR(30) NOT NULL,
    subject_id UUID NOT NULL,
    snapshot JSONB NOT NULL,
    internal_review VARCHAR(1000) NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(project_id,source_resource_id,subject_kind,subject_id)
);
CREATE INDEX idx_resource_usage ON project_resource_usage(resource_id,project_id);
DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='runshang_runtime') THEN
        GRANT SELECT,INSERT,UPDATE ON business_resource,project_resource_usage TO runshang_runtime;
        REVOKE DELETE,TRUNCATE ON business_resource,project_resource_usage FROM runshang_runtime;
    END IF;
END $$;
