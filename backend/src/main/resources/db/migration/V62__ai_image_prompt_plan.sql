-- 文案方案与成图共用租约队列，方案完成时不产生图像对象，也不会进入个人图库。
ALTER TABLE ai_image_job
    DROP CONSTRAINT ai_image_job_status_check,
    ADD CONSTRAINT ai_image_job_status_check CHECK (status IN ('QUEUED','RUNNING','SUCCEEDED','FAILED','PLANNED')),
    ADD COLUMN plan_text varchar(3000),
    ADD COLUMN plan_copy varchar(2000),
    ADD CONSTRAINT ai_image_job_plan_text_check CHECK ((status='PLANNED') = (plan_text IS NOT NULL));
