-- 课件按不可变文件版本关联到议程材料；复用私有对象，不复制字节或覆盖历史版本。
ALTER TABLE material_file_version ADD COLUMN source_resource_file_id UUID REFERENCES resource_file_version(id);
ALTER TABLE material_file_version ADD COLUMN source_material_version_id UUID REFERENCES material_file_version(id);
ALTER TABLE material_file_version DROP CONSTRAINT material_file_version_object_key_key;
CREATE UNIQUE INDEX uq_original_material_object ON material_file_version(object_key)
    WHERE source_resource_file_id IS NULL AND source_material_version_id IS NULL;
CREATE UNIQUE INDEX uq_material_resource_reference ON material_file_version(material_id,source_resource_file_id)
    WHERE source_resource_file_id IS NOT NULL;
CREATE UNIQUE INDEX uq_material_version_reference ON material_file_version(material_id,source_material_version_id)
    WHERE source_material_version_id IS NOT NULL;
CREATE INDEX idx_courseware_resource_usage ON material_file_version(source_resource_file_id);
CREATE INDEX idx_courseware_material_usage ON material_file_version(source_material_version_id);

-- 文件历史仍只追加且禁止物理删除。对象回收必须同时检查资源与材料两个版本表的引用。
COMMENT ON COLUMN material_file_version.source_resource_file_id IS '明确选入项目的共享课件版本；不扩大资源快照的时间授权';
COMMENT ON COLUMN material_file_version.source_material_version_id IS '复用既有项目课件的原始版本；每次选择复核来源项目权限';
