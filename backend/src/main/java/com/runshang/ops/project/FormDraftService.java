package com.runshang.ops.project;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.identity.management.ProjectDirectory;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 员工私有草稿：身份从会话取得，恢复时重查项目/资源权限，不在浏览器持久化业务输入。 */
@Service
@Transactional
@PreAuthorize("isAuthenticated()")
public class FormDraftService {
    public record Input(@NotNull JsonNode content, @NotNull @PositiveOrZero Long revision) {}
    public record View(JsonNode content, long revision, Instant updatedAt) {}
    private final JdbcTemplate jdbc;
    private final ObjectMapper mapper;
    private final ProjectDirectory directory;
    private final ProjectService projects;
    private final VenueLayoutService layouts;

    public FormDraftService(JdbcTemplate jdbc, ObjectMapper mapper, ProjectDirectory directory, ProjectService projects,VenueLayoutService layouts) {
        this.jdbc=jdbc; this.mapper=mapper; this.directory=directory; this.projects=projects;this.layouts=layouts;
    }

    public View get(String key) {
        authorize(key);
        var rows=jdbc.queryForList("SELECT content::text,revision,updated_at FROM employee_form_draft WHERE employee_id=? AND draft_key=?", directory.actor().employeeId(), key);
        if (rows.isEmpty()) return new View(null, 0, null);
        var row=rows.getFirst();
        try {
            return new View(mapper.readTree(row.get("content").toString()), ((Number)row.get("revision")).longValue(), ((java.sql.Timestamp)row.get("updated_at")).toInstant());
        } catch (java.io.IOException e) { throw new IllegalStateException("草稿内容无法读取", e); }
    }

    public View save(String key, Input input) {
        directory.lockForProjectWrite();
        authorize(key);
        validateContent(input.content(),key.startsWith("venue-layout:")?2_000_000:65536);
        // 草稿与正式方案共用素材引用边界，回收完成的旧标识不能再次写成可恢复草稿。
        if(key.startsWith("venue-layout:")){
            String[] scope=key.split(":");UUID venue=id(scope[1]),project=scope.length==4?id(scope[2]):null,activity=scope.length==4?id(scope[3]):null;
            VenueVisualAssetService.requireReferences(jdbc,VenueLayoutDocument.validate(input.content().path("document")),venue,project,activity);
            var image=input.content().path("modeling").path("image");
            if(image.has("id"))VenueVisualAssetService.reference(jdbc,id(image.path("id").asText()),venue,project,activity);
        }
        int changed;
        if (input.revision()==0) {
            changed=jdbc.update("INSERT INTO employee_form_draft(employee_id,draft_key,content) VALUES (?,?,?::jsonb) ON CONFLICT DO NOTHING", directory.actor().employeeId(), key, input.content().toString());
        } else {
            changed=jdbc.update("UPDATE employee_form_draft SET content=?::jsonb,revision=revision+1,updated_at=now() WHERE employee_id=? AND draft_key=? AND revision=?", input.content().toString(), directory.actor().employeeId(), key, input.revision());
        }
        if (changed!=1) conflict();
        return get(key);
    }

    /** 只删除调用者看到的草稿版本，正式保存后也不能抹除另一个窗口的新输入。 */
    public void delete(String key, long revision) {
        directory.lockForProjectWrite();
        authorize(key);
        int deleted=jdbc.update("DELETE FROM employee_form_draft WHERE employee_id=? AND draft_key=? AND revision=?", directory.actor().employeeId(), key, revision);
        if (deleted==0 && get(key).revision()!=0) conflict();
    }

    static void validateContent(JsonNode content) {
        validateContent(content,65536);
    }
    private static void validateContent(JsonNode content,int maximum) {
        if (content==null || !content.isObject() || content.toString().getBytes(StandardCharsets.UTF_8).length>maximum)
            throw new ApiException("DRAFT_INVALID", "草稿内容过长或格式不正确", HttpStatus.BAD_REQUEST);
    }

    private void authorize(String key) {
        String[] parts=key.split(":", -1);
        String kind=parts[0];
        // 场地草稿继续归员工本人；每次恢复和保存都使用正式场地/活动的编辑授权，不能借草稿绕过项目范围。
        if(kind.equals("venue-layout")&&(parts.length==2||parts.length==4)) {
            layouts.authorizeModelAnalysis(id(parts[1]),parts.length==4?id(parts[2]):null,parts.length==4?id(parts[3]):null);
            return;
        }
        if (kind.equals("project-create") && parts.length==1) {
            requirePermission("project:read");
            if (!directory.canManage()) denied();
            return;
        }
        if (kind.equals("resource-new") && parts.length==2 && Set.of("ENTERPRISE","LECTURER","PARTNER","VENUE").contains(parts[1])) {
            requirePermission("resource:read"); requirePermission("resource:manage"); return;
        }
        if (kind.equals("resource-edit") && parts.length==2) {
            requirePermission("resource:read"); requirePermission("resource:manage");
            if (!Boolean.TRUE.equals(jdbc.queryForObject("SELECT EXISTS(SELECT 1 FROM business_resource WHERE id=? AND deleted_at IS NULL)", Boolean.class, id(parts[1])))) denied();
            return;
        }
        if (Set.of("activity-new","activity-edit","activity-copy").contains(kind)
                && parts.length==(kind.equals("activity-new") ? 2 : 3)) {
            requirePermission("project:read");
            UUID project=id(parts[1]);
            var record=projects.require(project); projects.requireManage(record);
            if (!Set.of("DRAFT","ACTIVE").contains(record.get("status"))) denied();
            var modules=(JsonNode)record.get("enabledModules");
            boolean enabled=false;
            for (JsonNode module:modules) if (module.asText().equals("activities")) enabled=true;
            if (!enabled) denied();
            if (parts.length==3 && !Boolean.TRUE.equals(jdbc.queryForObject("SELECT EXISTS(SELECT 1 FROM project_activity WHERE project_id=? AND id=?)", Boolean.class, project, id(parts[2])))) denied();
            return;
        }
        throw new ApiException("DRAFT_KEY_INVALID", "不支持此表单草稿", HttpStatus.BAD_REQUEST);
    }
    private UUID id(String text) {
        try { return UUID.fromString(text); }
        catch (IllegalArgumentException e) { throw new ApiException("DRAFT_KEY_INVALID", "草稿标识不正确", HttpStatus.BAD_REQUEST); }
    }
    private void requirePermission(String permission) {
        if (directory.actor().getAuthorities().stream().noneMatch(a -> permission.equals(a.getAuthority()))) denied();
    }
    private void denied() { throw new ApiException("DRAFT_FORBIDDEN", "当前账号无法恢复或保存此表单草稿", HttpStatus.FORBIDDEN); }
    private void conflict() { throw new ApiException("DRAFT_CONFLICT", "另一个窗口已更新草稿，请重新打开表单后恢复", HttpStatus.CONFLICT); }
}
