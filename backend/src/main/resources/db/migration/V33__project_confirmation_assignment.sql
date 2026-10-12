-- 确认职责仅绑定当前项目的有效成员，默认不授予；退出后重新加入会产生新成员记录，须重新指定。
-- 不修改员工全局角色或项目管理职责，原类型确认角色继续作为默认候选规则。
ALTER TABLE project_membership ADD COLUMN confirmation_allowed boolean NOT NULL DEFAULT false;
