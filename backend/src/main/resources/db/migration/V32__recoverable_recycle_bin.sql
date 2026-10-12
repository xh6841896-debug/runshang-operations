-- 软删除只记录回收时间和操作者；不级联删除项目、名单、快照、文件或审计，恢复仍保留原业务状态。
ALTER TABLE project_record ADD COLUMN deleted_at timestamptz, ADD COLUMN deleted_by uuid REFERENCES iam_employee(id);
ALTER TABLE business_resource ADD COLUMN deleted_at timestamptz, ADD COLUMN deleted_by uuid REFERENCES iam_employee(id);
ALTER TABLE project_type ADD COLUMN deleted_at timestamptz, ADD COLUMN deleted_by uuid REFERENCES iam_employee(id);
-- 项目必须先取消再回收；数据库约束也阻止旧客户端在回收后直接重新启用项目。
ALTER TABLE project_record ADD CONSTRAINT project_recycle_cancelled CHECK (deleted_at IS NULL OR status='CANCELLED');
CREATE INDEX project_recycle_time_idx ON project_record(deleted_at DESC,id) WHERE deleted_at IS NOT NULL;
CREATE INDEX resource_recycle_time_idx ON business_resource(deleted_at DESC,id) WHERE deleted_at IS NOT NULL;
CREATE INDEX project_type_recycle_time_idx ON project_type(deleted_at DESC,id) WHERE deleted_at IS NOT NULL;
