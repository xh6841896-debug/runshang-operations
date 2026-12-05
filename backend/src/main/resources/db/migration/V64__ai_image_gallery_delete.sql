-- 删除只撤回个人成图的访问；历史任务和已归档项目材料仍保留各自的文件引用。
ALTER TABLE ai_image_job
    ADD COLUMN deleted_at timestamptz,
    ADD CONSTRAINT ai_image_job_deleted_only_result_check
        CHECK (deleted_at IS NULL OR status='SUCCEEDED');
