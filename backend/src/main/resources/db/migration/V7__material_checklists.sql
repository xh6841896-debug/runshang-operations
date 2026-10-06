-- 材料清单与文件存储解耦；未接入安全上传前不允许把清单标为已上传或已完成。
CREATE TABLE material_category (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL UNIQUE,
    description VARCHAR(1000) NOT NULL DEFAULT '',
    status VARCHAR(12) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','DISABLED')),
    revision BIGINT NOT NULL DEFAULT 0
);
INSERT INTO material_category(name) VALUES ('项目方案'),('过程记录'),('成果文件'),('现场照片'),
    ('签到表'),('现场物料图片'),('讲师聘请依据'),('项目结束材料');

CREATE TABLE project_material (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES project_record(id),
    work_id UUID,
    category_id UUID REFERENCES material_category(id),
    name VARCHAR(160) NOT NULL,
    description VARCHAR(1000) NOT NULL DEFAULT '',
    required BOOLEAN NOT NULL DEFAULT false,
    owner_id UUID REFERENCES iam_employee(id),
    due_date DATE,
    directory_name VARCHAR(100) NOT NULL DEFAULT '项目材料',
    status VARCHAR(16) NOT NULL DEFAULT 'MISSING' CHECK (status IN ('MISSING','UPLOADED','PENDING','COMPLETED','EXEMPT')),
    exemption_reason VARCHAR(1000) NOT NULL DEFAULT '',
    exempted_by UUID REFERENCES iam_employee(id),
    exempted_at TIMESTAMPTZ,
    template_index INTEGER,
    revision BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(project_id,id),
    UNIQUE(project_id,template_index),
    FOREIGN KEY(project_id,work_id) REFERENCES project_work(project_id,id),
    CHECK ((status='EXEMPT')=(exempted_by IS NOT NULL AND exempted_at IS NOT NULL AND length(trim(exemption_reason))>0))
);
CREATE INDEX idx_project_material_list ON project_material(project_id,created_at,id);

-- 从已保存的快照补齐历史项目，绝不改写来源模板；旧模板没有分类时明确保留待分类。
INSERT INTO project_material(project_id,name,description,required,template_index)
SELECT p.id,item->>'name',coalesce(item->>'description',''),coalesce((item->>'required')::boolean,false),ordinality::integer
FROM project_record p CROSS JOIN LATERAL jsonb_array_elements(p.template_snapshot->'definition'->'materials') WITH ORDINALITY AS preset(item,ordinality);

-- 与既有运行角色保持一致：清单可修订但不能物理删除，操作必须通过应用授权及审计。
DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='runshang_runtime') THEN
        GRANT SELECT,INSERT,UPDATE ON material_category,project_material TO runshang_runtime;
        REVOKE DELETE,TRUNCATE ON material_category,project_material FROM runshang_runtime;
    END IF;
END $$;
