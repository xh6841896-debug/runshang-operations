-- 同一场地与活动范围内按扫描后内容去重；历史图片不回填猜测哈希，成功渲染不参与回收。
ALTER TABLE venue_visual_asset ADD COLUMN content_sha256 varchar(64);
ALTER TABLE venue_visual_asset ADD COLUMN retired_at timestamptz;
ALTER TABLE venue_visual_asset ADD COLUMN last_used_at timestamptz NOT NULL DEFAULT now();
CREATE UNIQUE INDEX venue_visual_asset_content ON venue_visual_asset
  (venue_id,COALESCE(project_id,'00000000-0000-0000-0000-000000000000'::uuid),COALESCE(activity_id,'00000000-0000-0000-0000-000000000000'::uuid),content_sha256)
  WHERE content_sha256 IS NOT NULL AND retired_at IS NULL;
DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='runshang_runtime') THEN
        -- 迁移角色默认授予整表UPDATE；先撤回，素材范围、内容与存储键必须保持不可变。
        REVOKE UPDATE ON venue_visual_asset FROM runshang_runtime;
        GRANT UPDATE(retired_at,last_used_at),DELETE ON venue_visual_asset TO runshang_runtime;
    END IF;
END $$;
