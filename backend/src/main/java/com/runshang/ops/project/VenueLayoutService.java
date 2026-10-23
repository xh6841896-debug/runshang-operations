package com.runshang.ops.project;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.identity.management.ProjectDirectory;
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

/** 场地底图、模板和活动独立副本；活动编辑不反写资源，写入带修订号与审计。 */
@Service
@Transactional
public class VenueLayoutService {
    private final JdbcTemplate jdbc;
    private final ObjectMapper mapper;
    private final ResourceService resources;
    private final ModuleAccess access;
    private final ProjectDirectory directory;
    private final ProjectAudit audit;

    public VenueLayoutService(
        JdbcTemplate jdbc, ObjectMapper mapper, ResourceService resources, ModuleAccess access, ProjectDirectory directory, ProjectAudit audit
    ) {
        this.jdbc = jdbc;
        this.mapper = mapper;
        this.resources = resources;
        this.access = access;
        this.directory = directory;
        this.audit = audit;
    }

    @PreAuthorize("hasAuthority('resource:read')")
    @Transactional(readOnly = true)
    public VenueLayoutService.View get(UUID venue) {
        Map<String, Object> resource = this.resources.require(venue);
        venue(resource, false);
        return this.base(venue, (String)resource.get("name"));
    }

    @PreAuthorize("hasAuthority('resource:read') and hasAuthority('resource:manage')")
    public VenueLayoutService.View save(UUID venue, VenueLayoutService.SaveInput input) {
        this.directory.lockForWrite();
        Map<String, Object> resource = this.resources.require(venue);
        venue(resource, true);
        Map<String, Object> old = this.row("venue_layout", "venue_id", venue);
        revision(old, input.revision());
        JsonNode doc = VenueLayoutDocument.validate(input.document());
        this.jdbc
            .update(
                "INSERT INTO venue_layout(venue_id,document,updated_by) VALUES (?,?::jsonb,?)\nON CONFLICT(venue_id) DO UPDATE SET document=excluded.document,revision=venue_layout.revision+1,updated_by=excluded.updated_by,updated_at=now()\n",
                new Object[]{venue, this.json(doc), this.directory.actor().employeeId()}
            );
        this.audit
            .record(
                "VENUE_LAYOUT_SAVE",
                "business_resource",
                venue,
                null,
                "保存场地底图与布置",
                null,
                Map.of("objects", doc.path("objects").size(), "revision", input.revision() + 1L)
            );
        return this.get(venue);
    }

    @PreAuthorize("hasAuthority('resource:read') and hasAuthority('resource:manage')")
    public UUID template(UUID venue, VenueLayoutService.TemplateInput input) {
        this.directory.lockForWrite();
        venue(this.resources.require(venue), true);
        JsonNode doc = VenueLayoutDocument.validate(input.document());
        UUID id = UUID.randomUUID();
        int index = 1;

        for (JsonNode object : doc.path("objects")) {
            if ("NAMEPLATE".equals(object.path("type").asText())) {
                ((ObjectNode)object).put("label", "桌签" + index++);
            }
        }

        this.jdbc
            .update(
                "INSERT INTO venue_layout_template(id,venue_id,name,document,created_by) VALUES (?,?,?,?::jsonb,?)",
                new Object[]{id, venue, input.name().trim(), this.json(doc), this.directory.actor().employeeId()}
            );
        this.audit.record("VENUE_LAYOUT_TEMPLATE", "business_resource", venue, null, "保存场地布局模板", null, Map.of("templateId", id, "name", input.name().trim()));
        return id;
    }

    @PreAuthorize("hasAuthority('project:read')")
    @Transactional(readOnly = true)
    public VenueLayoutService.View activity(UUID project, UUID activity, UUID selectedVenue) {
        this.access.read(project, "activities");
        Map<String, Object> a = this.access.activity(project, activity);
        Map<String, Object> old = this.row("activity_venue_layout", "activity_id", activity);
        UUID venue = selectedVenue != null ? selectedVenue : (UUID)a.get("venue_id");
        if (venue == null) {
            return new VenueLayoutService.View(null, "", number(old), VenueLayoutDocument.defaults(this.mapper, "活动布置方案"), false, List.of());
        }

        if (selectedVenue != null) {
            venue(this.resources.requireForProject(project, venue), true);
        }

        List<Map<String, Object>> resource = this.jdbc.queryForList("SELECT id,kind,name,status FROM business_resource WHERE id=?", new Object[]{venue});
        if (resource.isEmpty()) {
            throw missing();
        }

        venue(resource.getFirst(), false);
        if (selectedVenue == null && old != null && venue.equals(old.get("venue_id"))) {
            return new VenueLayoutService.View(
                venue, (String)resource.getFirst().get("name"), number(old), this.parse(old.get("document")), true, this.templates(venue)
            );
        }

        VenueLayoutService.View base = this.base(venue, (String)resource.getFirst().get("name"));
        return new VenueLayoutService.View(venue, base.venueName(), number(old), base.document(), false, base.templates());
    }

