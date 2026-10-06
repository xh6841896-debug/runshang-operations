package com.runshang.ops.project;

import static com.runshang.ops.project.TemplateCatalogService.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.runshang.ops.identity.management.ProjectDirectory;
import jakarta.validation.constraints.*;
import java.time.OffsetDateTime;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 普通项目人员只读取项目内历史快照；使用评价和线下沟通由管理者维护，关闭后只读。 */
@Service
@Transactional
@PreAuthorize("hasAuthority('project:read')")
public class ProjectResourceUsageService {
    public record Review(@NotBlank @Size(max=1000) String review,@NotBlank @Size(max=1000) String reason) {}
    public record Communication(@NotBlank @Size(max=200) String recipient,@NotBlank @Size(max=100) String channel,
            @NotNull OffsetDateTime occurredAt,@NotBlank @Size(max=2000) String result,@NotNull @Size(max=2000) String notes,
            @NotBlank @Size(max=1000) String reason) {}
    private final JdbcTemplate jdbc; private final ProjectService projects; private final ProjectDirectory directory; private final ProjectAudit audit; private final ObjectMapper mapper;
    public ProjectResourceUsageService(JdbcTemplate jdbc,ProjectService projects,ProjectDirectory directory,ProjectAudit audit,ObjectMapper mapper) { this.jdbc=jdbc; this.projects=projects; this.directory=directory; this.audit=audit; this.mapper=mapper; }
    @Transactional(readOnly=true)
    public List<Map<String,Object>> usages(UUID project,int page) {
        projects.require(project); page(page);
        var rows=jdbc.queryForList("SELECT id,subject_kind,subject_id,snapshot::text,internal_review,created_at FROM project_resource_usage WHERE project_id=? ORDER BY created_at DESC,id LIMIT 25 OFFSET ?",project,page*25);
        rows.forEach(row -> { try { row.put("snapshot",mapper.readTree((String)row.get("snapshot"))); } catch (com.fasterxml.jackson.core.JsonProcessingException e) { throw new IllegalStateException(e); } }); return rows;
    }
    public void review(UUID project,UUID id,Review input) {
        lock(project); var before=jdbc.queryForList("SELECT internal_review FROM project_resource_usage WHERE project_id=? AND id=?",project,id);
        if (before.isEmpty()) fail("RESOURCE_USAGE_NOT_FOUND","项目资源使用记录不存在");
        jdbc.update("UPDATE project_resource_usage SET internal_review=? WHERE project_id=? AND id=?",input.review().trim(),project,id);
        audit.record("RESOURCE_USE_REVIEW","project_resource_usage",id,project,input.reason(),before,Map.of("review",input.review().trim()));
    }
    @Transactional(readOnly=true)
    public List<Map<String,Object>> communications(UUID project,int page) {
        projects.require(project); page(page); return jdbc.queryForList("SELECT c.*,e.display_name AS actor_name FROM project_communication c JOIN iam_employee e ON e.id=c.actor_id WHERE project_id=? ORDER BY created_at DESC,id LIMIT 25 OFFSET ?",project,page*25);
    }
    public UUID communication(UUID project,Communication input) {
        lock(project); UUID id=UUID.randomUUID();
        jdbc.update("INSERT INTO project_communication(id,project_id,recipient,channel,occurred_at,result,notes,actor_id) VALUES (?,?,?,?,?,?,?,?)",id,project,input.recipient().trim(),input.channel().trim(),input.occurredAt(),input.result().trim(),input.notes().trim(),directory.actor().employeeId());
        audit.record("PROJECT_COMMUNICATION","project_communication",id,project,input.reason(),null,input); return id;
    }
    private void lock(UUID project) { directory.lockForProjectWrite(); jdbc.queryForList("SELECT id FROM project_record WHERE id=? FOR UPDATE",project); var p=projects.require(project); projects.requireManage(p); if (!"ACTIVE".equals(p.get("status"))) fail("PROJECT_NOT_ACTIVE","当前项目状态只允许读取历史记录"); }
    private void page(int page) { if (page<0 || page>100000) fail("INVALID_PAGE","页码无效"); }
}
