-- 普通上传保留用户选择的相对路径；旧数据及从资源关联的文件不伪造来源路径。
ALTER TABLE material_file_version ADD COLUMN original_path varchar(1000);

-- 旧送审记录继续留作审计，已作废版本不算当前可用材料。
CREATE INDEX material_review_void_file_idx ON material_review_event(version_id) WHERE action='VOID';

-- 普通材料收集状态与当前可下载的原件一致，已豁免和历史补充保持原有规则。
WITH collected AS (
    SELECT m.id, CASE WHEN EXISTS (
        SELECT 1 FROM material_file_version f
        WHERE f.project_id=m.project_id AND f.material_id=m.id AND f.deleted_at IS NULL AND f.purged_at IS NULL
          AND NOT EXISTS (SELECT 1 FROM material_review_event r WHERE r.version_id=f.id AND r.action='VOID')
    ) THEN 'COMPLETED' ELSE 'MISSING' END AS status
    FROM project_material m
    WHERE NOT m.supplementary AND m.status<>'EXEMPT' AND m.agenda_material_kind IS DISTINCT FROM 'EVIDENCE'
      AND NOT EXISTS (SELECT 1 FROM material_category c WHERE c.id=m.category_id AND c.name='讲师聘请依据')
)
UPDATE project_material m SET status=collected.status,revision=m.revision+1,updated_at=now()
FROM collected WHERE collected.id=m.id AND m.status<>collected.status;
