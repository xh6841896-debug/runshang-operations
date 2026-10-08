-- 活动业务类型允许按需输入，举办方式单独约束；历史线上/混合活动保留原有方式。
ALTER TABLE project_activity ADD COLUMN delivery_mode VARCHAR(16) NOT NULL DEFAULT 'OFFLINE'
    CHECK (delivery_mode IN ('OFFLINE','ONLINE','HYBRID'));
UPDATE project_activity SET delivery_mode=kind WHERE kind IN ('ONLINE','HYBRID');
ALTER TABLE project_activity DROP CONSTRAINT project_activity_kind_check;
ALTER TABLE project_activity ALTER COLUMN kind TYPE VARCHAR(100);
UPDATE project_activity SET kind=CASE kind WHEN 'TRAINING' THEN '集中培训' WHEN 'VISIT' THEN '上门辅导'
    WHEN 'ONLINE' THEN '培训' WHEN 'HYBRID' THEN '培训' ELSE kind END;
ALTER TABLE project_activity ADD CONSTRAINT project_activity_kind_check CHECK (length(trim(kind))>0);
-- 不追溯修改旧零容量的业务含义；新建活动通过 NULL 明确表示人数不限。
ALTER TABLE project_activity ALTER COLUMN capacity DROP NOT NULL;
