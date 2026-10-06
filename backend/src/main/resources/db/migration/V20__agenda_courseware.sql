-- 同一授课安排分别保存聘请依据与课件，课件版本沿用材料文件历史，不覆盖聘请依据。
ALTER TABLE project_material ADD COLUMN agenda_material_kind VARCHAR(16);
UPDATE project_material SET agenda_material_kind='EVIDENCE' WHERE agenda_id IS NOT NULL;
ALTER TABLE project_material ADD CONSTRAINT ck_agenda_material_kind CHECK (
    (agenda_id IS NULL AND agenda_material_kind IS NULL) OR
    (agenda_id IS NOT NULL AND agenda_material_kind IS NOT NULL AND agenda_material_kind IN ('EVIDENCE','COURSEWARE'))
);
DROP INDEX uq_lecturer_evidence;
CREATE UNIQUE INDEX uq_agenda_material_kind ON project_material(agenda_id,agenda_material_kind) WHERE agenda_id IS NOT NULL;
-- 只为尚可编辑的项目补充课件收集项，不改变已关闭项目的验收材料。
INSERT INTO project_material(project_id,activity_id,agenda_id,agenda_material_kind,name,required,directory_name,category_id)
SELECT a.project_id,a.activity_id,a.id,'COURSEWARE','课件：'||left(a.name,150),false,'讲师课件',
    (SELECT id FROM material_category WHERE name='过程记录')
FROM activity_agenda a JOIN project_record p ON p.id=a.project_id
WHERE a.lecturer_id IS NOT NULL AND p.status IN ('DRAFT','ACTIVE');
