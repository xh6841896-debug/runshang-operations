-- 只新增可空关联，历史任务保持原样；活动和材料的复合外键阻止跨项目拼接。
ALTER TABLE project_work ADD COLUMN activity_id UUID;
ALTER TABLE project_work ADD COLUMN enterprise_id UUID REFERENCES business_resource(id);
ALTER TABLE project_work ADD COLUMN material_id UUID;
ALTER TABLE project_work ADD CONSTRAINT fk_task_activity
    FOREIGN KEY(project_id,activity_id) REFERENCES project_activity(project_id,id);
ALTER TABLE project_work ADD CONSTRAINT fk_task_material
    FOREIGN KEY(project_id,material_id) REFERENCES project_material(project_id,id);
-- 企业是共享主档，类型、启用状态及使用快照由授权服务校验；扩展关联仅用于任务。
ALTER TABLE project_work ADD CONSTRAINT ck_task_business_relations
    CHECK(kind='TASK' OR (activity_id IS NULL AND enterprise_id IS NULL AND material_id IS NULL));
