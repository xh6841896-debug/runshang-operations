package com.runshang.ops.project;

import static com.runshang.ops.project.TemplateCatalogService.*;
import jakarta.validation.constraints.*;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 组织单位职责保存在活动中，联系人沿用使用时快照；不触发外部消息。 */
@Service
@Transactional
@PreAuthorize("hasAuthority('project:read')")
public class ActivityPartnerService {
    public record Input(@NotNull UUID resourceId,@NotNull @Pattern(regexp="HOST|ORGANIZER|COORGANIZER|SUPPORT") String role,
            @NotNull @Size(max=1000) String duties,@Size(max=100) String source,@NotNull @PositiveOrZero Long revision,@Size(max=1000) String reason) {}
    private final JdbcTemplate jdbc; private final ModuleAccess access; private final ResourceService resources; private final ProjectAudit audit;
    public ActivityPartnerService(JdbcTemplate jdbc,ModuleAccess access,ResourceService resources,ProjectAudit audit) { this.jdbc=jdbc; this.access=access; this.resources=resources; this.audit=audit; }
    @Transactional(readOnly=true)
    public List<Map<String,Object>> list(UUID project,UUID activity) { access.read(project,"activities"); access.activity(project,activity); return jdbc.queryForList("SELECT a.*,u.snapshot::text AS snapshot FROM activity_partner a JOIN project_resource_usage u ON u.subject_id=a.id AND u.subject_kind='ACTIVITY_PARTNER' AND u.project_id=a.project_id WHERE a.project_id=? AND a.activity_id=? ORDER BY a.role,a.id",project,activity); }
    public UUID save(UUID project,UUID activity,UUID id,Input input) {
        access.write(project,"activities"); access.activeActivity(project,activity); Map<String,Object> before=null;
        if (id!=null) { var rows=jdbc.queryForList("SELECT * FROM activity_partner WHERE project_id=? AND activity_id=? AND id=?",project,activity,id); if (rows.isEmpty()) fail("PARTNER_NOT_FOUND","组织单位关联不存在"); before=rows.getFirst(); revision(before,input.revision()); if (!input.resourceId().equals(before.get("resource_id"))) fail("PARTNER_HISTORY","不能替换历史单位，请新增关联"); }
        // 新表单省略名单来源；保留旧记录及兼容旧客户端的字段。
        String source=input.source()==null?(before==null?"":(String)before.get("source")):input.source().trim();
        if (id==null) { id=UUID.randomUUID(); jdbc.update("INSERT INTO activity_partner(id,project_id,activity_id,resource_id,role,duties,source) VALUES (?,?,?,?,?,?,?)",id,project,activity,input.resourceId(),input.role(),input.duties().trim(),source); }
        else jdbc.update("UPDATE activity_partner SET role=?,duties=?,source=?,revision=revision+1 WHERE id=?",input.role(),input.duties().trim(),source,id);
        resources.use(project,input.resourceId(),ResourceService.Kind.PARTNER,"ACTIVITY_PARTNER",id);
        audit.record("ACTIVITY_PARTNER_SAVE","activity_partner",id,project,input.reason(),before,input); return id;
    }
}
