-- 历史导入只追加独立定稿材料；原路径用于追溯，稳定导入编号用于断线后安全重试。
ALTER TABLE project_material ADD COLUMN original_path varchar(1000) NOT NULL DEFAULT '';
ALTER TABLE project_material ADD COLUMN archive_import_id uuid;
CREATE UNIQUE INDEX project_material_archive_import_unique ON project_material(project_id,archive_import_id) WHERE archive_import_id IS NOT NULL;
COMMENT ON COLUMN project_material.original_path IS '历史导入原相对路径，不用于拼接磁盘或对象存储地址';
COMMENT ON COLUMN project_material.archive_import_id IS '客户端稳定导入标识，同项目恢复重试不得重复创建材料';
