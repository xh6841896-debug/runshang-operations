-- 操作原因改为选填，但材料豁免必须继续保留确认员工和确认时间；不改写历史记录或审计权限。
ALTER TABLE project_material DROP CONSTRAINT project_material_check;
ALTER TABLE project_material ADD CONSTRAINT project_material_exemption_actor_check
    CHECK ((status='EXEMPT')=(exempted_by IS NOT NULL AND exempted_at IS NOT NULL));
