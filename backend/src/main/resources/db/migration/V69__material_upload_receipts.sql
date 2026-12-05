-- 同一上传队列条目重试时复用原版本。旧客户端、历史记录和其他归档入口使用空标识。
ALTER TABLE material_file_version ADD COLUMN upload_request_id uuid;
CREATE UNIQUE INDEX material_file_upload_receipt_idx
    ON material_file_version(material_id, uploaded_by, upload_request_id)
    WHERE upload_request_id IS NOT NULL;
COMMENT ON COLUMN material_file_version.upload_request_id IS '同一上传者对同一材料发出一次上传操作的稳定标识';
