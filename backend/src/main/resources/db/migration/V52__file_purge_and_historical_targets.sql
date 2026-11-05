-- 永久清空只追加不可恢复的墓碑，版本与审计外键继续保留；共享对象仍按其他引用决定是否释放。
ALTER TABLE material_file_version ADD COLUMN purged_at timestamptz;
ALTER TABLE resource_file_version ADD COLUMN purged_at timestamptz;
ALTER TABLE material_file_version ADD CONSTRAINT material_purge_requires_trash CHECK (purged_at IS NULL OR deleted_at IS NOT NULL);
ALTER TABLE resource_file_version ADD CONSTRAINT resource_purge_requires_trash CHECK (purged_at IS NULL OR deleted_at IS NOT NULL);

CREATE OR REPLACE FUNCTION guard_file_version_recycle() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP <> 'UPDATE' THEN RAISE EXCEPTION 'file versions are immutable'; END IF;
    IF OLD.purged_at IS NOT NULL OR NEW.recycle_revision <> OLD.recycle_revision + 1
       OR (to_jsonb(NEW) - ARRAY['deleted_at','deleted_by','recycle_revision','purged_at'])
          IS DISTINCT FROM (to_jsonb(OLD) - ARRAY['deleted_at','deleted_by','recycle_revision','purged_at'])
       OR NOT (
          (NEW.purged_at IS NULL AND (NEW.deleted_at IS NULL) <> (OLD.deleted_at IS NULL)
           AND (NEW.deleted_at IS NULL) = (NEW.deleted_by IS NULL))
          OR (NEW.purged_at IS NOT NULL AND OLD.deleted_at IS NOT NULL
              AND NEW.deleted_at = OLD.deleted_at AND NEW.deleted_by = OLD.deleted_by)
       ) THEN RAISE EXCEPTION 'only a versioned trash, restore or purge transition is permitted'; END IF;
    RETURN NEW;
END;
$$;

INSERT INTO iam_permission(code,resource,action,description) VALUES
 ('project:file:purge','project_file','purge','永久清空项目文件回收站'),
 ('resource:file:purge','resource_file','purge','永久清空共享资源文件回收站') ON CONFLICT(code) DO NOTHING;
-- 新增不可逆动作仅默认授予系统管理员，其他角色由管理员明确配置。
INSERT INTO iam_role_permission(role_id,permission_id)
 SELECT r.id,p.id FROM iam_role r CROSS JOIN iam_permission p
 WHERE r.code='SYSTEM_ADMIN' AND p.code IN ('project:file:purge','resource:file:purge') ON CONFLICT DO NOTHING;
UPDATE iam_employee SET security_version=security_version+1
 WHERE id IN (SELECT er.employee_id FROM iam_employee_role er JOIN iam_role r ON r.id=er.role_id WHERE r.code='SYSTEM_ADMIN');
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='runshang_runtime') THEN
  GRANT UPDATE(purged_at) ON material_file_version,resource_file_version TO runshang_runtime;
 END IF;
END $$;
