-- 自定义资料模块按项目独立保存；历史类型与项目默认为空，不改变既有模块及材料归属。
ALTER TABLE project_type ADD COLUMN custom_modules jsonb NOT NULL DEFAULT '[]'::jsonb CHECK(jsonb_typeof(custom_modules)='array');
ALTER TABLE project_record ADD COLUMN custom_modules jsonb NOT NULL DEFAULT '[]'::jsonb CHECK(jsonb_typeof(custom_modules)='array');
ALTER TABLE project_material ADD COLUMN custom_module_id uuid;
CREATE INDEX project_material_custom_module ON project_material(project_id,custom_module_id);

-- 议程预设值继续保留；自定义类型是展示文字，不用于授予权限或替代讲师关联。
ALTER TABLE activity_agenda DROP CONSTRAINT activity_agenda_kind_check;
ALTER TABLE activity_agenda ALTER COLUMN kind TYPE varchar(100);
ALTER TABLE activity_agenda ADD CONSTRAINT activity_agenda_kind_nonblank CHECK(length(btrim(kind))>0);
