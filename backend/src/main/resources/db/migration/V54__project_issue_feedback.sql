-- 成员反馈复用问题记录；来源字段仅由受授权的反馈、转任务接口写入，不授予成员计划维护权。
ALTER TABLE project_work ADD COLUMN reported_by UUID REFERENCES iam_employee(id);
ALTER TABLE project_work ADD COLUMN source_issue_id UUID;
ALTER TABLE project_work ADD CONSTRAINT fk_work_source_issue FOREIGN KEY(project_id,source_issue_id) REFERENCES project_work(project_id,id);
ALTER TABLE project_work ADD CONSTRAINT ck_work_feedback_kind CHECK(reported_by IS NULL OR kind='ISSUE');
ALTER TABLE project_work ADD CONSTRAINT ck_work_source_issue_kind CHECK(source_issue_id IS NULL OR kind='TASK');
-- 同一反馈只生成一个正式任务；原问题与任务各自保留状态，转任务不代表问题已经解决。
CREATE UNIQUE INDEX uq_work_source_issue ON project_work(source_issue_id) WHERE source_issue_id IS NOT NULL;
