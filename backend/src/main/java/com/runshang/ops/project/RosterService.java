package com.runshang.ops.project;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.identity.management.ProjectDirectory;
import java.io.IOException;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 名单与报名自定义数据协同，保留报名页面快照及名单写入授权。 */
@Service
@Transactional
@PreAuthorize("hasAuthority('project:read')")
public class RosterService {
    private final JdbcTemplate jdbc;
    private final ModuleAccess access;
    private final ResourceService resources;
    private final ProjectAudit audit;
    private final ProjectDirectory directory;
    private final ObjectMapper mapper;

    public RosterService(JdbcTemplate jdbc, ModuleAccess access, ResourceService resources, ProjectAudit audit, ProjectDirectory directory, ObjectMapper mapper) {
        this.jdbc = jdbc;
        this.access = access;
        this.resources = resources;
        this.audit = audit;
        this.directory = directory;
        this.mapper = mapper;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> list(UUID project, UUID activity, String search, String status, int page) {
        this.access.read(project, "roster");
        this.access.activity(project, activity);
        if (search.length() > 100 || page < 0 || page > 100000 || !Set.of("", "PENDING", "FORMAL", "WAITLIST", "REJECTED", "CANCELLED").contains(status)) {
            TemplateCatalogService.fail("INVALID_FILTER", "名单筛选无效");
        }

        String pattern = "%" + search.trim().replace("!", "!!").replace("%", "!%").replace("_", "!_") + "%";
        String where = " WHERE project_id=? AND activity_id=? AND (?='' OR status=?) AND (name ILIKE ? ESCAPE '!' OR phone ILIKE ? ESCAPE '!')";
        List<Map<String, Object>> items = this.jdbc
            .queryForList(
                "SELECT * FROM activity_roster" + where + " ORDER BY created_at,id LIMIT 25 OFFSET ?",
                new Object[]{project, activity, status, status, pattern, pattern, page * 25}
            );
        items.forEach(person -> {
            Object data = person.remove("registration_data");

            try {
                person.put("registrationData", this.mapper.readTree(data == null ? "{}" : data.toString()));
            } catch (IOException exception) {
                throw new IllegalStateException("报名资料解析失败", exception);
            }
        });
        return Map.of(
            "items",
            items,
            "total",
            this.count("SELECT count(*) FROM activity_roster" + where, project, activity, status, status, pattern, pattern),
            "page",
            page,
            "counts",
            this.jdbc
                .queryForList(
                    "SELECT status,count(*) AS total FROM activity_roster WHERE project_id=? AND activity_id=? GROUP BY status", new Object[]{project, activity}
                )
        );
    }

    public UUID save(UUID project, UUID activity, UUID id, ActivityRequests.Roster input) {
        this.access.write(project, "roster");
        this.access.activeActivity(project, activity);
        Map<String, Object> before = id == null ? null : this.row(project, activity, id);
        if (before != null) {
            TemplateCatalogService.revision(before, input.revision());
            if (!"PENDING".equals(before.get("status"))) {
                TemplateCatalogService.fail("ROSTER_REVIEW_REQUIRED", "请先将名单退回待核验再修改资料");
            }
        }

        String phone = input.phone().replace(" ", "").replace("-", "");
        if (!phone.isBlank()
            && !input.duplicateAcknowledged()
            && this.count(
                    "SELECT count(*) FROM activity_roster WHERE project_id=? AND activity_id=? AND phone=? AND (?::uuid IS NULL OR id<>?)",
                    project,
                    activity,
                    phone,
                    id,
                    id
                )
                > 0L) {
            TemplateCatalogService.fail("ROSTER_DUPLICATE", "本活动已有相同手机号，请核对后选择修改、取消或明确保留重复记录");
        }

        String enterprise = input.enterpriseName().trim();
        if (input.enterpriseId() != null) {
            enterprise = (String)this.resources.requireForProject(project, input.enterpriseId()).get("name");
        }

        if (id == null) {
            if (this.count("SELECT count(*) FROM activity_roster WHERE project_id=? AND activity_id=?", project, activity) >= 100000L) {
                TemplateCatalogService.fail("ROSTER_LIMIT", "单活动名单达到上限");
            }

            id = UUID.randomUUID();
            this.jdbc
                .update(
                    "INSERT INTO activity_roster(id,project_id,activity_id,name,phone,enterprise_id,enterprise_name,position,source) VALUES (?,?,?,?,?,?,?,?,?)",
                    new Object[]{
                        id, project, activity, input.name().trim(), phone, input.enterpriseId(), enterprise, input.position().trim(), input.source().trim()
                    }
                );
        } else {
            this.jdbc
                .update(
                    "UPDATE activity_roster SET name=?,phone=?,enterprise_id=?,enterprise_name=?,position=?,source=?,revision=revision+1 WHERE id=?",
                    new Object[]{input.name().trim(), phone, input.enterpriseId(), enterprise, input.position().trim(), input.source().trim(), id}
                );
        }

        this.resources.use(project, input.enterpriseId(), ResourceService.Kind.ENTERPRISE, "ROSTER_ENTERPRISE", id);
        this.audit.record("ROSTER_SAVE", "activity_roster", id, project, input.reason(), before, this.row(project, activity, id));
        return id;
    }

    public void state(UUID project, UUID activity, UUID id, ActivityRequests.State input) {
        this.access.write(project, "roster");
        this.access.activeActivity(project, activity);
        Map<String, Object> before = this.row(project, activity, id);
        TemplateCatalogService.revision(before, input.revision());
        if (!Set.of("PENDING", "FORMAL", "WAITLIST", "REJECTED", "CANCELLED").contains(input.status()) || input.status().equals(before.get("status"))) {
            TemplateCatalogService.fail("ROSTER_STATE", "名单状态无效或未变化");
        }

        if ("FORMAL".equals(input.status())) {
            if (!Set.of("PENDING", "WAITLIST").contains(before.get("status"))) {
                TemplateCatalogService.fail("ROSTER_STATE", "拒绝或取消人员须重新核验后进入正式名单");
            }

            Number capacity = (Number)this.access.activity(project, activity).get("capacity");
            if (capacity != null
                && this.count("SELECT count(*) FROM activity_roster WHERE project_id=? AND activity_id=? AND status='FORMAL'", project, activity)
                    >= capacity.longValue()) {
                TemplateCatalogService.fail("ROSTER_FULL", "正式名单已满，请转候补或调整活动容量");
            }
        }

        this.jdbc.update("UPDATE activity_roster SET status=?,revision=revision+1 WHERE id=?", new Object[]{input.status(), id});
        this.audit.record("ROSTER_STATE", "activity_roster", id, project, input.reason(), before, this.row(project, activity, id));
    }

    @Transactional(readOnly = true)
    public Map<String, Object> attendance(UUID project, UUID activity) {
        this.access.read(project, "attendance");
        this.access.activity(project, activity);
        return Map.of(
            "nodes",
            this.jdbc.queryForList("SELECT * FROM attendance_node WHERE project_id=? AND activity_id=? ORDER BY occurs_at,id", new Object[]{project, activity}),
            "counts",
            this.jdbc
                .queryForList(
                    "SELECT a.node_id,a.status,count(*) AS total FROM attendance_record a JOIN activity_roster r ON r.id=a.roster_id\nWHERE a.project_id=? AND a.activity_id=? AND r.status='FORMAL' GROUP BY a.node_id,a.status\n",
                    new Object[]{project, activity}
                )
        );
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> attendanceRecords(UUID project, UUID activity, UUID node, String search, String status, int page) {
        this.access.read(project, "attendance");
        this.access.activity(project, activity);
        if (this.count("SELECT count(*) FROM attendance_node WHERE project_id=? AND activity_id=? AND id=?", project, activity, node) != 1L) {
            TemplateCatalogService.fail("ATTENDANCE_SCOPE", "签到节点不存在或不属于当前活动");
        }

        Map<String, Object> persons = this.list(project, activity, search, status, page);
        List<Map<String, Object>> items = (List<Map<String, Object>>)persons.get("items");
        if (items.isEmpty()) {
            return List.of();
        }

        ArrayList<Object> args = new ArrayList<>(List.of(project, activity, node));
        items.forEach(person -> args.add(person.get("id")));
        return this.jdbc
            .queryForList(
                "SELECT roster_id,status,reason,updated_at FROM attendance_record WHERE project_id=? AND activity_id=? AND node_id=? AND roster_id IN ("
                    + String.join(",", Collections.nCopies(items.size(), "?"))
                    + ")",
                args.toArray()
            );
    }

    public UUID node(UUID project, UUID activity, ActivityRequests.Node input) {
        this.access.write(project, "attendance");
        this.access.activeActivity(project, activity);
        if (this.count("SELECT count(*) FROM attendance_node WHERE project_id=? AND activity_id=?", project, activity) >= 100L) {
            TemplateCatalogService.fail("ATTENDANCE_NODE_LIMIT", "单活动最多 100 个签到节点");
        }

        UUID id = UUID.randomUUID();
        this.jdbc
            .update(
                "INSERT INTO attendance_node(id,project_id,activity_id,name,occurs_at) VALUES (?,?,?,?,?)",
                new Object[]{id, project, activity, input.name().trim(), input.occursAt()}
            );
        this.audit.record("ATTENDANCE_NODE_CREATE", "attendance_node", id, project, input.reason(), null, input);
        return id;
    }

    public void mark(UUID project, UUID activity, UUID node, ActivityRequests.Attendance input) {
        this.access.write(project, "attendance");
        this.access.activeActivity(project, activity);
        if (!input.confirmed() || this.count("SELECT count(*) FROM attendance_node WHERE project_id=? AND activity_id=? AND id=?", project, activity, node) != 1L
            )
         {
            TemplateCatalogService.fail("ATTENDANCE_SCOPE", "请确认批量范围并选择当前活动的签到节点");
        }

        for (UUID id : input.rosterIds()) {
            Map<String, Object> person = this.row(project, activity, id);
            if (!"FORMAL".equals(person.get("status"))) {
                TemplateCatalogService.fail("ATTENDANCE_FORMAL_REQUIRED", "仅正式名单可登记出勤，候补、取消或拒绝人员不能计入");
            }

            List<Map<String, Object>> before = this.jdbc.queryForList("SELECT * FROM attendance_record WHERE node_id=? AND roster_id=?", new Object[]{node, id});
            this.jdbc
                .update(
                    "INSERT INTO attendance_record(project_id,activity_id,node_id,roster_id,status,reason,actor_id) VALUES (?,?,?,?,?,?,?)\nON CONFLICT(node_id,roster_id) DO UPDATE SET status=excluded.status,reason=excluded.reason,actor_id=excluded.actor_id,source='STAFF',updated_at=now()\n",
                    new Object[]{project, activity, node, id, input.status(), ProjectAudit.optionalReason(input.reason()), this.directory.actor().employeeId()}
                );
            this.audit
                .record("ATTENDANCE_MARK", "activity_roster", id, project, input.reason(), before, Map.of("nodeId", node, "status", input.status(), "manual", true));
        }
    }

    private Map<String, Object> row(UUID project, UUID activity, UUID id) {
        List<Map<String, Object>> rows = this.jdbc
            .queryForList("SELECT * FROM activity_roster WHERE project_id=? AND activity_id=? AND id=?", new Object[]{project, activity, id});
        if (rows.isEmpty()) {
            throw new ApiException("ROSTER_NOT_FOUND", "名单人员不存在或无权访问", HttpStatus.NOT_FOUND);
        } else {
            return rows.getFirst();
        }
    }

    private long count(String sql, Object... args) {
        return (Long)Objects.requireNonNull((Long)this.jdbc.queryForObject(sql, Long.class, args));
    }
}
