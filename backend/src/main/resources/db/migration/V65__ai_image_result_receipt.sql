-- 保存首次成功回传的租约凭据，工作机断线后补传时只确认已保存结果，不重新发布。
ALTER TABLE ai_image_job
    ADD COLUMN result_receipt uuid,
    ADD CONSTRAINT ai_image_job_result_receipt_check
        CHECK (result_receipt IS NULL OR status IN ('SUCCEEDED','PLANNED'));
