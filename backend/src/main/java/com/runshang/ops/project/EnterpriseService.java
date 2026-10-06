package com.runshang.ops.project;

import static com.runshang.ops.project.TemplateCatalogService.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.runshang.ops.common.exception.ApiException;
import jakarta.validation.constraints.*;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 企业辅导无需活动模块；执行前校验诊断要素，后续任务保留服务记录和企业快照来源。 */
@Service
@Transactional
@PreAuthorize("hasAuthority('project:read')")
public class EnterpriseService {
    public record Input(@NotBlank @Size(max=160) String name,@NotBlank @Size(max=100) String serviceType,
            @NotNull @Size(max=100) Set<@NotNull UUID> enterpriseIds,@NotNull @Size(max=50) Set<@NotNull UUID> expertIds,
            @NotNull @Size(max=200) String contact,@NotNull @Size(max=3000) String situation,@NotNull @Size(max=3000) String problem,
            @NotNull @Size(max=2000) String objective,@NotNull @Size(max=3000) String diagnosis,@NotNull @Size(max=3000) String advice,
            @NotNull @Size(max=3000) String feedback,@NotNull @Size(max=3000) String result,
            @NotNull @Pattern(regexp="PLANNED|EXECUTED|FOLLOWING|CLOSED") String status,
            @NotNull @PositiveOrZero Long revision,@NotBlank @Size(max=1000) String reason) {}
    private final JdbcTemplate jdbc; private final ModuleAccess access; private final ResourceService resources;
    private final ProjectAudit audit; private final ObjectMapper mapper;
    public EnterpriseService(JdbcTemplate jdbc,ModuleAccess access,ResourceService resources,ProjectAudit audit,ObjectMapper mapper) { this.jdbc=jdbc; this.access=access; this.resources=resources; this.audit=audit; this.mapper=mapper; }
    @Transactional(readOnly=true)
    public List<Map<String,Object>> list(UUID project) {
        access.read(project,"enterpriseService"); var rows=jdbc.queryForList("SELECT s.*,to_json(enterprise_ids)::text AS enterprises,to_json(expert_ids)::text AS experts FROM enterprise_service s WHERE project_id=? ORDER BY created_at,id LIMIT 2000",project);
        rows.forEach(row -> { row.remove("enterprise_ids"); row.remove("expert_ids"); try { row.put("enterprises",mapper.readTree((String)row.get("enterprises"))); row.put("experts",mapper.readTree((String)row.get("experts"))); } catch (com.fasterxml.jackson.core.JsonProcessingException e) { throw new IllegalStateException(e); } }); return rows;
    }
    public UUID save(UUID project,UUID id,Input input) {
        access.write(project,"enterpriseService"); var before=id==null?null:require(project,id);
        if (before!=null) { revision(before,input.revision()); if ("CLOSED".equals(before.get("status")) && !"PLANNED".equals(input.status())) fail("SERVICE_CLOSED","已闭环辅导须先重新开启为计划中"); }
        if (!"PLANNED".equals(input.status()) && (input.enterpriseIds().isEmpty() || input.contact().isBlank() || input.situation().isBlank() || input.problem().isBlank() || input.objective().isBlank() || input.diagnosis().isBlank() || input.advice().isBlank())) fail("SERVICE_INCOMPLETE","已执行辅导须补齐企业、联系人、现状、问题、目标、诊断和建议");
        if ("CLOSED".equals(input.status()) && (input.feedback().isBlank() || input.result().isBlank())) fail("SERVICE_RESULT","闭环前须填写企业反馈及完成结果");
        if (id==null) {
            if (Objects.requireNonNull(jdbc.queryForObject("SELECT count(*) FROM enterprise_service WHERE project_id=?",Long.class,project))>=2000) fail("SERVICE_LIMIT","单项目最多 2000 条企业服务记录");
            id=UUID.randomUUID(); jdbc.update("""
                INSERT INTO enterprise_service(id,project_id,name,service_type,enterprise_ids,expert_ids,contact,situation,problem,objective,diagnosis,advice,feedback,result,status)
                VALUES (?,?,?,?,?::uuid[],?::uuid[],?,?,?,?,?,?,?,?,?)
                """,id,project,input.name().trim(),input.serviceType().trim(),array(input.enterpriseIds()),array(input.expertIds()),input.contact().trim(),input.situation().trim(),input.problem().trim(),input.objective().trim(),input.diagnosis().trim(),input.advice().trim(),input.feedback().trim(),input.result().trim(),input.status());
        } else jdbc.update("""
            UPDATE enterprise_service SET name=?,service_type=?,enterprise_ids=?::uuid[],expert_ids=?::uuid[],contact=?,situation=?,problem=?,objective=?,diagnosis=?,advice=?,feedback=?,result=?,status=?,revision=revision+1 WHERE id=?
            """,input.name().trim(),input.serviceType().trim(),array(input.enterpriseIds()),array(input.expertIds()),input.contact().trim(),input.situation().trim(),input.problem().trim(),input.objective().trim(),input.diagnosis().trim(),input.advice().trim(),input.feedback().trim(),input.result().trim(),input.status(),id);
        for (UUID enterprise:input.enterpriseIds()) resources.use(project,enterprise,ResourceService.Kind.ENTERPRISE,"SERVICE_ENTERPRISE",id);
        for (UUID expert:input.expertIds()) resources.use(project,expert,ResourceService.Kind.LECTURER,"SERVICE_EXPERT",id);
        audit.record("ENTERPRISE_SERVICE_SAVE","enterprise_service",id,project,input.reason(),before,require(project,id)); return id;
    }
    public UUID task(UUID project,UUID service,ProjectRequests.RevisionInput input) {
        access.write(project,"enterpriseService"); var source=require(project,service); revision(source,input.revision());
        if (Objects.requireNonNull(jdbc.queryForObject("SELECT count(*) FROM project_work WHERE project_id=?",Long.class,project))>=2000) fail("WORK_LIMIT","单项目执行记录达到上限");
        UUID id=UUID.randomUUID(); jdbc.update("INSERT INTO project_work(id,project_id,kind,name,description,service_id) VALUES (?,?,'TASK',?,?,?)",id,project,"跟进："+source.get("name").toString().substring(0,Math.min(150,source.get("name").toString().length())),source.get("advice"),service);
        jdbc.update("UPDATE enterprise_service SET revision=revision+1 WHERE id=?",service);
        audit.record("SERVICE_FOLLOWUP_TASK","project_work",id,project,input.reason(),null,Map.of("serviceId",service)); return id;
    }
    private Map<String,Object> require(UUID project,UUID id) { var rows=jdbc.queryForList("SELECT id,name,service_type,contact,situation,problem,objective,diagnosis,advice,feedback,result,status,revision,to_json(enterprise_ids)::text AS enterprises,to_json(expert_ids)::text AS experts FROM enterprise_service WHERE project_id=? AND id=?",project,id); if (rows.isEmpty()) throw new ApiException("SERVICE_NOT_FOUND","服务记录不存在或无权访问",HttpStatus.NOT_FOUND); return rows.getFirst(); }
    private String array(Set<UUID> ids) { return "{"+String.join(",",ids.stream().map(UUID::toString).sorted().toList())+"}"; }
}
