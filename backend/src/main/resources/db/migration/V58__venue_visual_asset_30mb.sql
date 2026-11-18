-- 主视觉入口已允许30MiB，持久化约束须与安全扫描后的服务端上限一致；类型、去重与私有访问限制保持有效。
ALTER TABLE venue_visual_asset DROP CONSTRAINT venue_visual_asset_size_bytes_check;
ALTER TABLE venue_visual_asset ADD CONSTRAINT venue_visual_asset_size_bytes_check
    CHECK (size_bytes BETWEEN 1 AND 31457280);
