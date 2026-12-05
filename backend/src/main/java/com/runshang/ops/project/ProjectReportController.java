package com.runshang.ops.project;

import com.runshang.ops.common.api.ApiResponse;
import com.runshang.ops.common.web.RequestIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

/** 报表从实时可见项目聚合；不读取全公司主档联系人，企业覆盖按合并后的资源标识去重，取消任务退出完成率分母。 */
@RestController
@RequestMapping("/api/v1/projects/reports")
@PreAuthorize("hasAuthority('project:read')")
@Transactional(readOnly=true)
public class ProjectReportController {
    private final ProjectService projects; private final JdbcTemplate jdbc; private final HttpServletRequest request;
    public ProjectReportController(ProjectService projects,JdbcTemplate jdbc,HttpServletRequest request) { this.projects=projects; this.jdbc=jdbc; this.request=request; }
    @GetMapping
    public ApiResponse<Object> report(@RequestParam(required=false) UUID projectId) {
        if (projectId!=null) projects.require(projectId);
        var args=projects.scopeArgs(); String filter=ProjectService.SCOPE;
        if (projectId!=null) { filter+=" AND p.id=?"; args.add(projectId); }
        String scope="WITH visible AS (SELECT p.*,coalesce(p.enabled_modules,p.template_snapshot->'definition'->'modules') AS modules FROM project_record p WHERE "+filter+") ";
        // 定稿数和总数都从当前可见材料汇总，已回收的补充归档不能继续算作完成。
        String materialScope=scope+", visible_materials AS (SELECT m.status FROM project_material m JOIN visible p ON p.id=m.project_id WHERE true"
            +ProjectMaterialService.archiveVisibility("m")+") ";
        var summary=jdbc.queryForMap(materialScope+"""
            SELECT (SELECT count(*) FROM visible) AS projects,
            (SELECT count(*) FROM project_work w JOIN visible p ON p.id=w.project_id WHERE w.kind='TASK' AND w.status<>'CANCELLED') AS tasks,
            (SELECT count(*) FROM project_work w JOIN visible p ON p.id=w.project_id WHERE w.kind='TASK' AND w.status='COMPLETED') AS completed_tasks,
            (SELECT count(*) FROM project_work w JOIN visible p ON p.id=w.project_id WHERE w.kind='EXECUTION') AS executions,
            (SELECT count(*) FROM visible_materials) AS materials,
            (SELECT count(*) FROM visible_materials WHERE status='COMPLETED') AS completed_materials,
            (SELECT count(*) FROM project_indicator i JOIN visible p ON p.id=i.project_id) AS indicators,
            (SELECT count(*) FROM project_indicator i JOIN visible p ON p.id=i.project_id WHERE i.actual>=i.target) AS achieved_indicators,
            (SELECT count(DISTINCT u.resource_id) FROM project_resource_usage u JOIN visible p ON p.id=u.project_id WHERE u.snapshot->>'kind'='ENTERPRISE') AS enterprises,
            (SELECT count(*) FROM project_activity a JOIN visible p ON p.id=a.project_id WHERE jsonb_exists(p.modules,'activities')) AS activities,
            (SELECT count(*) FROM activity_roster r JOIN visible p ON p.id=r.project_id WHERE r.status='FORMAL' AND jsonb_exists(p.modules,'roster')) AS formal_roster,
            (SELECT count(*) FROM enterprise_service s JOIN visible p ON p.id=s.project_id WHERE jsonb_exists(p.modules,'enterpriseService')) AS services,
            (SELECT count(*) FROM evaluation_response e JOIN visible p ON p.id=e.project_id WHERE jsonb_exists(p.modules,'evaluation')) AS evaluations
            """,args.toArray());
        var groups=jdbc.queryForList(scope+"SELECT p.type_id,p.template_snapshot->>'typeName' AS type,p.region,count(*) AS total FROM visible p GROUP BY p.type_id,p.template_snapshot->>'typeName',p.region ORDER BY type,p.region",args.toArray());
        return ApiResponse.success(Map.of("summary",summary,"groups",groups),RequestIdFilter.current(request));
    }
}

