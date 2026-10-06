-- 问卷复制后独立保存，有答卷后禁止改题由应用控制；答卷只追加，重复实名由员工明确核对。
CREATE TABLE activity_survey (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),project_id UUID NOT NULL,activity_id UUID NOT NULL,
    name VARCHAR(160) NOT NULL,target_kind VARCHAR(16) NOT NULL CHECK(target_kind IN ('ACTIVITY','COURSE','LECTURER')),
    agenda_id UUID,questions JSONB NOT NULL,enabled BOOLEAN NOT NULL DEFAULT true,revision BIGINT NOT NULL DEFAULT 0,
    UNIQUE(project_id,activity_id,id),FOREIGN KEY(project_id,activity_id) REFERENCES project_activity(project_id,id),
    FOREIGN KEY(project_id,activity_id,agenda_id) REFERENCES activity_agenda(project_id,activity_id,id),
    CHECK((target_kind='ACTIVITY' AND agenda_id IS NULL) OR (target_kind<>'ACTIVITY' AND agenda_id IS NOT NULL))
);
CREATE TABLE evaluation_response (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),project_id UUID NOT NULL,activity_id UUID NOT NULL,survey_id UUID NOT NULL,
    respondent_name VARCHAR(100) NOT NULL DEFAULT '',phone VARCHAR(40) NOT NULL DEFAULT '',roster_id UUID,
    answers JSONB NOT NULL,actor_id UUID NOT NULL REFERENCES iam_employee(id),created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    FOREIGN KEY(project_id,activity_id,survey_id) REFERENCES activity_survey(project_id,activity_id,id),
    FOREIGN KEY(project_id,activity_id,roster_id) REFERENCES activity_roster(project_id,activity_id,id)
);
CREATE INDEX idx_evaluation_survey ON evaluation_response(survey_id,created_at,id);
CREATE TABLE evaluation_feedback (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),project_id UUID NOT NULL,activity_id UUID NOT NULL,survey_id UUID NOT NULL,
    feedback_date DATE NOT NULL,channel VARCHAR(100) NOT NULL,notes VARCHAR(2000) NOT NULL,
    actor_id UUID NOT NULL REFERENCES iam_employee(id),created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    FOREIGN KEY(project_id,activity_id,survey_id) REFERENCES activity_survey(project_id,activity_id,id)
);
-- 线上匹配仅在当前活动，无法唯一匹配时保留待处理；未关联正式名单不计出勤。
CREATE TABLE online_participation (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),project_id UUID NOT NULL,activity_id UUID NOT NULL,
    name VARCHAR(100) NOT NULL,phone VARCHAR(40) NOT NULL DEFAULT '',enterprise_name VARCHAR(160) NOT NULL DEFAULT '',
    meeting_account VARCHAR(160) NOT NULL DEFAULT '',entered_at TIMESTAMPTZ NOT NULL,left_at TIMESTAMPTZ NOT NULL,
    minutes INTEGER NOT NULL CHECK(minutes>=0),roster_id UUID,revision BIGINT NOT NULL DEFAULT 0,
    actor_id UUID NOT NULL REFERENCES iam_employee(id),created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    FOREIGN KEY(project_id,activity_id) REFERENCES project_activity(project_id,id),
    FOREIGN KEY(project_id,activity_id,roster_id) REFERENCES activity_roster(project_id,activity_id,id),CHECK(left_at>=entered_at)
);
CREATE TRIGGER trg_evaluation_immutable BEFORE UPDATE OR DELETE ON evaluation_response FOR EACH ROW EXECUTE FUNCTION reject_audit_mutation();
CREATE TRIGGER trg_evaluation_no_truncate BEFORE TRUNCATE ON evaluation_response FOR EACH STATEMENT EXECUTE FUNCTION reject_audit_mutation();
CREATE TRIGGER trg_feedback_immutable BEFORE UPDATE OR DELETE ON evaluation_feedback FOR EACH ROW EXECUTE FUNCTION reject_audit_mutation();
CREATE TRIGGER trg_feedback_no_truncate BEFORE TRUNCATE ON evaluation_feedback FOR EACH STATEMENT EXECUTE FUNCTION reject_audit_mutation();
ALTER TABLE evaluation_response ENABLE ALWAYS TRIGGER trg_evaluation_immutable;
ALTER TABLE evaluation_response ENABLE ALWAYS TRIGGER trg_evaluation_no_truncate;
ALTER TABLE evaluation_feedback ENABLE ALWAYS TRIGGER trg_feedback_immutable;
ALTER TABLE evaluation_feedback ENABLE ALWAYS TRIGGER trg_feedback_no_truncate;
DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='runshang_runtime') THEN
        GRANT SELECT,INSERT,UPDATE ON activity_survey,online_participation TO runshang_runtime;
        REVOKE DELETE,TRUNCATE ON activity_survey,online_participation FROM runshang_runtime;
        GRANT SELECT,INSERT ON evaluation_response,evaluation_feedback TO runshang_runtime;
        REVOKE UPDATE,DELETE,TRUNCATE ON evaluation_response,evaluation_feedback FROM runshang_runtime;
    END IF;
END $$;
