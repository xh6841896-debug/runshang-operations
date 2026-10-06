-- 关闭确认人独立于立项确认人，按用户确认沿用同一模板角色规则；保留每次关闭风险快照。
ALTER TABLE project_record ADD COLUMN close_confirmer_id UUID REFERENCES iam_employee(id);
ALTER TABLE project_record ADD COLUMN closed_by UUID REFERENCES iam_employee(id);
ALTER TABLE project_record ADD COLUMN closed_at TIMESTAMPTZ;
CREATE TABLE project_closure_record (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES project_record(id),
    actor_id UUID NOT NULL REFERENCES iam_employee(id),
    reason VARCHAR(1000) NOT NULL,
    risks JSONB NOT NULL,
    closed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_project_closure_history ON project_closure_record(project_id,closed_at DESC);
CREATE TRIGGER trg_closure_immutable BEFORE UPDATE OR DELETE ON project_closure_record
    FOR EACH ROW EXECUTE FUNCTION reject_audit_mutation();
CREATE TRIGGER trg_closure_no_truncate BEFORE TRUNCATE ON project_closure_record
    FOR EACH STATEMENT EXECUTE FUNCTION reject_audit_mutation();
ALTER TABLE project_closure_record ENABLE ALWAYS TRIGGER trg_closure_immutable;
ALTER TABLE project_closure_record ENABLE ALWAYS TRIGGER trg_closure_no_truncate;
DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='runshang_runtime') THEN
        GRANT SELECT,INSERT ON project_closure_record TO runshang_runtime;
        REVOKE UPDATE,DELETE,TRUNCATE ON project_closure_record FROM runshang_runtime;
    END IF;
END $$;
