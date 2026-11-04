-- 按原范围明确迁移，保留人工角色、成员关系及现有操作能力，不重置员工角色。
ALTER TABLE iam_role ADD COLUMN read_scope varchar(20) NOT NULL DEFAULT 'PARTICIPATING'
 CHECK(read_scope IN ('NONE','PARTICIPATING','DEPARTMENT','COMPANY','SELECTED'));
ALTER TABLE iam_role ADD COLUMN write_scope varchar(20) NOT NULL DEFAULT 'RESPONSIBLE'
 CHECK(write_scope IN ('NONE','RESPONSIBLE','DEPARTMENT','COMPANY','SELECTED'));
ALTER TABLE iam_role ADD COLUMN read_projects uuid[] NOT NULL DEFAULT '{}';
ALTER TABLE iam_role ADD COLUMN write_projects uuid[] NOT NULL DEFAULT '{}';
UPDATE iam_role SET read_scope='COMPANY',write_scope='COMPANY' WHERE code='SYSTEM_ADMIN';
UPDATE iam_role SET read_scope='DEPARTMENT' WHERE code='DEPARTMENT_MANAGER';

INSERT INTO iam_permission(code,resource,action,description) VALUES
 ('project:file:read','project_file','read','读取项目文件原件'),('project:export','project','export','批量下载与导出项目资料'),
 ('project:file:trash','project_file','trash','删除项目文件至回收站'),('project:file:restore','project_file','restore','恢复项目回收文件'),
 ('resource:file:read','resource_file','read','读取共享资源文件原件'),('resource:file:trash','resource_file','trash','删除共享资源文件至回收站'),
 ('resource:file:restore','resource_file','restore','恢复共享资源回收文件') ON CONFLICT(code) DO NOTHING;
-- 只为当前已具备对应能力的角色补上拆分动作；后续新建角色须明确勾选。
INSERT INTO iam_role_permission(role_id,permission_id)
 SELECT DISTINCT old.role_id,new.id FROM iam_role_permission old JOIN iam_permission p ON p.id=old.permission_id
 JOIN iam_permission new ON
  (p.code='project:read' AND new.code IN ('project:file:read','project:export')) OR
  (p.code IN ('project:manage','project:assigned-manage') AND new.code IN ('project:file:trash','project:file:restore')) OR
  (p.code='resource:read' AND new.code='resource:file:read') OR
  (p.code='resource:manage' AND new.code IN ('resource:file:trash','resource:file:restore'))
 ON CONFLICT DO NOTHING;
-- 新动作进入会话快照，迁移后要求重新登录，避免旧会话缺少已迁移权限而误判。
UPDATE iam_employee SET security_version=security_version+1;
