package com.runshang.ops.project;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.identity.management.ProjectDirectory;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 报名草稿、不可变历史及部门模板；复核活动权限、修订号并记录审计。 */
@Service
@Transactional
public class RegistrationPageService {
    private final JdbcTemplate jdbc;
    private final ObjectMapper mapper;
    private final ModuleAccess access;
    private final ProjectDirectory directory;
    private final ProjectAudit audit;

    public RegistrationPageService(JdbcTemplate jdbc, ObjectMapper mapper, ModuleAccess access, ProjectDirectory directory, ProjectAudit audit) {
        this.jdbc = jdbc;
        this.mapper = mapper;
        this.access = access;
        this.directory = directory;
        this.audit = audit;
    }

    @PreAuthorize("hasAuthority('project:read')")
    @Transactional(readOnly = true)
    public RegistrationPageService.PageView get(UUID project, UUID activity) {
        this.readable(project, activity);
        return this.view(activity);
    }

    @PreAuthorize("hasAuthority('project:read')")
    public RegistrationPageService.PageView save(UUID project, UUID activity, RegistrationPageService.DraftInput input) {
        this.writable(project, activity);
        JsonNode config = RegistrationPageDefinition.validate(input.definition());
        Map<String, Object> old = this.current(activity);
        this.revision(old, input.revision());
        this.jdbc
            .update(
                "INSERT INTO activity_registration_page(activity_id,project_id,draft,updated_by) VALUES (?,?,?::jsonb,?)\nON CONFLICT(activity_id) DO UPDATE SET draft=excluded.draft,revision=activity_registration_page.revision+1,updated_by=excluded.updated_by,updated_at=now()\n",
                new Object[]{activity, project, this.json(config), this.directory.actor().employeeId()}
            );
        this.audit
            .record(
                "REGISTRATION_PAGE_SAVE",
                "project_activity",
                activity,
                project,
                "保存报名页草稿",
                null,
                Map.of("fieldCount", config.path("fields").size(), "revision", input.revision() + 1L)
            );
        return this.view(activity);
    }

    @PreAuthorize("hasAuthority('project:read')")
    public RegistrationPageService.PageView publish(UUID project, UUID activity, RegistrationPageService.RevisionInput input) {
        this.writable(project, activity);
        Map<String, Object> row = this.current(activity);
        this.revision(row, input.revision());
        if (row == null) {
            throw new ApiException("REGISTRATION_PAGE_DRAFT", "请先保存报名页草稿", HttpStatus.CONFLICT);
        }

        this.appendVersion(project, activity, row, this.parse(row.get("draft")), "REGISTRATION_PAGE_PUBLISH");
        return this.view(activity);
    }

    @PreAuthorize("hasAuthority('project:read')")
    public RegistrationPageService.PageView restore(UUID project, UUID activity, RegistrationPageService.RestoreInput input) {
        this.writable(project, activity);
        Map<String, Object> row = this.current(activity);
        this.revision(row, input.revision());
        if (row == null) {
            throw new ApiException("REGISTRATION_PAGE_VERSION", "发布版本不存在", HttpStatus.NOT_FOUND);
        }

        List<Map<String, Object>> versions = this.jdbc
            .queryForList(
                "SELECT definition::text FROM activity_registration_page_version WHERE activity_id=? AND version=?", new Object[]{activity, input.version()}
            );
        if (versions.isEmpty()) {
            throw new ApiException("REGISTRATION_PAGE_VERSION", "发布版本不存在", HttpStatus.NOT_FOUND);
        }

        this.appendVersion(project, activity, row, this.parse(versions.getFirst().get("definition")), "REGISTRATION_PAGE_RESTORE");
        return this.view(activity);
    }

    @PreAuthorize("hasAuthority('project:read')")
    @Transactional(readOnly = true)
    public List<Map<String, Object>> templates() {
        boolean admin = this.directory.actor().getAuthorities().stream().anyMatch(a -> a.getAuthority().equals("ROLE_SYSTEM_ADMIN"));
        List<Map<String, Object>> rows = this.jdbc
            .queryForList(
                "SELECT id,name,definition::text,created_at AS \"createdAt\" FROM registration_page_template WHERE (? OR department_id=?) ORDER BY created_at DESC,id LIMIT 100",
                new Object[]{admin, this.directory.actor().departmentId()}
            );
        rows.forEach(row -> row.put("definition", this.parse(row.get("definition"))));
        return rows;
    }

    @PreAuthorize("hasAuthority('project:read')")
    public UUID saveTemplate(UUID project, UUID activity, RegistrationPageService.TemplateInput input) {
        this.writable(project, activity);
        JsonNode config = RegistrationPageDefinition.validate(input.definition());
        UUID id = UUID.randomUUID();
        this.jdbc
            .update(
                "INSERT INTO registration_page_template(id,department_id,name,definition,created_by) VALUES (?,?,?,?::jsonb,?)",
                new Object[]{id, this.directory.actor().departmentId(), input.name().trim(), this.json(config), this.directory.actor().employeeId()}
            );
        this.audit
            .record(
                "REGISTRATION_TEMPLATE_CREATE",
                "registration_page_template",
                id,
                project,
                "保存报名页模板",
                null,
                Map.of("name", input.name().trim(), "activityId", activity)
            );
        return id;
    }

