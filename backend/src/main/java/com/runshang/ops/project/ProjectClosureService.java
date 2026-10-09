package com.runshang.ops.project;

import static com.runshang.ops.project.TemplateCatalogService.*;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.identity.management.ProjectDirectory;
import jakarta.validation.constraints.*;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 关闭时重新计算全部风险并冻结普通写入；指定确认人只获得确认/退回能力，不能扩大编辑权限。 */
@Service
@Transactional
@PreAuthorize("hasAuthority('project:read')")
public class ProjectClosureService {
    public enum Action { SUBMIT, CONFIRM, RETURN, WITHDRAW }
    public record Input(@NotNull @PositiveOrZero Long revision,@NotNull Action action,UUID confirmerId,
            @Size(max=1000) String reason,boolean acknowledged) {}
    private final JdbcTemplate jdbc;
    private final ProjectService projects;
    private final ProjectDirectory directory;
    private final ProjectLifecycleService lifecycle;
    private final ProjectAudit audit;
    private final ObjectMapper mapper;
    public ProjectClosureService(JdbcTemplate jdbc,ProjectService projects,ProjectDirectory directory,
            ProjectLifecycleService lifecycle,ProjectAudit audit,ObjectMapper mapper) {
        this.jdbc=jdbc; this.projects=projects; this.directory=directory; this.lifecycle=lifecycle; this.audit=audit; this.mapper=mapper;
    }
    @Transactional(readOnly=true)
    public Map<String,Object> overview(UUID project) {
        var p=projects.require(project);
        return Map.of("risks",risks(project),"confirmers",lifecycle.options(project).get("confirmers"),
                "canConfirm",canConfirm(project,p),"closure",jdbc.queryForMap("SELECT close_confirmer_id AS \"confirmerId\",closed_by AS \"closedBy\",closed_at AS \"closedAt\" FROM project_record WHERE id=?",project));
    }
    public void transition(UUID project,Input input) {
        directory.lockForProjectWrite(); jdbc.queryForList("SELECT id FROM project_record WHERE id=? FOR UPDATE",project);
        var p=projects.require(project); revision(p,input.revision());
        if (!input.acknowledged()) fail("CLOSURE_ACK_REQUIRED","请先核对完整风险清单并确认操作影响");
        String next;
        switch (input.action()) {
            case SUBMIT -> {
                projects.requireManage(p); state(p,"ACTIVE");
                if (input.confirmerId()==null || !eligible(project,input.confirmerId())) fail("INVALID_CONFIRMER","请选择符合项目确认角色的当前项目成员");
                jdbc.update("UPDATE project_record SET close_confirmer_id=? WHERE id=?",input.confirmerId(),project); next="PENDING_CLOSE";
            }
            case CONFIRM, RETURN -> {
                state(p,"PENDING_CLOSE");
                if (!canConfirm(project,p)) throw new ApiException("CLOSURE_FORBIDDEN","仅当前指定且符合项目确认角色的确认人可确认关闭或退回",HttpStatus.FORBIDDEN);
                next=input.action()==Action.CONFIRM?"CLOSED":"ACTIVE";
                if (input.action()==Action.CONFIRM) {
                    // 不要求所有指标达标，但任何缺口均写入不可变关闭记录，不能只保存页面当前分页。
                    jdbc.update("INSERT INTO project_closure_record(project_id,actor_id,reason,risks) VALUES (?,?,?,?::jsonb)",project,directory.actor().employeeId(),ProjectAudit.optionalReason(input.reason()),json(risks(project)));
                    jdbc.update("UPDATE project_record SET closed_by=?,closed_at=now() WHERE id=?",directory.actor().employeeId(),project);
                }
            }
            case WITHDRAW -> { projects.requireManage(p); state(p,"PENDING_CLOSE"); next="ACTIVE"; }
            default -> throw new IllegalStateException("未实现的关闭动作");
        }
        jdbc.update("UPDATE project_record SET status=?,revision=revision+1,updated_at=now() WHERE id=?",next,project);
        audit.record("PROJECT_CLOSE_"+input.action(),"project",project,project,input.reason(),p,projects.require(project));
    }
    /**
     * 关闭检查覆盖无截止日期的未完成记录；材料豁免不算缺失，未分类明确列为风险。
     * 退出操作界面的里程碑保留历史但不再计为待处理风险，其余风险核对与授权规则保持一致。
     */
    private List<Map<String,Object>> risks(UUID project) {
        return jdbc.queryForList("""
            SELECT id,name,kind,'未完成执行记录' AS risk FROM project_work
                WHERE project_id=? AND kind<>'MILESTONE' AND status NOT IN ('COMPLETED','CANCELLED')
            UNION ALL SELECT id,name,'INDICATOR','指标未达标' FROM project_indicator WHERE project_id=? AND actual<target
            UNION ALL SELECT id,name,'MATERIAL',CASE WHEN category_id IS NULL THEN '材料待分类' ELSE '必交材料未完成' END
                FROM project_material WHERE project_id=? AND status<>'EXEMPT' AND (category_id IS NULL OR (required AND status<>'COMPLETED'))
            UNION ALL SELECT a.id,a.name,'ACTIVITY','活动未完成' FROM project_activity a JOIN project_record p ON p.id=a.project_id
                WHERE a.project_id=? AND a.status='PLANNED' AND jsonb_exists(coalesce(p.enabled_modules,p.template_snapshot->'definition'->'modules'),'activities')
            UNION ALL SELECT s.id,s.name,'ENTERPRISE_SERVICE','企业辅导未闭环' FROM enterprise_service s JOIN project_record p ON p.id=s.project_id
                WHERE s.project_id=? AND s.status<>'CLOSED' AND jsonb_exists(coalesce(p.enabled_modules,p.template_snapshot->'definition'->'modules'),'enterpriseService')
            ORDER BY kind,name,id
            """,project,project,project,project,project);
    }
    private boolean eligible(UUID project,UUID employee) {
        Object candidates=lifecycle.options(project).get("confirmers");
        return candidates instanceof List<?> list && list.stream().anyMatch(c -> c instanceof Map<?,?> row && employee.equals(row.get("id")));
    }
    private boolean canConfirm(UUID project,Map<String,Object> p) {
        UUID actor=directory.actor().employeeId();
        return "PENDING_CLOSE".equals(p.get("status")) && actor.equals(jdbc.queryForObject("SELECT close_confirmer_id FROM project_record WHERE id=?",UUID.class,project)) && eligible(project,actor);
    }
    private void state(Map<String,Object> p,String expected) { if (!expected.equals(p.get("status"))) fail("INVALID_TRANSITION","项目状态已变化，请刷新核对"); }
    private String json(Object value) { try { return mapper.writeValueAsString(value); } catch (JsonProcessingException e) { throw new IllegalStateException("关闭风险序列化失败",e); } }
}

