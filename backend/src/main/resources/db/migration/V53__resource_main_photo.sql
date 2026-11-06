-- 主照片仅保存私有文件标识；文件删除后保留来源证据，读取入口仍排除回收及永久清空文件。
ALTER TABLE business_resource ADD COLUMN main_photo_id uuid REFERENCES resource_file_version(id);
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='runshang_runtime') THEN
  GRANT UPDATE(main_photo_id) ON business_resource TO runshang_runtime;
 END IF;
END $$;
