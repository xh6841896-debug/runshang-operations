-- 共享资源使用独立权限，避免成员维护主档时一并获得项目创建、项目管理或组织治理能力。
INSERT INTO iam_permission(code,resource,action,description) VALUES
    ('resource:read','resource','read','查看共享资源及其图片资料'),
    ('resource:manage','resource','manage','新增、编辑共享资源及上传资料');

-- 保留原有项目管理角色对主档的查看资格；主管和成员默认共同维护共享资源。
-- Flyway 仅执行一次，后续管理员的人工权限配置不会在应用重启时被覆盖。
INSERT INTO iam_role_permission(role_id,permission_id)
SELECT r.id,p.id FROM iam_role r CROSS JOIN iam_permission p
WHERE p.code='resource:read' AND (
    r.code IN ('SYSTEM_ADMIN','PROJECT_MANAGER','PROJECT_MEMBER')
    OR (EXISTS (SELECT 1 FROM iam_role_permission old_rp JOIN iam_permission old_p ON old_p.id=old_rp.permission_id
        WHERE old_rp.role_id=r.id AND old_p.code='project:manage')
        AND EXISTS (SELECT 1 FROM iam_role_permission old_rp JOIN iam_permission old_p ON old_p.id=old_rp.permission_id
        WHERE old_rp.role_id=r.id AND old_p.code='project:read'))
);

INSERT INTO iam_role_permission(role_id,permission_id)
SELECT r.id,p.id FROM iam_role r CROSS JOIN iam_permission p
WHERE r.code IN ('SYSTEM_ADMIN','PROJECT_MANAGER','PROJECT_MEMBER') AND p.code='resource:manage';
