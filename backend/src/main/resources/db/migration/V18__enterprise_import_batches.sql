-- 管理员的企业主档导入没有项目上下文；其他导入必须继续同时绑定项目和活动。
ALTER TABLE project_import_batch ALTER COLUMN project_id DROP NOT NULL;
ALTER TABLE project_import_batch ALTER COLUMN activity_id DROP NOT NULL;
ALTER TABLE project_import_batch DROP CONSTRAINT project_import_batch_kind_check;
ALTER TABLE project_import_batch ADD CHECK(kind IN ('ROSTER','ATTENDANCE','ONLINE','EVALUATION','ENTERPRISE'));
ALTER TABLE project_import_batch ADD CHECK((kind='ENTERPRISE' AND project_id IS NULL AND activity_id IS NULL)
    OR (kind<>'ENTERPRISE' AND project_id IS NOT NULL AND activity_id IS NOT NULL));
