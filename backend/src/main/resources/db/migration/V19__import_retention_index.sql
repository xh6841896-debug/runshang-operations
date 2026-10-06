-- 定时过期清理按到期时间分批定位，避免扫描所有含个人资料的暂存批次。
CREATE INDEX idx_import_batch_expiry ON project_import_batch(expires_at,id);
