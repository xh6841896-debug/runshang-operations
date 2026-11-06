package com.runshang.ops.project;

import static com.runshang.ops.project.TemplateCatalogService.fail;
import com.runshang.ops.identity.management.ProjectDirectory;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 风险和站内提醒按实时数据计算；问题解决或授权撤销后立即消失，不保留过期可见副本。 */
@Service
@Transactional(readOnly=true)
@PreAuthorize("hasAuthority('project:read')")
public class ProjectRiskService {
    private final JdbcTemplate jdbc;
    private final ProjectService projects;
    private final ProjectDirectory directory;
    private static final String TODAY="(now() AT TIME ZONE 'Asia/Shanghai')::date";
    private static final String RISK="""
        SELECT w.id,w.project_id AS "projectId",w.name,w.kind,w.due_date::text AS "dueDate",
            CASE WHEN w.status='BLOCKED' THEN 'BLOCKED' WHEN w.due_date<%s THEN 'OVERDUE'
                 WHEN w.kind='ISSUE' THEN 'OPEN_ISSUE' ELSE 'DUE_SOON' END AS risk
        FROM project_work w WHERE w.kind<>'MILESTONE' AND w.status NOT IN ('COMPLETED','CANCELLED')
            AND (w.status='BLOCKED' OR w.kind='ISSUE' OR w.due_date<=%s+3)
        UNION ALL
        SELECT i.id,i.project_id,i.name,'INDICATOR',NULL,'INDICATOR_GAP' FROM project_indicator i WHERE i.actual<i.target
        UNION ALL
        SELECT m.id,m.project_id,m.name,'MATERIAL',m.due_date::text,
            CASE WHEN m.required THEN 'MATERIAL_MISSING' ELSE 'DUE_SOON' END FROM project_material m
            WHERE m.status NOT IN ('COMPLETED','EXEMPT') AND (m.required OR m.due_date<=%s+3)
        UNION ALL
        SELECT a.id,a.project_id,a.name,'ACTIVITY',(a.starts_at AT TIME ZONE 'Asia/Shanghai')::date::text,'ACTIVITY_SOON'
            FROM project_activity a JOIN project_record p ON p.id=a.project_id
            WHERE a.status='PLANNED' AND a.starts_at<=now()+interval '3 days' AND jsonb_exists(coalesce(p.enabled_modules,p.template_snapshot->'definition'->'modules'),'activities')
        UNION ALL
        SELECT s.id,s.project_id,s.name,'ENTERPRISE_SERVICE',NULL,'SERVICE_OPEN' FROM enterprise_service s
            JOIN project_record p ON p.id=s.project_id WHERE s.status<>'CLOSED' AND jsonb_exists(coalesce(p.enabled_modules,p.template_snapshot->'definition'->'modules'),'enterpriseService')
        """.formatted(TODAY,TODAY,TODAY);
    public ProjectRiskService(JdbcTemplate jdbc,ProjectService projects,ProjectDirectory directory) { this.jdbc=jdbc; this.projects=projects; this.directory=directory; }
    public Map<String,Object> overview(UUID id,int page) {
        projects.require(id); page(page);
        var risks=jdbc.queryForList("SELECT * FROM ("+RISK+") r WHERE r.\"projectId\"=? ORDER BY r.risk,r.id LIMIT 25 OFFSET ?",id,page*25);
        // 里程碑已退出项目操作界面；历史记录保留，但不再进入实时计数、风险列表或分页总数。
        // 取消项保留历史，但不计入有效计划总数，与项目列表和报表的完成率一致。
        var counts=jdbc.queryForList("SELECT kind,count(*) AS total,count(*) FILTER (WHERE status='COMPLETED') AS completed FROM project_work WHERE project_id=? AND kind<>'MILESTONE' AND status<>'CANCELLED' GROUP BY kind",id);
        return Map.of("counts",counts,"risks",Map.of("items",risks,"page",page,"total",count("SELECT count(*) FROM ("+RISK+") r WHERE r.\"projectId\"=?",id)));
    }
    /** 工作台汇总只统计可见项目；待办仅给当前确认人、任务负责人/协作人或项目管理职责成员。 */
    public Map<String,Object> workspace(String status,String priority,String deadline,UUID projectId,int page) {
        page(page);
        if (!Set.of("","NOT_STARTED","IN_PROGRESS","BLOCKED").contains(status) || !Set.of("","LOW","NORMAL","HIGH").contains(priority)
                || !Set.of("","OVERDUE","DUE_SOON","UNDATED").contains(deadline)) fail("INVALID_FILTER","待办筛选值无效");
        List<Object> scope=projects.scopeArgs();
        var counts=jdbc.queryForList("SELECT p.status,count(*) AS total FROM project_record p WHERE "+ProjectService.SCOPE+" GROUP BY p.status",scope.toArray());
        // 确认待办与立项/关闭接口共用职责边界：默认角色或项目明确指定，且员工、部门、成员均有效。
        String source="""
            SELECT w.id,p.id AS "projectId",p.name AS "projectName",w.name,w.kind,w.status,w.priority,w.due_date::text AS "dueDate",
                CASE WHEN w.status='BLOCKED' THEN 'BLOCKED' WHEN w.due_date<%s THEN 'OVERDUE'
                     WHEN w.due_date<=%s+3 THEN 'DUE_SOON' ELSE 'TODO' END AS risk
            FROM project_work w JOIN project_record p ON p.id=w.project_id
            WHERE p.status='ACTIVE' AND w.status NOT IN ('COMPLETED','CANCELLED') AND w.kind IN ('TASK','EXECUTION','ISSUE')
                AND ((? AND w.kind IN ('TASK','EXECUTION') AND (w.owner_id=? OR ?=ANY(w.collaborators)) AND EXISTS
                    (SELECT 1 FROM project_membership m WHERE m.project_id=p.id AND m.employee_id=? AND m.left_at IS NULL))
                    OR (? AND (p.manager_id=? OR EXISTS
                    (SELECT 1 FROM project_membership m WHERE m.project_id=p.id AND m.employee_id=? AND m.responsibility='MANAGER' AND m.left_at IS NULL))))
            UNION ALL
            SELECT p.id,p.id,p.name,'立项待确认','CONFIRMATION','NOT_STARTED','HIGH',NULL,'CONFIRMATION'
            FROM project_record p WHERE p.status='PENDING_CONFIRMATION' AND p.confirmer_id=? AND EXISTS
                (SELECT 1 FROM project_membership m
                 JOIN iam_employee e ON e.id=m.employee_id AND e.status='ACTIVE'
                 JOIN iam_department d ON d.id=e.department_id AND d.status='ACTIVE'
                 WHERE m.project_id=p.id AND m.employee_id=? AND m.left_at IS NULL
                   AND (m.confirmation_allowed OR EXISTS (SELECT 1 FROM iam_employee_role er
                     JOIN iam_role r ON r.id=er.role_id AND r.status='ACTIVE' WHERE er.employee_id=m.employee_id
                       AND (r.code=p.template_snapshot->'definition'->>'confirmationRole'
                         OR (p.template_snapshot->'definition'->>'confirmationRole'='COMPANY_LEADER' AND r.code='CHAIRMAN')))))
            UNION ALL
            SELECT p.id,p.id,p.name,'项目待关闭确认','CLOSURE','NOT_STARTED','HIGH',NULL,'CLOSURE'
            FROM project_record p WHERE p.status='PENDING_CLOSE' AND p.close_confirmer_id=? AND EXISTS
                (SELECT 1 FROM project_membership m
                 JOIN iam_employee e ON e.id=m.employee_id AND e.status='ACTIVE'
                 JOIN iam_department d ON d.id=e.department_id AND d.status='ACTIVE'
                 WHERE m.project_id=p.id AND m.employee_id=? AND m.left_at IS NULL
                   AND (m.confirmation_allowed OR EXISTS (SELECT 1 FROM iam_employee_role er
                     JOIN iam_role r ON r.id=er.role_id AND r.status='ACTIVE' WHERE er.employee_id=m.employee_id
                       AND (r.code=p.template_snapshot->'definition'->>'confirmationRole'
                         OR (p.template_snapshot->'definition'->>'confirmationRole'='COMPANY_LEADER' AND r.code='CHAIRMAN')))))
            UNION ALL
            SELECT m.id,p.id,p.name,m.name,'MATERIAL','NOT_STARTED','NORMAL',m.due_date::text,'MATERIAL_MISSING'
            FROM project_material m JOIN project_record p ON p.id=m.project_id
            WHERE p.status='ACTIVE' AND m.status NOT IN ('COMPLETED','EXEMPT') AND (m.required OR m.due_date<=(now() AT TIME ZONE 'Asia/Shanghai')::date+3)
                AND ((m.owner_id=? AND EXISTS (SELECT 1 FROM project_membership pm WHERE pm.project_id=p.id AND pm.employee_id=? AND pm.left_at IS NULL))
                    OR (? AND (p.manager_id=? OR EXISTS (SELECT 1 FROM project_membership pm WHERE pm.project_id=p.id AND pm.employee_id=? AND pm.responsibility='MANAGER' AND pm.left_at IS NULL))))
            UNION ALL
            SELECT a.id,p.id,p.name,a.name,'ACTIVITY','NOT_STARTED','NORMAL',(a.starts_at AT TIME ZONE 'Asia/Shanghai')::date::text,'ACTIVITY_SOON'
            FROM project_activity a JOIN project_record p ON p.id=a.project_id
            WHERE p.status='ACTIVE' AND a.status='PLANNED' AND a.starts_at<=now()+interval '3 days'
                AND jsonb_exists(coalesce(p.enabled_modules,p.template_snapshot->'definition'->'modules'),'activities')
                AND EXISTS (SELECT 1 FROM project_membership pm WHERE pm.project_id=p.id AND pm.employee_id=? AND pm.left_at IS NULL)
            """.formatted(TODAY,TODAY);
        UUID actor=directory.actor().employeeId();
        boolean canExecute=directory.actor().getAuthorities().stream().anyMatch(a -> a.getAuthority().equals("project:execute"));
        // 可见项目不等于可执行：退出成员即使仍有部门查看权，也不再收到原分配的执行待办。
        List<Object> args=new ArrayList<>(List.of(canExecute,actor,actor,actor,directory.canManage(),actor,actor,actor,actor));
        args.addAll(List.of(actor,actor,actor,actor,directory.canManage(),actor,actor,actor));
        args.addAll(scope);
        String where=" FROM ("+source+") todo JOIN project_record p ON p.id=todo.\"projectId\" WHERE "+ProjectService.SCOPE;
        if (!status.isEmpty()) { where+=" AND todo.status=?"; args.add(status); }
        if (!priority.isEmpty()) { where+=" AND todo.priority=?"; args.add(priority); }
        if ("OVERDUE".equals(deadline)) where+=" AND todo.\"dueDate\"::date<"+TODAY;
        if ("DUE_SOON".equals(deadline)) where+=" AND todo.\"dueDate\"::date BETWEEN "+TODAY+" AND "+TODAY+"+3";
        if ("UNDATED".equals(deadline)) where+=" AND todo.\"dueDate\" IS NULL";
        if (projectId!=null) { where+=" AND p.id=?"; args.add(projectId); }
        long total=count("SELECT count(*)"+where,args.toArray()); args.add(page*25);
        var items=jdbc.queryForList("SELECT todo.*"+where+" ORDER BY (todo.risk='CONFIRMATION') DESC,todo.\"dueDate\" NULLS LAST,todo.id LIMIT 25 OFFSET ?",args.toArray());
        return Map.of("counts",counts,"todos",Map.of("items",items,"total",total,"page",page));
    }
    private long count(String sql,Object... args) { return Objects.requireNonNull(jdbc.queryForObject(sql,Long.class,args)); }
    private void page(int page) { if (page<0 || page>100000) fail("INVALID_PAGE","页码超出范围"); }
}


