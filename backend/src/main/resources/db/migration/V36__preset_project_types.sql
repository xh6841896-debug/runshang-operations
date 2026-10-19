-- 预设类型作为普通可维护记录提供，不覆盖既有配置、停用选择或回收记录，也不改写历史项目快照。
-- 培训包含讲师、名单、签到和评价；会展保留活动、名单及签到，管理员可继续调整默认模块。
INSERT INTO project_type (code, name, status, sort_order, default_modules, confirmation_role)
SELECT preset.code, preset.name, 'ACTIVE', preset.sort_order, preset.modules::jsonb, 'SYSTEM_ADMIN'
FROM (VALUES
    ('PRESET_TRAINING', '培训项目', 10, '["activities","lecturers","roster","attendance","evaluation"]'),
    ('PRESET_EXHIBITION', '会展项目', 20, '["activities","roster","attendance"]')
) AS preset(code, name, sort_order, modules)
WHERE NOT EXISTS (
    SELECT 1 FROM project_type existing WHERE existing.code = preset.code OR existing.name = preset.name
);
