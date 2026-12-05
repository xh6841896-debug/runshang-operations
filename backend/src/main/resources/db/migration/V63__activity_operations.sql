-- 扩展共享资源导入，项目类导入必须继续绑定真实活动，不能借共享批次提交。
ALTER TABLE project_import_batch DROP CONSTRAINT project_import_batch_kind_check;
ALTER TABLE project_import_batch DROP CONSTRAINT project_import_batch_check;
ALTER TABLE project_import_batch ADD CHECK(kind IN ('ROSTER','ATTENDANCE','ONLINE','EVALUATION','ENTERPRISE','LECTURER','VENUE'));
ALTER TABLE project_import_batch ADD CHECK(
    (kind IN ('ENTERPRISE','LECTURER','VENUE') AND project_id IS NULL AND activity_id IS NULL)
    OR (kind IN ('ROSTER','ATTENDANCE','ONLINE','EVALUATION') AND project_id IS NOT NULL AND activity_id IS NOT NULL)
);

-- 取消历史聘请依据的提交义务，保留材料行、附件及历史审计。
UPDATE project_material SET required=false,revision=revision+1
WHERE required AND (agenda_material_kind='EVIDENCE'
    OR category_id=(SELECT id FROM material_category WHERE name='讲师聘请依据'));
UPDATE material_category SET status='DISABLED',revision=revision+1
WHERE name='讲师聘请依据' AND status<>'DISABLED';
INSERT INTO material_category(name,description) VALUES ('新闻报道（公众号）','活动新闻稿、公众号推文及发布记录')
ON CONFLICT(name) DO NOTHING;
