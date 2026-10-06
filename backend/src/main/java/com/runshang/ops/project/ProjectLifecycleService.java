package com.runshang.ops.project;

import static com.runshang.ops.project.TemplateCatalogService.*;
import com.fasterxml.jackson.databind.JsonNode;
import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.identity.management.ProjectDirectory;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 单级指定负责人确认；每次确认重新校验模板角色及当前成员关系，不授予编辑能力。 */
@Service
@Transactional
@PreAuthorize("hasAuthority('project:read')")
public class ProjectLifecycleService {
    private final JdbcTemplate jdbc;
    private final ProjectDirectory directory;
    private final ProjectService projects;
    private final ProjectAudit audit;
    public ProjectLifecycleService(JdbcTemplate jdbc,ProjectDirectory directory,ProjectService projects,ProjectAudit audit) {
        this.jdbc=jdbc; this.directory=directory; this.projects=projects; this.audit=audit;
    }
    @Transactional(readOnly=true)
    public Map<String,Object> options(UUID id) {
        var p=projects.require(id);
        return Map.of("confirmers",confirmers(p),"canConfirm",canConfirm(p));
    }
    public void transition(UUID id,ExecutionRequests.Transition input) {
        directory.lockForProjectWrite();
        jdbc.queryForList("SELECT id FROM project_record WHERE id=? FOR UPDATE",id);
        var before=projects.require(id); revision(before,input.revision());
        String state=(String)before.get("status"), next;
        boolean confirmation=Set.of(ExecutionRequests.Action.CONFIRM,ExecutionRequests.Action.RETURN).contains(input.action());
        if (confirmation) {
            if (!canConfirm(before)) throw new ApiException("CONFIRMATION_FORBIDDEN","仅当前指定且仍符合模板角色的项目成员可确认或退回",HttpStatus.FORBIDDEN);
        } else projects.requireManage(before);
        switch(input.action()) {
            case SUBMIT -> {
                requireState(state,"DRAFT"); validateComplete(before);
                if (input.confirmerId()==null || confirmers(before).stream().noneMatch(c -> input.confirmerId().equals(c.get("id"))))
                    fail("INVALID_CONFIRMER","请选择项目内符合模板确认角色的在职员工；如无候选，请先添加成员");
                initialize(before);
                jdbc.update("UPDATE project_record SET confirmer_id=? WHERE id=?",input.confirmerId(),id);
                next="PENDING_CONFIRMATION";
            }
            case CONFIRM -> {
                requireState(state,"PENDING_CONFIRMATION"); next="ACTIVE";
                jdbc.update("UPDATE project_record SET confirmed_by=?,confirmed_at=now() WHERE id=?",directory.actor().employeeId(),id);
            }
            case RETURN, WITHDRAW -> { requireState(state,"PENDING_CONFIRMATION"); next="DRAFT"; }
            case CANCEL -> {
                if (!Set.of("DRAFT","PENDING_CONFIRMATION","ACTIVE").contains(state)) fail("INVALID_TRANSITION","当前状态不能取消");
                next="CANCELLED";
            }
            case REOPEN -> {
                // 取消或关闭后重新开启均须再次立项确认；关闭风险历史保留，已有计划不重复生成。
                if (!Set.of("CANCELLED","CLOSED").contains(state)) fail("INVALID_TRANSITION","只有取消或关闭的项目可重新开启");
                next="DRAFT";
                jdbc.update("UPDATE project_record SET close_confirmer_id=NULL,closed_by=NULL,closed_at=NULL WHERE id=?",id);
                jdbc.update("UPDATE project_record SET confirmed_by=NULL,confirmed_at=NULL,confirmer_id=NULL WHERE id=?",id);
            }
            default -> throw new IllegalStateException("未实现的立项动作");
        }
        jdbc.update("UPDATE project_record SET status=?,revision=revision+1,updated_at=now() WHERE id=?",next,id);
        audit.record("PROJECT_"+input.action(),"project",id,id,input.reason(),before,projects.require(id));
    }
    private void requireState(String actual,String expected) { if (!expected.equals(actual)) fail("INVALID_TRANSITION","项目状态已变化或不允许此操作，请刷新核对"); }
    private boolean canConfirm(Map<String,Object> p) {
        return "PENDING_CONFIRMATION".equals(p.get("status")) && directory.actor().employeeId().equals(p.get("confirmerId"))
                && confirmers(p).stream().anyMatch(c -> directory.actor().employeeId().equals(c.get("id")));
    }
    private List<Map<String,Object>> confirmers(Map<String,Object> p) {
        String role=((JsonNode)p.get("snapshot")).path("definition").path("confirmationRole").asText();
        return jdbc.queryForList("""
            SELECT e.id,e.display_name AS "displayName" FROM iam_employee e
            JOIN iam_department d ON d.id=e.department_id AND d.status='ACTIVE'
            JOIN project_membership m ON m.employee_id=e.id AND m.project_id=? AND m.left_at IS NULL
            WHERE e.status='ACTIVE' AND EXISTS (SELECT 1 FROM iam_employee_role er
                JOIN iam_role r ON r.id=er.role_id AND r.status='ACTIVE' WHERE er.employee_id=e.id AND r.code=?)
            ORDER BY e.display_name,e.id
            """,p.get("id"),role);
    }
    private void validateComplete(Map<String,Object> p) {
        for (String field:List.of("name","serviceUnit","region","targetAudience","objective","startDate","endDate"))
            if (p.get(field)==null || p.get(field).toString().isBlank()) fail("PROJECT_INCOMPLETE","请补齐项目名称、委托或服务单位、地区、对象、目标及起止日期后提交立项");
        directory.requireEmployee((UUID)p.get("managerId"),true);
    }
    /** 在同一立项事务中只生成一次，退回、重开和并发提交都不能重复复制模板记录。 */
    private void initialize(Map<String,Object> p) {
        if (Boolean.TRUE.equals(p.get("executionInitialized"))) return;
        UUID project=(UUID)p.get("id"); JsonNode d=((JsonNode)p.get("snapshot")).path("definition");
        Map<String,UUID> stages=new HashMap<>();
        for (JsonNode s:d.path("stages")) {
            UUID id=UUID.randomUUID(); stages.put(s.path("code").asText(),id);
            jdbc.update("INSERT INTO project_work(id,project_id,kind,name,description) VALUES (?,?,'STAGE',?,?)",id,project,s.path("name").asText(),s.path("description").asText());
        }
        for (String list:List.of("milestones","tasks")) for (JsonNode item:d.path(list))
            jdbc.update("INSERT INTO project_work(project_id,kind,name,description,stage_id) VALUES (?,?,?,?,?)",project,
                    list.equals("tasks")?"TASK":"MILESTONE",item.path("name").asText(),item.path("description").asText(),stages.get(item.path("stageCode").asText()));
        for (JsonNode i:d.path("indicators")) jdbc.update("INSERT INTO project_indicator(project_id,name,unit,target,calculation) VALUES (?,?,?,?,?)",
                project,i.path("name").asText(),i.path("unit").asText(),i.path("target").decimalValue(),i.path("calculation").asText());
        jdbc.update("UPDATE project_record SET execution_initialized=true WHERE id=?",project);
    }
}