    @PreAuthorize("hasAuthority('project:read')")
    public VenueLayoutService.View saveActivity(UUID project, UUID activity, VenueLayoutService.ActivityInput input) {
        this.access.write(project, "activities");
        this.access.activeActivity(project, activity);
        Map<String, Object> old = this.row("activity_venue_layout", "activity_id", activity);
        revision(old, input.revision());
        venue(this.resources.requireForProject(project, input.venueId()), true);
        JsonNode doc = VenueLayoutDocument.validate(input.document());
        this.jdbc
            .update(
                "INSERT INTO activity_venue_layout(activity_id,project_id,venue_id,document,updated_by) VALUES (?,?,?,?::jsonb,?)\nON CONFLICT(activity_id) DO UPDATE SET venue_id=excluded.venue_id,document=excluded.document,revision=activity_venue_layout.revision+1,updated_by=excluded.updated_by,updated_at=now()\n",
                new Object[]{activity, project, input.venueId(), this.json(doc), this.directory.actor().employeeId()}
            );
        this.jdbc
            .update("UPDATE project_activity SET venue_id=?,revision=revision+1 WHERE id=? AND project_id=?", new Object[]{input.venueId(), activity, project});
        this.resources.use(project, input.venueId(), ResourceService.Kind.VENUE, "ACTIVITY_VENUE", activity);
        this.audit
            .record(
                "ACTIVITY_VENUE_LAYOUT_SAVE",
                "project_activity",
                activity,
                project,
                "保存活动场地布置快照",
                null,
                Map.of("venueId", input.venueId(), "objects", doc.path("objects").size(), "revision", input.revision() + 1L)
            );
        return this.activity(project, activity, null);
    }

    private VenueLayoutService.View base(UUID venue, String name) {
        Map<String, Object> base = this.row("venue_layout", "venue_id", venue);
        return new VenueLayoutService.View(
            venue,
            name,
            number(base),
            base == null ? VenueLayoutDocument.defaults(this.mapper, name) : this.parse(base.get("document")),
            false,
            this.templates(venue)
        );
    }

    private List<Map<String, Object>> templates(UUID venue) {
        List<Map<String, Object>> rows = this.jdbc
            .queryForList(
                "SELECT id,name,document::text,created_at AS \"createdAt\" FROM venue_layout_template WHERE venue_id=? ORDER BY created_at DESC,id LIMIT 100",
                new Object[]{venue}
            );
        rows.forEach(row -> row.put("document", this.parse(row.get("document"))));
        return rows;
    }

    private Map<String, Object> row(String table, String key, UUID id) {
        List<Map<String, Object>> rows = this.jdbc.queryForList("SELECT * FROM " + table + " WHERE " + key + "=?", new Object[]{id});
        return rows.isEmpty() ? null : rows.getFirst();
    }

    private static long number(Map<String, Object> row) {
        return row == null ? 0L : ((Number)row.get("revision")).longValue();
    }

    private static void revision(Map<String, Object> row, long revision) {
        if (number(row) != revision) {
            throw new ApiException("REVISION_CONFLICT", "布置方案已被其他人修改，请重新读取后保存", HttpStatus.CONFLICT);
        }
    }

    private static void venue(Map<String, Object> resource, boolean active) {
        if (!"VENUE".equals(resource.get("kind")) || active && !"ACTIVE".equals(resource.get("status"))) {
            throw missing();
        }
    }

    private static ApiException missing() {
        return new ApiException("VENUE_NOT_FOUND", "场地不存在、已停用或无权使用", HttpStatus.NOT_FOUND);
    }

    private JsonNode parse(Object value) {
        try {
            return this.mapper.readTree(value.toString());
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("场地文档解析失败", exception);
        }
    }

    private String json(JsonNode doc) {
        return doc.toString();
    }

    public record ActivityInput(@PositiveOrZero long revision, @NotNull UUID venueId, @NotNull JsonNode document) {
    }

    public record SaveInput(@PositiveOrZero long revision, @NotNull JsonNode document) {
    }

    public record TemplateInput(@NotBlank @Size(max = 100) String name, @NotNull JsonNode document) {
    }

    public record View(UUID venueId, String venueName, long revision, JsonNode document, boolean activitySnapshot, List<Map<String, Object>> templates) {
    }
}
