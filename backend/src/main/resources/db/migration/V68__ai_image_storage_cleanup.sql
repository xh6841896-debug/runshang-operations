-- 保留任务与回执审计记录，用独立时间标记可重试的文件回收进度。
ALTER TABLE ai_image_job ADD COLUMN storage_cleaned_at timestamptz;
CREATE INDEX ai_image_cleanup_queue ON ai_image_job(deleted_at)
    WHERE deleted_at IS NOT NULL AND storage_cleaned_at IS NULL;
