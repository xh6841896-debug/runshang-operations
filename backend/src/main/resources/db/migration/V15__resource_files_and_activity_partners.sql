-- 讲师通用资质和场地照片归共享资源，授课聘请依据仍属于独立项目材料。
CREATE TABLE resource_file_version (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),resource_id UUID NOT NULL REFERENCES business_resource(id),
    name VARCHAR(160) NOT NULL,category VARCHAR(100) NOT NULL,object_key VARCHAR(200) NOT NULL UNIQUE,
    filename VARCHAR(160) NOT NULL,content_type VARCHAR(120) NOT NULL,size_bytes BIGINT NOT NULL,
    sha256 VARCHAR(64) NOT NULL,description VARCHAR(1000) NOT NULL,uploaded_by UUID NOT NULL REFERENCES iam_employee(id),
    uploaded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TRIGGER trg_resource_file_immutable BEFORE UPDATE OR DELETE ON resource_file_version FOR EACH ROW EXECUTE FUNCTION reject_audit_mutation();
CREATE TRIGGER trg_resource_file_no_truncate BEFORE TRUNCATE ON resource_file_version FOR EACH STATEMENT EXECUTE FUNCTION reject_audit_mutation();
ALTER TABLE resource_file_version ENABLE ALWAYS TRIGGER trg_resource_file_immutable;
ALTER TABLE resource_file_version ENABLE ALWAYS TRIGGER trg_resource_file_no_truncate;
CREATE TABLE activity_partner (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),project_id UUID NOT NULL,activity_id UUID NOT NULL,
    resource_id UUID NOT NULL REFERENCES business_resource(id),role VARCHAR(16) NOT NULL CHECK(role IN ('HOST','ORGANIZER','COORGANIZER','SUPPORT')),
    duties VARCHAR(1000) NOT NULL DEFAULT '',source VARCHAR(100) NOT NULL DEFAULT '',revision BIGINT NOT NULL DEFAULT 0,
    FOREIGN KEY(project_id,activity_id) REFERENCES project_activity(project_id,id),UNIQUE(activity_id,resource_id,role)
);
CREATE TABLE project_communication (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),project_id UUID NOT NULL REFERENCES project_record(id),
    recipient VARCHAR(200) NOT NULL,channel VARCHAR(100) NOT NULL,occurred_at TIMESTAMPTZ NOT NULL,
    result VARCHAR(2000) NOT NULL,notes VARCHAR(2000) NOT NULL DEFAULT '',actor_id UUID NOT NULL REFERENCES iam_employee(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TRIGGER trg_communication_immutable BEFORE UPDATE OR DELETE ON project_communication FOR EACH ROW EXECUTE FUNCTION reject_audit_mutation();
CREATE TRIGGER trg_communication_no_truncate BEFORE TRUNCATE ON project_communication FOR EACH STATEMENT EXECUTE FUNCTION reject_audit_mutation();
ALTER TABLE project_communication ENABLE ALWAYS TRIGGER trg_communication_immutable;
ALTER TABLE project_communication ENABLE ALWAYS TRIGGER trg_communication_no_truncate;
DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='runshang_runtime') THEN
        GRANT SELECT,INSERT ON resource_file_version,project_communication TO runshang_runtime;
        REVOKE UPDATE,DELETE,TRUNCATE ON resource_file_version,project_communication FROM runshang_runtime;
        GRANT SELECT,INSERT,UPDATE ON activity_partner TO runshang_runtime;
        REVOKE DELETE,TRUNCATE ON activity_partner FROM runshang_runtime;
    END IF;
END $$;
