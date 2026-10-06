-- 对象键不由客户端指定，版本及送审事件只追加；当前定稿指针由材料清单保存。
CREATE TABLE material_file_version (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES project_record(id),
    material_id UUID NOT NULL,
    version INTEGER NOT NULL CHECK(version>0),
    object_key VARCHAR(200) NOT NULL UNIQUE,
    filename VARCHAR(160) NOT NULL,
    content_type VARCHAR(120) NOT NULL,
    size_bytes BIGINT NOT NULL CHECK(size_bytes>0),
    sha256 VARCHAR(64) NOT NULL,
    uploaded_by UUID NOT NULL REFERENCES iam_employee(id),
    uploaded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    description VARCHAR(1000) NOT NULL,
    UNIQUE(project_id,material_id,id),
    UNIQUE(material_id,version),
    FOREIGN KEY(project_id,material_id) REFERENCES project_material(project_id,id)
);
ALTER TABLE project_material ADD COLUMN final_version_id UUID;
ALTER TABLE project_material ADD COLUMN finalized_by UUID REFERENCES iam_employee(id);
ALTER TABLE project_material ADD COLUMN finalized_at TIMESTAMPTZ;
ALTER TABLE project_material ADD COLUMN supplementary BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE project_material ADD COLUMN material_date DATE;
ALTER TABLE project_material ADD COLUMN supplement_reason VARCHAR(1000) NOT NULL DEFAULT '';
ALTER TABLE project_material ADD FOREIGN KEY(project_id,id,final_version_id) REFERENCES material_file_version(project_id,material_id,id);
CREATE TABLE material_review_event (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL,
    material_id UUID NOT NULL,
    version_id UUID NOT NULL,
    action VARCHAR(16) NOT NULL CHECK(action IN ('SUBMITTED','FEEDBACK','VOID')),
    recipient VARCHAR(200) NOT NULL DEFAULT '',
    feedback VARCHAR(3000) NOT NULL DEFAULT '',
    resolution VARCHAR(3000) NOT NULL DEFAULT '',
    occurred_on DATE NOT NULL,
    actor_id UUID NOT NULL REFERENCES iam_employee(id),
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    FOREIGN KEY(project_id,material_id,version_id) REFERENCES material_file_version(project_id,material_id,id)
);
-- 运行账号无法改写文件历史或审阅历史；只允许生成新的记录。
CREATE TRIGGER trg_material_version_immutable BEFORE UPDATE OR DELETE ON material_file_version FOR EACH ROW EXECUTE FUNCTION reject_audit_mutation();
CREATE TRIGGER trg_material_version_no_truncate BEFORE TRUNCATE ON material_file_version FOR EACH STATEMENT EXECUTE FUNCTION reject_audit_mutation();
CREATE TRIGGER trg_material_review_immutable BEFORE UPDATE OR DELETE ON material_review_event FOR EACH ROW EXECUTE FUNCTION reject_audit_mutation();
CREATE TRIGGER trg_material_review_no_truncate BEFORE TRUNCATE ON material_review_event FOR EACH STATEMENT EXECUTE FUNCTION reject_audit_mutation();
ALTER TABLE material_file_version ENABLE ALWAYS TRIGGER trg_material_version_immutable;
ALTER TABLE material_file_version ENABLE ALWAYS TRIGGER trg_material_version_no_truncate;
ALTER TABLE material_review_event ENABLE ALWAYS TRIGGER trg_material_review_immutable;
ALTER TABLE material_review_event ENABLE ALWAYS TRIGGER trg_material_review_no_truncate;
DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='runshang_runtime') THEN
        GRANT SELECT,INSERT ON material_file_version,material_review_event TO runshang_runtime;
        REVOKE UPDATE,DELETE,TRUNCATE ON material_file_version,material_review_event FROM runshang_runtime;
    END IF;
END $$;
