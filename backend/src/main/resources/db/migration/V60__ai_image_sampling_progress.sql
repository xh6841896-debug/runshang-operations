-- 旧任务及尚未收到步数的任务保留空值。100 表示采样结束，文件可用性仍由任务状态决定。
ALTER TABLE ai_image_job ADD COLUMN sampling_percent smallint CHECK (sampling_percent BETWEEN 0 AND 100);
