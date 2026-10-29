-- 文件删除只追加回收状态，不删除私有对象、原版本或历史引用；恢复使用独立修订号防止旧窗口覆盖。
ALTER TABLE material_file_version ADD COLUMN deleted_at timestamptz,
    ADD COLUMN deleted_by uuid REFERENCES iam_employee(id),
    ADD COLUMN recycle_revision bigint NOT NULL DEFAULT 0;
ALTER TABLE resource_file_version ADD COLUMN deleted_at timestamptz,
    ADD COLUMN deleted_by uuid REFERENCES iam_employee(id),
    ADD COLUMN recycle_revision bigint NOT NULL DEFAULT 0;
CREATE INDEX material_file_recycle_idx ON material_file_version(deleted_at DESC,id) WHERE deleted_at IS NOT NULL;
CREATE INDEX resource_file_recycle_idx ON resource_file_version(deleted_at DESC,id) WHERE deleted_at IS NOT NULL;

-- 原版本仍不可改写、物理删除或清空；只允许受控切换回收状态，并严格递增独立修订号。
CREATE FUNCTION guard_file_version_recycle() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP <> 'UPDATE' THEN
        RAISE EXCEPTION 'file versions are immutable';
    END IF;
    IF (to_jsonb(NEW) - ARRAY['deleted_at','deleted_by','recycle_revision'])
            IS DISTINCT FROM (to_jsonb(OLD) - ARRAY['deleted_at','deleted_by','recycle_revision'])
            OR NEW.recycle_revision <> OLD.recycle_revision + 1
            OR (NEW.deleted_at IS NULL) = (OLD.deleted_at IS NULL)
            OR (NEW.deleted_at IS NULL) <> (NEW.deleted_by IS NULL) THEN
        RAISE EXCEPTION 'only a versioned recycle-state transition is permitted';
    END IF;
    RETURN NEW;
END;
$$;
DROP TRIGGER trg_material_version_immutable ON material_file_version;
CREATE TRIGGER trg_material_version_immutable BEFORE UPDATE OR DELETE ON material_file_version
    FOR EACH ROW EXECUTE FUNCTION guard_file_version_recycle();
ALTER TABLE material_file_version ENABLE ALWAYS TRIGGER trg_material_version_immutable;
DROP TRIGGER trg_resource_file_immutable ON resource_file_version;
CREATE TRIGGER trg_resource_file_immutable BEFORE UPDATE OR DELETE ON resource_file_version
    FOR EACH ROW EXECUTE FUNCTION guard_file_version_recycle();
ALTER TABLE resource_file_version ENABLE ALWAYS TRIGGER trg_resource_file_immutable;
DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='runshang_runtime') THEN
        GRANT UPDATE(deleted_at,deleted_by,recycle_revision) ON material_file_version,resource_file_version TO runshang_runtime;
    END IF;
END $$;
