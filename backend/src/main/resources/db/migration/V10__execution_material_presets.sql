-- 事项级预设与项目级序号分别保存，避免多个事项重复生成或彼此占用同一模板序号。
ALTER TABLE project_material ADD COLUMN work_preset_index INTEGER;
CREATE UNIQUE INDEX uq_material_work_preset ON project_material(project_id,work_id,work_preset_index);
