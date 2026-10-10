-- 保留公司领导的角色编码及既有员工分配，只调整显示名称；董事长独立选择并继承当前领导权限。
UPDATE iam_role SET name='总经理',revision=revision+1 WHERE code='COMPANY_LEADER';
UPDATE iam_role SET name='部门总监',description='查看本部门和被授权项目，管理本人负责或被授权管理项目',revision=revision+1 WHERE code='DEPARTMENT_MANAGER';
UPDATE iam_role SET name='项目主管',revision=revision+1 WHERE code='PROJECT_MANAGER';
INSERT INTO iam_role(code,name,description,system_role,important_role)
SELECT 'CHAIRMAN','董事长',description,system_role,important_role FROM iam_role WHERE code='COMPANY_LEADER';
INSERT INTO iam_role_permission(role_id,permission_id)
SELECT chairman.id,rp.permission_id FROM iam_role leader
JOIN iam_role_permission rp ON rp.role_id=leader.id
CROSS JOIN iam_role chairman WHERE leader.code='COMPANY_LEADER' AND chairman.code='CHAIRMAN';

-- 总监可承担项目负责人或显式管理职责；使用独立权限，避免同时获得共享资源主档等全局管理能力。
INSERT INTO iam_permission(code,resource,action,description)
VALUES ('project:assigned-manage','project','assigned-manage','管理本人负责或被明确授权管理的项目');
-- V3 的角色权限触发器会仅提升受影响总监账号的 security_version，使既有 Redis 会话重新登录后加载新权限。
INSERT INTO iam_role_permission(role_id,permission_id)
SELECT r.id,p.id FROM iam_role r CROSS JOIN iam_permission p
WHERE r.code='DEPARTMENT_MANAGER' AND p.code='project:assigned-manage';
