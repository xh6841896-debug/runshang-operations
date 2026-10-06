-- V2 写入第一阶段稳定的原子权限和五类内部角色。
INSERT INTO iam_permission (code, resource, action, description) VALUES
    ('workspace:view', 'workspace', 'view', '访问内部工作空间'),
    ('identity:department:read', 'identity_department', 'read', '查看部门'),
    ('identity:employee:read', 'identity_employee', 'read', '查看内部员工'),
    ('identity:role:read', 'identity_role', 'read', '查看角色权限'),
    ('identity:manage', 'identity', 'manage', '管理员工、角色与授权'),
    ('audit:read', 'audit', 'read', '查看审计日志'),
    ('project:read', 'project', 'read', '查看授权项目'),
    ('project:manage', 'project', 'manage', '管理负责或授权项目');

-- important_role 为 TRUE 的角色在生产环境必须通过 MFA 门禁。
INSERT INTO iam_role (code, name, description, system_role, important_role) VALUES
    ('SYSTEM_ADMIN', '系统管理员', '组织、账号、角色、模板和系统配置', TRUE, TRUE),
    ('COMPANY_LEADER', '公司领导', '查看授权范围内跨项目执行情况', TRUE, TRUE),
    ('DEPARTMENT_MANAGER', '部门负责人', '查看本部门和被授权项目', TRUE, TRUE),
    ('PROJECT_MANAGER', '项目经理', '管理本人负责或被授权项目', TRUE, FALSE),
    ('PROJECT_MEMBER', '项目成员', '处理本人参与项目中的授权数据', TRUE, FALSE);

-- 系统管理员拥有本阶段全部权限；后续新增权限应经过单独安全评审。
INSERT INTO iam_role_permission (role_id, permission_id)
SELECT r.id, p.id
FROM iam_role r
CROSS JOIN iam_permission p
WHERE r.code = 'SYSTEM_ADMIN';

-- 公司领导和部门负责人当前只读项目及审计，不自动获得身份管理能力。
INSERT INTO iam_role_permission (role_id, permission_id)
SELECT r.id, p.id
FROM iam_role r
JOIN iam_permission p ON p.code IN ('workspace:view', 'project:read', 'audit:read')
WHERE r.code = 'COMPANY_LEADER';

-- 部门负责人本阶段沿用同一最小只读集合，数据范围将在业务闭环中进一步约束。
INSERT INTO iam_role_permission (role_id, permission_id)
SELECT r.id, p.id
FROM iam_role r
JOIN iam_permission p ON p.code IN ('workspace:view', 'project:read', 'audit:read')
WHERE r.code = 'DEPARTMENT_MANAGER';

-- 项目经理可管理授权项目，但不能查看全局审计或管理组织身份。
INSERT INTO iam_role_permission (role_id, permission_id)
SELECT r.id, p.id
FROM iam_role r
JOIN iam_permission p ON p.code IN ('workspace:view', 'project:read', 'project:manage')
WHERE r.code = 'PROJECT_MANAGER';

-- 项目成员只拥有工作空间与授权项目的查看能力。
INSERT INTO iam_role_permission (role_id, permission_id)
SELECT r.id, p.id
FROM iam_role r
JOIN iam_permission p ON p.code IN ('workspace:view', 'project:read')
WHERE r.code = 'PROJECT_MEMBER';