    @Transactional(readOnly = true)
    public RegistrationPageService.PublishedPage published(UUID activity) {
        List<Map<String, Object>> rows = this.jdbc
            .queryForList(
                "SELECT p.published_version,v.definition::text FROM activity_registration_page p\nJOIN activity_registration_page_version v ON v.activity_id=p.activity_id AND v.version=p.published_version\nWHERE p.activity_id=?\n",
                new Object[]{activity}
            );
        return rows.isEmpty()
            ? new RegistrationPageService.PublishedPage(0, RegistrationPageDefinition.defaults(this.mapper))
            : new RegistrationPageService.PublishedPage(
                ((Number)rows.getFirst().get("published_version")).intValue(), this.parse(rows.getFirst().get("definition"))
            );
    }

    public JsonNode submissionSnapshot(UUID activity, JsonNode custom, int count, List<ActivityRegistrationService.Person> people) {
        RegistrationPageService.PublishedPage page = this.published(activity);
        int supplied = custom == null ? 0 : custom.path("version").asInt(-1);
        if (supplied != page.version()) {
            throw new ApiException("REGISTRATION_PAGE_CHANGED", "报名页面已更新，请刷新后重新填写并提交", HttpStatus.CONFLICT);
        }

        JsonNode data = RegistrationPageDefinition.answers(page.definition(), custom == null ? null : custom.path("data"), count, this.mapper);

        for (JsonNode field : page.definition().path("fields")) {
            if (field.path("id").asText().equals("position")
                && field.path("required").asBoolean()
                && people.stream().anyMatch(person -> person.position().isBlank())) {
                RegistrationPageDefinition.fail("请填写" + field.path("label").asText());
            }
        }

        ObjectNode result = this.mapper.createObjectNode();
        result.put("version", page.version());
        result.set("definition", page.definition());
        result.set("data", data);
        return result;
    }

    JsonNode personSnapshot(JsonNode snapshot, int index) {
        ObjectNode value = this.mapper.createObjectNode();
        value.set("version", snapshot.path("version"));
        value.set("fields", snapshot.path("definition").path("fields"));
        value.set("enterprise", snapshot.path("data").path("enterprise"));
        value.set("person", snapshot.path("data").path("participants").get(index));
        return value;
    }

    private void readable(UUID project, UUID activity) {
        this.access.read(project, "activities");
        this.access.read(project, "roster");
        this.access.activity(project, activity);
    }

    private void writable(UUID project, UUID activity) {
        this.access.write(project, "activities");
        this.access.read(project, "roster");
        this.access.activeActivity(project, activity);
    }

    private Map<String, Object> current(UUID activity) {
        List<Map<String, Object>> rows = this.jdbc
            .queryForList("SELECT draft::text,revision,published_version FROM activity_registration_page WHERE activity_id=?", new Object[]{activity});
        return rows.isEmpty() ? null : rows.getFirst();
    }

    private RegistrationPageService.PageView view(UUID activity) {
        Map<String, Object> row = this.current(activity);
        List<Map<String, Object>> history = this.jdbc
            .queryForList(
                "SELECT version,published_at AS \"publishedAt\" FROM activity_registration_page_version WHERE activity_id=? ORDER BY version DESC LIMIT 50",
                new Object[]{activity}
            );
        return new RegistrationPageService.PageView(
            row == null ? 0L : ((Number)row.get("revision")).longValue(),
            row == null ? 0 : ((Number)row.get("published_version")).intValue(),
            row == null ? RegistrationPageDefinition.defaults(this.mapper) : this.parse(row.get("draft")),
            history
        );
    }

    private void appendVersion(UUID project, UUID activity, Map<String, Object> row, JsonNode config, String action) {
        RegistrationPageDefinition.validate(config);
        int version = ((Number)row.get("published_version")).intValue() + 1;
        this.jdbc
            .update(
                "INSERT INTO activity_registration_page_version(activity_id,version,definition,published_by) VALUES (?,?,?::jsonb,?)",
                new Object[]{activity, version, this.json(config), this.directory.actor().employeeId()}
            );
        this.jdbc
            .update(
                "UPDATE activity_registration_page SET draft=?::jsonb,published_version=?,revision=revision+1,updated_by=?,updated_at=now() WHERE activity_id=?",
                new Object[]{this.json(config), version, this.directory.actor().employeeId(), activity}
            );
        this.audit.record(action, "project_activity", activity, project, "发布报名页面", Map.of("version", row.get("published_version")), Map.of("version", version));
    }

    private void revision(Map<String, Object> row, long expected) {
        if ((row == null ? 0L : ((Number)row.get("revision")).longValue()) != expected) {
            throw new ApiException("REVISION_CONFLICT", "报名设计已被其他人修改，请重新读取后再保存", HttpStatus.CONFLICT);
        }
    }

    private JsonNode parse(Object value) {
        try {
            return this.mapper.readTree(value.toString());
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("报名配置无法读取", e);
        }
    }

    String json(Object value) {
        try {
            return this.mapper.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("报名配置序列化失败", e);
        }
    }

    public record DraftInput(@PositiveOrZero long revision, @NotNull JsonNode definition) {
    }

    public record PageView(long revision, int publishedVersion, JsonNode draft, List<Map<String, Object>> history) {
    }

    public record PublishedPage(int version, JsonNode definition) {
    }

    public record RestoreInput(@PositiveOrZero long revision, @Min(1L) int version) {
    }

    public record RevisionInput(@PositiveOrZero long revision) {
    }

    public record TemplateInput(@NotBlank @Size(max = 100) String name, @NotNull JsonNode definition) {
    }
}
