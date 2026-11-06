package com.runshang.ops.project;

import static com.runshang.ops.project.TemplateCatalogService.*;
import static com.runshang.ops.project.ExecutionRequests.*;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.identity.management.ProjectDirectory;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 通用计划与执行应用服务；管理计划、本人执行和只读访问分别授权，所有写入与审计同事务。 */
@Service
@Transactional
@PreAuthorize("hasAuthority('project:read')")
public class ProjectExecutionService {
    private final JdbcTemplate jdbc;
    private final ProjectDirectory directory;
    private final ProjectService projects;
    private final ProjectAudit audit;
    private final ObjectMapper mapper;
    private final MaterialPresetWriter materialPresets;
    private final ResourceService resources;
    private static final String WORK="""
        SELECT w.id,w.project_id AS "projectId",w.kind,w.name,w.description,w.stage_id AS "stageId",
            w.execution_id AS "executionId",w.service_id AS "serviceId",w.execution_type AS "executionType",w.owner_id AS "ownerId",
            w.reported_by AS "reportedBy",reporter.display_name AS "reporterName",w.source_issue_id AS "sourceIssueId",issue_task.id AS "createdTaskId",
            w.activity_id AS "activityId",w.enterprise_id AS "enterpriseId",w.material_id AS "materialId",
            a.name AS "activityName",m.name AS "materialName",
            (SELECT u.snapshot->>'name' FROM project_resource_usage u WHERE u.project_id=w.project_id
                AND u.source_resource_id=w.enterprise_id AND u.subject_kind='TASK_ENTERPRISE' AND u.subject_id=w.id) AS "enterpriseName",
            e.display_name AS "ownerName",s.name AS "stageName",x.name AS "executionName",to_json(w.collaborators)::text AS collaborators,
            (SELECT string_agg(person.display_name,'、' ORDER BY person.display_name) FROM iam_employee person WHERE person.id=ANY(w.collaborators)) AS "collaboratorNames",
            w.start_date::text AS "startDate",w.due_date::text AS "dueDate",w.priority,w.status,w.progress,
            w.location,w.participants,w.result,w.revision,w.updated_at AS "updatedAt",
            (w.due_date< (now() AT TIME ZONE 'Asia/Shanghai')::date AND w.status NOT IN ('COMPLETED','CANCELLED')) AS overdue,
            (w.due_date BETWEEN (now() AT TIME ZONE 'Asia/Shanghai')::date AND (now() AT TIME ZONE 'Asia/Shanghai')::date+3
                AND w.status NOT IN ('COMPLETED','CANCELLED')) AS "dueSoon"
        FROM project_work w LEFT JOIN iam_employee e ON e.id=w.owner_id
            LEFT JOIN iam_employee reporter ON reporter.id=w.reported_by
            LEFT JOIN project_work issue_task ON issue_task.source_issue_id=w.id AND issue_task.project_id=w.project_id
            LEFT JOIN project_work s ON s.id=w.stage_id AND s.project_id=w.project_id
            LEFT JOIN project_work x ON x.id=w.execution_id AND x.project_id=w.project_id
            LEFT JOIN project_activity a ON a.id=w.activity_id AND a.project_id=w.project_id
            LEFT JOIN project_material m ON m.id=w.material_id AND m.project_id=w.project_id
        """;
    public ProjectExecutionService(JdbcTemplate jdbc,ProjectDirectory directory,ProjectService projects,ProjectAudit audit,ObjectMapper mapper,MaterialPresetWriter materialPresets,ResourceService resources) {
        this.jdbc=jdbc; this.directory=directory; this.projects=projects; this.audit=audit; this.mapper=mapper; this.materialPresets=materialPresets; this.resources=resources;
    }
    @Transactional(readOnly=true)
    public Map<String,Object> list(UUID id,Kind kind,int page) {
        var p=projects.require(id); page(page);
        var items=jdbc.queryForList(WORK+" WHERE w.project_id=? AND w.kind=? ORDER BY w.created_at,w.id LIMIT 25 OFFSET ?",id,kind.name(),page*25);
        items.forEach(w -> decorate(w,p));
        return Map.of("items",items,"page",page,"total",count("SELECT count(*) FROM project_work WHERE project_id=? AND kind=?",id,kind.name()));
    }
    @Transactional(readOnly=true)
    public Map<String,Object> options(UUID id) {
        var p=projects.require(id);
        return Map.of("stages",jdbc.queryForList("SELECT id,name FROM project_work WHERE project_id=? AND kind='STAGE' ORDER BY created_at,id",id),
                "executions",jdbc.queryForList("SELECT id,name FROM project_work WHERE project_id=? AND kind='EXECUTION' ORDER BY created_at,id",id),
                "activities",moduleEnabled(p,"activities")
                    ? jdbc.queryForList("SELECT id,name FROM project_activity WHERE project_id=? ORDER BY created_at,id",id) : List.of(),
                "materials",jdbc.queryForList("SELECT id,name FROM project_material WHERE project_id=? ORDER BY created_at,id",id));
    }
    public UUID save(UUID project,UUID id,Work input) {
        var p=lock(project); projects.requireManage(p);
        // 新类型项目不再引入里程碑；历史模板项目的既有里程碑仍可正常读取和维护。
        if (input.kind()==Kind.MILESTONE && "TYPE".equals(((JsonNode)p.get("snapshot")).path("source").asText()))
            fail("WORK_KIND_DISABLED","当前项目不使用里程碑，请直接创建任务");
        Map<String,Object> before=id==null?null:require(project,id);
        if(before!=null && Set.of("COMPLETED","CANCELLED").contains(before.get("status"))) fail("WORK_FINAL_STATE","完成或取消的记录须先重新开启，再修改计划");
        if (before!=null) { revision(before,input.revision()); if (!input.kind().name().equals(before.get("kind"))) fail("WORK_KIND_IMMUTABLE","不能变更记录类别"); }
        if (input.startDate()!=null && input.dueDate()!=null && input.dueDate().isBefore(input.startDate())) throw new ApiException("WORK_DATE_RANGE","截止日期不能早于开始日期",HttpStatus.BAD_REQUEST,Map.of("dueDate","截止日期不能早于开始日期"));
        if (input.ownerId()!=null) member(project,input.ownerId());
        for (UUID employee:input.collaborators()) member(project,employee);
        if (input.stageId()!=null) relation(project,input.stageId(),"STAGE",id);
        if (input.executionId()!=null) relation(project,input.executionId(),"EXECUTION",id);
        if (input.kind()==Kind.STAGE && (input.stageId()!=null || input.executionId()!=null)) fail("INVALID_WORK_RELATION","阶段不能再关联其他阶段或事项");
        if (input.kind()!=Kind.TASK && input.executionId()!=null) fail("INVALID_WORK_RELATION","只有任务可关联执行事项");
        validateTaskRelations(project,p,input,before);
        validateType(p,input,before);
        if (before!=null && input.kind()==Kind.EXECUTION && !input.executionType().equals(before.get("executionType"))
                && count("SELECT count(*) FROM project_material WHERE project_id=? AND work_id=?",project,id)>0)
            fail("EXECUTION_MATERIAL_TYPE_FIXED","事项已有材料要求，不能直接切换类型；请保留原事项历史并新建正确类型的事项");
        String collaborators="{"+String.join(",",input.collaborators().stream().map(UUID::toString).sorted().toList())+"}";
        if (id==null) {
            if (count("SELECT count(*) FROM project_work WHERE project_id=?",project)>=2000) fail("WORK_LIMIT","单项目最多维护 2000 条通用执行记录");
            id=UUID.randomUUID();
            jdbc.update("""
                INSERT INTO project_work(id,project_id,kind,name,description,stage_id,execution_id,execution_type,owner_id,
                    collaborators,start_date,due_date,priority,location,participants,activity_id,enterprise_id,material_id) VALUES (?,?,?,?,?,?,?,?,?,?::uuid[],?,?,?,?,?,?,?,?)
                """,id,project,input.kind().name(),input.name().trim(),input.description().trim(),input.stageId(),input.executionId(),input.executionType(),input.ownerId(),
                    collaborators,input.startDate(),input.dueDate(),input.priority().name(),input.location().trim(),input.participants().trim(),input.activityId(),input.enterpriseId(),input.materialId());
        } else {
            jdbc.update("""
                UPDATE project_work SET name=?,description=?,stage_id=?,execution_id=?,execution_type=?,owner_id=?,collaborators=?::uuid[],
                    start_date=?,due_date=?,priority=?,location=?,participants=?,activity_id=?,enterprise_id=?,material_id=?,revision=revision+1,updated_at=now() WHERE id=? AND project_id=?
                """,input.name().trim(),input.description().trim(),input.stageId(),input.executionId(),input.executionType(),input.ownerId(),collaborators,
                    input.startDate(),input.dueDate(),input.priority().name(),input.location().trim(),input.participants().trim(),input.activityId(),input.enterpriseId(),input.materialId(),id,project);
        }
        // 共享企业首次关联时校验类别及启用状态并保存快照；失败会回滚任务及审计。
        resources.use(project,input.enterpriseId(),ResourceService.Kind.ENTERPRISE,"TASK_ENTERPRISE",id);
        if (before==null && input.kind()==Kind.EXECUTION) materialPresets.execution(project,id,input.executionType(),((JsonNode)p.get("snapshot")).path("definition"));
        audit.record(before==null?"WORK_CREATE":"WORK_UPDATE","project_work",id,project,input.reason(),before,require(project,id));
        return id;
    }
    /** 成员反馈不等于管理计划；提交时复核项目状态、有效成员及执行权限。 */
    public UUID reportIssue(UUID project,IssueReport input) {
        var p=lock(project);
        if(!projects.canManage(p) && !projects.canExecuteMember(project)) denied();
        if(count("SELECT count(*) FROM project_work WHERE project_id=?",project)>=2000) fail("WORK_LIMIT","单项目最多维护 2000 条通用执行记录");
        UUID id=UUID.randomUUID();
        jdbc.update("INSERT INTO project_work(id,project_id,kind,name,description,reported_by) VALUES (?,?,'ISSUE',?,?,?)",id,project,input.name().trim(),input.description().trim(),directory.actor().employeeId());
        audit.record("ISSUE_REPORTED","project_work",id,project,"提交问题反馈",null,require(project,id));
        return id;
    }
    /** 同一反馈只能转出一个任务；转交处理不会把尚未解决的问题自动标记完成。 */
    public UUID taskFromIssue(UUID project,UUID issue,Work input) {
        var p=lock(project);projects.requireManage(p);
        var source=require(project,issue);
        if(!"ISSUE".equals(source.get("kind")) || input.kind()!=Kind.TASK) fail("INVALID_WORK_RELATION","只有问题反馈可以转为正式任务");
        if(source.get("createdTaskId")!=null) throw new ApiException("ISSUE_ALREADY_ASSIGNED","该问题已经生成处理任务，请查看已有任务",HttpStatus.CONFLICT);
        if(Set.of("COMPLETED","CANCELLED").contains(source.get("status"))) fail("WORK_FINAL_STATE","请先重新开启问题，再安排后续任务");
        UUID task=save(project,null,input);
        jdbc.update("UPDATE project_work SET source_issue_id=? WHERE id=? AND project_id=?",issue,task,project);
        audit.record("ISSUE_TASK_CREATE","project_work",task,project,input.reason(),Map.of("issueId",issue),require(project,task));
        return task;
    }
    public void progress(UUID project,UUID id,Progress input) {
        var p=lock(project); var before=require(project,id); requireExecution(p,before); revision(before,input.revision());
        String from=(String)before.get("status"), to=input.status().name();
        if ("CANCELLED".equals(to) && !projects.canManage(p)) denied();
        if ("CANCELLED".equals(to) && !Set.of("TASK","EXECUTION","ISSUE").contains(before.get("kind"))) fail("INVALID_WORK_STATE","只有任务、执行事项和问题允许取消");
        if ("BLOCKED".equals(to) && !Set.of("TASK","ISSUE").contains(before.get("kind"))) fail("INVALID_WORK_STATE","只有任务与问题允许标记阻塞");
        // 终态重新打开交由管理者；成员不能修改已经定稿的结果。
        if (Set.of("COMPLETED","CANCELLED").contains(from) && (!projects.canManage(p) || !"NOT_STARTED".equals(to)))
            fail("WORK_FINAL_STATE","完成或取消的记录须由项目管理者重新开启后修改");
        if (("COMPLETED".equals(to) && input.progress()!=100) || ("NOT_STARTED".equals(to) && input.progress()!=0)
                || (Set.of("IN_PROGRESS","BLOCKED").contains(to) && input.progress()==100)) fail("INVALID_PROGRESS","未开始进度须为 0，完成须为 100，进行中或阻塞须小于 100");
        // 普通完成操作只需状态与进度一致；结果允许留空，实际操作者及变更前后值仍自动审计。
        jdbc.update("UPDATE project_work SET status=?,progress=?,result=?,revision=revision+1,updated_at=now() WHERE id=? AND project_id=?",to,input.progress(),input.result().trim(),id,project);
        audit.record("WORK_PROGRESS","project_work",id,project,input.reason(),before,require(project,id));
    }
    @Transactional(readOnly=true)
    public Map<String,Object> indicators(UUID project,int page) {
        projects.require(project); page(page);
        return Map.of("items",jdbc.queryForList("SELECT * FROM project_indicator WHERE project_id=? ORDER BY created_at,id LIMIT 25 OFFSET ?",project,page*25),
                "page",page,"total",count("SELECT count(*) FROM project_indicator WHERE project_id=?",project));
    }
    public UUID indicator(UUID project,UUID id,Indicator input) {
        var p=lock(project); projects.requireManage(p);
        Map<String,Object> before=null;
        if (id!=null) {
            var rows=jdbc.queryForList("SELECT * FROM project_indicator WHERE project_id=? AND id=?",project,id);
            if (rows.isEmpty()) missing(); before=rows.getFirst(); revision(before,input.revision());
        }
        if (input.actual().signum()>0 && input.explanation().isBlank()) fail("INDICATOR_EVIDENCE_REQUIRED","填报完成值时请说明统计依据");
        if (id==null) {
            if (count("SELECT count(*) FROM project_indicator WHERE project_id=?",project)>=200) fail("INDICATOR_LIMIT","单项目最多配置 200 个指标");
            id=UUID.randomUUID();
            jdbc.update("INSERT INTO project_indicator(id,project_id,name,unit,target,actual,calculation,explanation) VALUES (?,?,?,?,?,?,?,?)",id,project,input.name().trim(),input.unit().trim(),input.target(),input.actual(),input.calculation().trim(),input.explanation().trim());
        } else jdbc.update("UPDATE project_indicator SET name=?,unit=?,target=?,actual=?,calculation=?,explanation=?,revision=revision+1 WHERE id=? AND project_id=?",input.name().trim(),input.unit().trim(),input.target(),input.actual(),input.calculation().trim(),input.explanation().trim(),id,project);
        audit.record("INDICATOR_SAVE","project_indicator",id,project,input.reason(),before,jdbc.queryForMap("SELECT * FROM project_indicator WHERE id=?",id));
        return id;
    }
    @Transactional(readOnly=true)
    public Map<String,Object> logs(UUID project,UUID work,int page) {
        projects.require(project); require(project,work); page(page);
        return Map.of("items",jdbc.queryForList("""
            SELECT l.id,l.content,l.occurred_at AS "occurredAt",e.display_name AS "actorName"
            FROM project_work_log l JOIN iam_employee e ON e.id=l.actor_id
            WHERE l.project_id=? AND l.work_id=? ORDER BY l.occurred_at DESC,l.id LIMIT 25 OFFSET ?
            """,project,work,page*25),"page",page,"total",count("SELECT count(*) FROM project_work_log WHERE project_id=? AND work_id=?",project,work));
    }
    public void log(UUID project,UUID work,Log input) {
        var p=lock(project); var w=require(project,work); requireExecution(p,w);
        if (Set.of("COMPLETED","CANCELLED").contains(w.get("status"))) fail("WORK_FINAL_STATE","完成或取消的记录重新开启后才能追加执行日志");
        UUID id=UUID.randomUUID();
        jdbc.update("INSERT INTO project_work_log(id,project_id,work_id,actor_id,content) VALUES (?,?,?,?,?)",id,project,work,directory.actor().employeeId(),input.content().trim());
        audit.record("WORK_LOG_APPEND","project_work_log",id,project,"追加过程日志",null,Map.of("workId",work,"content",input.content().trim()));
    }
    private Map<String,Object> lock(UUID project) {
        directory.lockForProjectWrite(); jdbc.queryForList("SELECT id FROM project_record WHERE id=? FOR UPDATE",project);
        var p=projects.require(project);
        if (!"ACTIVE".equals(p.get("status"))) fail("PROJECT_NOT_ACTIVE","立项确认进入执行中后才能维护执行数据；取消及关闭状态只读");
        return p;
    }
    private Map<String,Object> require(UUID project,UUID id) {
        var rows=jdbc.queryForList(WORK+" WHERE w.project_id=? AND w.id=?",project,id);
        if (rows.isEmpty()) missing(); var row=rows.getFirst(); decode(row); return row;
    }
    private void member(UUID project,UUID id) {
        directory.requireEmployee(id,false);
        if (count("SELECT count(*) FROM project_membership WHERE project_id=? AND employee_id=? AND left_at IS NULL",project,id)!=1)
            fail("WORK_MEMBER_REQUIRED","负责人和协作人必须是当前项目在职成员");
    }
    private void relation(UUID project,UUID reference,String kind,UUID id) {
        if (reference.equals(id) || count("SELECT count(*) FROM project_work WHERE project_id=? AND id=? AND kind=?",project,reference,kind)!=1)
            fail("INVALID_WORK_RELATION","关联对象必须属于当前项目且类别正确");
    }
    /** 不信任客户端下拉选项；项目复合外键之外仍检查任务类别和显式模块开关。 */
    private void validateTaskRelations(UUID project,Map<String,Object> p,Work input,Map<String,Object> before) {
        if (input.kind()!=Kind.TASK && (input.activityId()!=null || input.enterpriseId()!=null || input.materialId()!=null))
            fail("INVALID_WORK_RELATION","只有任务可关联活动、企业或材料项");
        if (input.activityId()!=null) {
            if (!moduleEnabled(p,"activities")) fail("MODULE_DISABLED","当前项目未启用活动模块");
            if (count("SELECT count(*) FROM project_activity WHERE project_id=? AND id=?",project,input.activityId())!=1)
                fail("INVALID_WORK_RELATION","关联活动必须属于当前项目");
        }
        if (input.materialId()!=null && count("SELECT count(*) FROM project_material WHERE project_id=? AND id=?",project,input.materialId())!=1)
            fail("INVALID_WORK_RELATION","关联材料必须属于当前项目");
        if (input.enterpriseId()!=null) {
            var enterprise=resources.requireForProject((UUID)p.get("id"),input.enterpriseId());
            // 已停用或合并来源仍可保留历史关联；新关联必须选择启用企业，且不能用讲师等资源冒充。
            boolean retained=before!=null && input.enterpriseId().equals(before.get("enterpriseId"));
            if (!"ENTERPRISE".equals(enterprise.get("kind")) || (!retained && !"ACTIVE".equals(enterprise.get("status"))))
                fail("RESOURCE_UNAVAILABLE","关联企业必须是启用的企业资源");
        }
    }
    private boolean moduleEnabled(Map<String,Object> p,String module) {
        for (JsonNode enabled:(JsonNode)p.get("enabledModules")) if (module.equals(enabled.asText())) return true;
        return false;
    }
    private void validateType(Map<String,Object> p,Work input,Map<String,Object> before) {
        if (input.kind()!=Kind.EXECUTION) {
            if (!input.executionType().isEmpty() || !input.location().isEmpty() || !input.participants().isEmpty()) fail("INVALID_EXECUTION_FIELDS","非执行事项不接受事项类型、地点和参与情况字段");
            return;
        }
        JsonNode selected=null;
        for (JsonNode type:((JsonNode)p.get("snapshot")).path("definition").path("executionTypes")) if (type.path("name").asText().equals(input.executionType())) selected=type;
        if (selected==null) fail("EXECUTION_TYPE_REQUIRED","请选择本项目模板快照中启用的执行事项类型");
        Set<String> fields=new HashSet<>(); selected.path("fields").forEach(f -> fields.add(f.asText()));
        if ((!fields.contains("location") && !input.location().isEmpty()) || (!fields.contains("participants") && !input.participants().isEmpty()))
            fail("EXECUTION_FIELD_DISABLED","所选事项类型未启用该字段");
        if (before!=null && !input.executionType().equals(before.get("executionType"))
                && ((!fields.contains("location") && !before.get("location").toString().isBlank()) || (!fields.contains("participants") && !before.get("participants").toString().isBlank())))
            fail("EXECUTION_TYPE_DATA_LOSS","新事项类型无法保留已填写字段，请选择兼容类型");
    }
    private boolean executable(Map<String,Object> p,Map<String,Object> w) {
        if (projects.canManage(p)) return true;
        if (!Set.of("TASK","EXECUTION").contains(w.get("kind")) || directory.actor().getAuthorities().stream().noneMatch(a -> a.getAuthority().equals("project:execute"))) return false;
        UUID actor=directory.actor().employeeId();
        boolean assigned=actor.equals(w.get("ownerId"));
        for (JsonNode employee:(JsonNode)w.get("collaborators")) assigned|=actor.toString().equals(employee.asText());
        return assigned && count("SELECT count(*) FROM project_membership WHERE project_id=? AND employee_id=? AND left_at IS NULL",p.get("id"),actor)==1;
    }
    private void requireExecution(Map<String,Object> p,Map<String,Object> w) { if (!executable(p,w)) denied(); }
    private void decorate(Map<String,Object> w,Map<String,Object> p) { decode(w); w.put("canExecute","ACTIVE".equals(p.get("status")) && executable(p,w)); }
    private void decode(Map<String,Object> w) { try { w.put("collaborators",mapper.readTree((String)w.get("collaborators"))); } catch(JsonProcessingException e) { throw new IllegalStateException("执行成员数据异常",e); } }
    private void denied() { throw new ApiException("WORK_READ_ONLY","只能更新本人获分配的任务或执行事项",HttpStatus.FORBIDDEN); }
    private void missing() { throw new ApiException("WORK_NOT_FOUND","执行记录不存在或不属于当前项目",HttpStatus.NOT_FOUND); }
    private void page(int page) { if (page<0 || page>100000) fail("INVALID_PAGE","页码超出范围"); }
    private long count(String sql,Object... args) { return Objects.requireNonNull(jdbc.queryForObject(sql,Long.class,args)); }
}
