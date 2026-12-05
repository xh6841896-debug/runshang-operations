-- 旧图片保留原有画幅，收藏和缩略图字段兼容历史记录。
ALTER TABLE ai_image_job
    DROP CONSTRAINT ai_image_job_kind_check,
    DROP CONSTRAINT ai_image_job_format_check,
    ALTER COLUMN format TYPE varchar(20),
    ADD CONSTRAINT ai_image_job_kind_check CHECK (kind IN ('GENERATE','EDIT','SPLIT','UPSCALE')),
    ADD CONSTRAINT ai_image_job_format_check CHECK (format IN ('LANDSCAPE','PORTRAIT','SQUARE','ORIGINAL','FOUR_THREE','THREE_FOUR','THREE_TWO','TWO_THREE','ULTRAWIDE','CUSTOM')),
    ADD COLUMN options jsonb NOT NULL DEFAULT '{}',
    ADD COLUMN favorite boolean NOT NULL DEFAULT false,
    ADD COLUMN thumbnail_key varchar(200);
CREATE INDEX ai_image_job_gallery ON ai_image_job(created_by,created_at DESC,id DESC) WHERE status='SUCCEEDED';

-- 同一张图库图片在同一项目只归档一次；项目文件拥有独立的私有对象和版本审计。
ALTER TABLE project_material ADD COLUMN ai_image_job_id uuid REFERENCES ai_image_job(id);
CREATE UNIQUE INDEX project_material_ai_image_unique ON project_material(project_id,ai_image_job_id) WHERE ai_image_job_id IS NOT NULL;
