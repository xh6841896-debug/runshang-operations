-- 来源模板快照继续不可变，项目自身模块调整单独保存；NULL 表示完全继承创建时快照。
ALTER TABLE project_record ADD COLUMN enabled_modules JSONB;
ALTER TABLE project_record ADD CONSTRAINT ck_project_modules_array CHECK(enabled_modules IS NULL OR jsonb_typeof(enabled_modules)='array');
