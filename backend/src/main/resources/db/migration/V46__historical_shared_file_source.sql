-- 历史课件共享引用已扫描、已定稿的项目文件对象，不复制字节；来源版本永久保留以便追溯。
ALTER TABLE resource_file_version ADD COLUMN source_material_version_id uuid REFERENCES material_file_version(id);
CREATE UNIQUE INDEX resource_file_historical_source_idx ON resource_file_version(resource_id,source_material_version_id)
    WHERE source_material_version_id IS NOT NULL;
