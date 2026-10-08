-- 类型即可创建项目：默认模块和确认职责独立存放，新项目不再依赖模板发布版本。
ALTER TABLE project_type ADD COLUMN default_modules JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE project_type ADD COLUMN confirmation_role VARCHAR(32) NOT NULL DEFAULT 'SYSTEM_ADMIN';
ALTER TABLE project_type ADD CONSTRAINT ck_project_type_modules CHECK(jsonb_typeof(default_modules)='array');
ALTER TABLE project_type ADD CONSTRAINT ck_project_type_confirmation_role CHECK(confirmation_role IN ('SYSTEM_ADMIN','COMPANY_LEADER','DEPARTMENT_MANAGER'));

-- 既有类型沿用最近发布配置的模块与确认职责，历史项目及不可变发布快照不作任何改写。
UPDATE project_type ty SET default_modules=latest.snapshot->'definition'->'modules',
    confirmation_role=latest.snapshot->'definition'->>'confirmationRole'
FROM (SELECT DISTINCT ON (t.type_id) t.type_id,v.snapshot FROM project_template t
      JOIN project_template_version v ON v.template_id=t.id ORDER BY t.type_id,v.published_at DESC,v.id DESC) latest
WHERE latest.type_id=ty.id;

-- 类型来源使用项目自身冻结配置；仅兼容历史项目时引用真实模板版本，不能伪造版本记录。
ALTER TABLE project_record ALTER COLUMN template_version_id DROP NOT NULL;
ALTER TABLE project_record ADD CONSTRAINT ck_project_config_origin CHECK(
    template_version_id IS NOT NULL OR (template_snapshot->>'source'='TYPE') IS TRUE
);
