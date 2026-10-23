package com.runshang.ops.race;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.identity.management.ProjectDirectory;
import com.runshang.ops.identity.security.UserPrincipal;
import com.runshang.ops.project.ProjectAudit;
import com.runshang.ops.project.ProjectService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 赛事计分、展示编排和逐人授权；保留版本校验、软删除和只追加审计。 */
@Service
@Transactional
@PreAuthorize("hasAuthority('race:read')")
public class RaceService {
    private final JdbcTemplate jdbc;
    private final ObjectMapper mapper;
    private final ProjectDirectory directory;
    private final ProjectService projects;
    private final ProjectAudit audit;
    private static final String VIEW = "SELECT r.id,r.name,r.department_id AS \"departmentId\",r.created_by AS \"createdBy\",r.project_id AS \"projectId\",\n    p.name AS \"projectName\",r.state::text,r.revision,r.updated_at AS \"updatedAt\"\nFROM race_session r LEFT JOIN project_record p ON p.id=r.project_id\n";
    private static final String SCOPE = "r.deleted_at IS NULL AND (? OR r.department_id=? OR r.created_by=? OR EXISTS\n  (SELECT 1 FROM race_viewer v WHERE v.race_id=r.id AND v.employee_id=?)) AND (r.project_id IS NULL OR\n  (? AND p.deleted_at IS NULL AND (? OR p.manager_id=? OR (? AND p.department_id=?) OR EXISTS\n    (SELECT 1 FROM project_membership m WHERE m.project_id=p.id AND m.employee_id=? AND m.left_at IS NULL))))\n";

    public RaceService(JdbcTemplate jdbc, ObjectMapper mapper, ProjectDirectory directory, ProjectService projects, ProjectAudit audit) {
        this.jdbc = jdbc;
        this.mapper = mapper;
        this.directory = directory;
        this.projects = projects;
        this.audit = audit;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> list(String search, int page) {
        if (search.length() <= 160 && page >= 0 && page <= 100000) {
            String pattern = "%" + search.trim().replace("!", "!!").replace("%", "!%").replace("_", "!_") + "%";
            List<Object> args = this.scope();
            args.add(pattern);
            String where = " WHERE r.deleted_at IS NULL AND (? OR r.department_id=? OR r.created_by=? OR EXISTS\n  (SELECT 1 FROM race_viewer v WHERE v.race_id=r.id AND v.employee_id=?)) AND (r.project_id IS NULL OR\n  (? AND p.deleted_at IS NULL AND (? OR p.manager_id=? OR (? AND p.department_id=?) OR EXISTS\n    (SELECT 1 FROM project_membership m WHERE m.project_id=p.id AND m.employee_id=? AND m.left_at IS NULL))))\n AND r.name ILIKE ? ESCAPE '!'";
            Long total = (Long)this.jdbc
                .queryForObject("SELECT count(*) FROM race_session r LEFT JOIN project_record p ON p.id=r.project_id" + where, Long.class, args.toArray());
            args.add(page * 25);
            List<Map<String, Object>> rows = this.jdbc
                .queryForList(
                    "SELECT r.id,r.name,r.department_id AS \"departmentId\",r.created_by AS \"createdBy\",r.project_id AS \"projectId\",\n    p.name AS \"projectName\",r.state::text,r.revision,r.updated_at AS \"updatedAt\"\nFROM race_session r LEFT JOIN project_record p ON p.id=r.project_id\n"
                        + where
                        + " ORDER BY r.updated_at DESC,r.id LIMIT 25 OFFSET ?",
                    args.toArray()
                );
            rows.forEach(this::decode);
            return Map.of("items", rows, "total", Objects.requireNonNull(total), "page", page);
        } else {
            throw new ApiException("INVALID_FILTER", "查询条件超出范围", HttpStatus.BAD_REQUEST);
        }
    }

    @Transactional(readOnly = true)
    public Map<String, Object> detail(UUID id) {
        return this.require(id);
    }

    @PreAuthorize("hasRole('SYSTEM_ADMIN') and hasAuthority('race:read') and hasAuthority('race:manage')")
    @Transactional(readOnly = true)
    public Map<String, Object> viewers(UUID id) {
        Map<String, Object> row = this.require(id);
        List<Map<String, Object>> employees = this.eligibleViewers((UUID)row.get("projectId"));
        List<Map<String, Object>> assigned = this.assignedViewers(id);
        Set<Object> available = employees.stream().map(e -> e.get("id")).collect(Collectors.toSet());
        assigned.stream().filter(e -> !available.contains(e.get("id"))).forEach(e -> {
            e.put("available", false);
            employees.add((Map<String, Object>)e);
        });
        return Map.of("revision", row.get("revision"), "employeeIds", assigned.stream().map(e -> e.get("id")).toList(), "employees", employees);
    }

    @PreAuthorize("hasRole('SYSTEM_ADMIN') and hasAuthority('race:read') and hasAuthority('race:manage')")
    public Map<String, Object> saveViewers(UUID id, RaceService.ViewersInput input) {
        Map<String, Object> row = this.lockManage(id);
        this.revision(row, input.revision());
        LinkedHashSet<UUID> ids = new LinkedHashSet<>(input.employeeIds());
        Set<Object> available = this.eligibleViewers((UUID)row.get("projectId")).stream().map(e -> e.get("id")).collect(Collectors.toSet());
        if (!available.containsAll(ids)) {
            throw new ApiException("RACE_VIEWER_UNAVAILABLE", "请选择在职且具有赛事查看权限的员工；关联场次还须具有该项目查看权限", HttpStatus.BAD_REQUEST);
        }

        List<Object> before = this.assignedViewers(id).stream().map(e -> e.get("id")).toList();
        if (new HashSet<>(before).equals(ids)) {
            return row;
        }

        this.jdbc.update("DELETE FROM race_viewer WHERE race_id=?", new Object[]{id});

        for (UUID employee : ids) {
            this.jdbc
                .update("INSERT INTO race_viewer(race_id,employee_id,granted_by) VALUES (?,?,?)", new Object[]{id, employee, this.directory.actor().employeeId()});
        }

        this.jdbc.update("UPDATE race_session SET revision=revision+1,updated_at=now() WHERE id=?", new Object[]{id});
        this.audit.record("RACE_VIEWERS", "race_session", id, (UUID)row.get("projectId"), "调整比赛查看员工", Map.of("employeeIds", before), Map.of("employeeIds", ids));
        return this.require(id);
    }

    @PreAuthorize("hasAuthority('race:read') and hasAuthority('race:manage')")
    public void delete(UUID id, RaceService.DeleteInput input) {
        Map<String, Object> row = this.lockManage(id);
        this.revision(row, input.revision());
        this.jdbc
            .update(
                "UPDATE race_session SET deleted_at=now(),deleted_by=?,revision=revision+1,updated_at=now() WHERE id=?",
                new Object[]{this.directory.actor().employeeId(), id}
            );
        this.audit.record("RACE_DELETE", "race_session", id, (UUID)row.get("projectId"), "删除比赛场次", row, Map.of("deleted", true));
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> history(UUID id) {
        this.require(id);
        return this.jdbc
            .queryForList(
                "SELECT c.action,c.phase,c.team_name AS \"teamName\",c.delta,c.reason,e.display_name AS \"actorName\",c.created_at AS \"occurredAt\" FROM race_command c JOIN iam_employee e ON e.id=c.actor_employee_id WHERE c.race_id=? ORDER BY c.revision DESC LIMIT 20",
                new Object[]{id}
            );
    }

    @PreAuthorize("hasAuthority('race:read') and hasAuthority('race:manage')")
    public UUID create(RaceService.Input input) {
        this.directory.lockForProjectWrite();
        this.project(input.projectId(), true);
        UUID id = UUID.randomUUID();
        RaceState state = RaceRules.create(input.teams());
        this.jdbc
            .update(
                "INSERT INTO race_session(id,name,department_id,created_by,project_id,state) VALUES (?,?,?,?,?,?::jsonb)",
                new Object[]{
                    id, input.name().trim(), this.directory.actor().departmentId(), this.directory.actor().employeeId(), input.projectId(), this.json(state)
                }
            );
        this.audit.record("RACE_CREATE", "race_session", id, input.projectId(), "创建比赛场次", null, this.require(id));
        return id;
    }

    @PreAuthorize("hasAuthority('race:read') and hasAuthority('race:manage')")
    public Map<String, Object> update(UUID id, RaceService.Input input) {
        Map<String, Object> row = this.lockManage(id);
        this.revision(row, input.revision());
        this.project(input.projectId(), true);
        JsonNode before = this.mapper.valueToTree(row);
        RaceState state = (RaceState)row.get("state");
        RaceRules.rename(state, input.teams());
        this.jdbc
            .update(
                "UPDATE race_session SET name=?,project_id=?,state=?::jsonb,revision=revision+1,updated_at=now() WHERE id=?",
                new Object[]{input.name().trim(), input.projectId(), this.json(state), id}
            );
        this.audit.record("RACE_SETTINGS", "race_session", id, input.projectId(), "调整比赛设置", before, this.require(id));
        return this.require(id);
    }

    @PreAuthorize("hasAuthority('race:read') and hasAuthority('race:manage')")
    public Map<String, Object> command(UUID id, RaceService.Command input) {
        Map<String, Object> row = this.lockManage(id);
        String hash = this.hash(this.json(input));
        List<Map<String, Object>> previous = this.jdbc
            .queryForList("SELECT payload_hash FROM race_command WHERE race_id=? AND command_id=?", new Object[]{id, input.commandId()});
        if (!previous.isEmpty()) {
            if (!hash.equals(previous.getFirst().get("payload_hash"))) {
                throw new ApiException("RACE_COMMAND_REUSED", "操作编号已被用于另一笔指令，请重新核对", HttpStatus.CONFLICT);
            } else {
                return row;
            }
        } else {
            this.revision(row, input.revision());
            JsonNode before = this.mapper.valueToTree(row);
            RaceState state = (RaceState)row.get("state");
            String phase = state.phase;
            RaceState.Team team = state.teams.stream().filter(t -> Objects.equals(t.no(), input.teamNo())).findFirst().orElse(null);
            RaceRules.apply(state, input.action(), input.teamNo(), input.delta(), input.confirmed(), input.reducedMotion());
            this.jdbc.update("UPDATE race_session SET state=?::jsonb,revision=revision+1,updated_at=now() WHERE id=?", new Object[]{this.json(state), id});
            Integer applied = team != null && input.action().equals("SCORE")
                ? phase.equals("ROUND2")
                    ? state.teams.get(team.no() - 1).round2Score() - team.round2Score()
                    : state.teams.get(team.no() - 1).round3Score() - team.round3Score()
                : null;
            this.jdbc
                .update(
                    "INSERT INTO race_command(race_id,command_id,payload_hash,revision,action,phase,team_name,delta,actor_employee_id,reason) VALUES (?,?,?,?,?,?,?,?,?,?)",
                    new Object[]{
                        id,
                        input.commandId(),
                        hash,
                        ((Number)row.get("revision")).longValue() + 1L,
                        input.action(),
                        phase,
                        team == null ? null : team.name(),
                        applied,
                        this.directory.actor().employeeId(),
                        Objects.toString(input.reason(), "").trim()
                    }
                );
            Map<String, Object> after = this.require(id);
            this.audit.record("RACE_" + input.action(), "race_session", id, (UUID)row.get("projectId"), input.reason(), before, after);
            return after;
        }
    }

    @PreAuthorize("hasAuthority('race:read') and hasAuthority('race:manage')")
    public Map<String, Object> lockManage(UUID id) {
        this.directory.lockForProjectWrite();
        this.jdbc.queryForList("SELECT id FROM race_session WHERE id=? FOR UPDATE", new Object[]{id});
        Map<String, Object> row = this.require(id);
        if (!Boolean.TRUE.equals(row.get("canManage"))) {
            throw new ApiException("RACE_READ_ONLY", "当前账号只有比赛查看权限", HttpStatus.FORBIDDEN);
        }

        this.project((UUID)row.get("projectId"), true);
        return row;
    }

    @PreAuthorize("hasAuthority('race:read') and hasAuthority('race:manage')")
    public Map<String, Object> background(UUID id, String screen, UUID file, long revision) {
        Map<String, Object> row = this.lockManage(id);
        this.revision(row, revision);
        JsonNode before = this.mapper.valueToTree(row);
        RaceState state = (RaceState)row.get("state");
        if (file != null
            && (Long)Objects.requireNonNull(
                    (Long)this.jdbc
                        .queryForObject("SELECT count(*) FROM race_background WHERE id=? AND race_id=? AND screen=?", Long.class, new Object[]{file, id, screen})
                )
                != 1L) {
            throw new ApiException("RACE_BACKGROUND_NOT_FOUND", "背景文件不存在", HttpStatus.NOT_FOUND);
        }

        if (screen.equals("left")) {
            state.leftBackground = file;
        } else {
            if (!screen.equals("right")) {
                throw new ApiException("RACE_SCREEN", "请选择 1 或 3 号屏", HttpStatus.BAD_REQUEST);
            }

            state.rightBackground = file;
        }

        this.jdbc.update("UPDATE race_session SET state=?::jsonb,revision=revision+1,updated_at=now() WHERE id=?", new Object[]{this.json(state), id});
        Map<String, Object> after = this.require(id);
        this.audit
            .record("RACE_BACKGROUND", "race_session", id, (UUID)row.get("projectId"), "调整 " + (screen.equals("left") ? "1" : "3") + " 号屏背景", before, after);
        return after;
    }

    @PreAuthorize("hasAuthority('race:read') and hasAuthority('race:manage')")
    public Map<String, Object> layouts(UUID id, RaceService.LayoutInput input) {
        Map<String, Object> row = this.lockManage(id);
        this.revision(row, input.revision());
        JsonNode before = this.mapper.valueToTree(row);
        RaceState state = (RaceState)row.get("state");
        state.leftLayout = input.left();
        state.rightLayout = input.right();
        this.jdbc.update("UPDATE race_session SET state=?::jsonb,revision=revision+1,updated_at=now() WHERE id=?", new Object[]{this.json(state), id});
        Map<String, Object> after = this.require(id);
        this.audit.record("RACE_LAYOUT", "race_session", id, (UUID)row.get("projectId"), "调整独立屏幕布局", before, after);
        return after;
    }

    private List<Object> scope() {
        UserPrincipal user = this.directory.actor();
        boolean projectRead = user.getAuthorities().stream().anyMatch(a -> a.getAuthority().equals("project:read"));
        return new ArrayList<>(
            List.of(
                this.directory.admin(),
                user.departmentId(),
                user.employeeId(),
                user.employeeId(),
                projectRead,
                this.directory.admin(),
                user.employeeId(),
                user.roles().contains("DEPARTMENT_MANAGER"),
                user.departmentId(),
                user.employeeId()
            )
        );
    }

    private Map<String, Object> require(UUID id) {
        List<Object> args = this.scope();
        args.add(id);
        List<Map<String, Object>> rows = this.jdbc
            .queryForList(
                "SELECT r.id,r.name,r.department_id AS \"departmentId\",r.created_by AS \"createdBy\",r.project_id AS \"projectId\",\n    p.name AS \"projectName\",r.state::text,r.revision,r.updated_at AS \"updatedAt\"\nFROM race_session r LEFT JOIN project_record p ON p.id=r.project_id\n WHERE r.deleted_at IS NULL AND (? OR r.department_id=? OR r.created_by=? OR EXISTS\n  (SELECT 1 FROM race_viewer v WHERE v.race_id=r.id AND v.employee_id=?)) AND (r.project_id IS NULL OR\n  (? AND p.deleted_at IS NULL AND (? OR p.manager_id=? OR (? AND p.department_id=?) OR EXISTS\n    (SELECT 1 FROM project_membership m WHERE m.project_id=p.id AND m.employee_id=? AND m.left_at IS NULL))))\n AND r.id=?",
                args.toArray()
            );
        if (rows.isEmpty()) {
            throw new ApiException("RACE_NOT_FOUND", "比赛不存在、已删除或无权访问，请联系管理员核对场次及查看权限", HttpStatus.NOT_FOUND);
        }

        Map<String, Object> row = rows.getFirst();
        this.decode(row);
        return row;
    }

    private void decode(Map<String, Object> row) {
        try {
            row.put("state", this.mapper.readValue((String)row.get("state"), RaceState.class));
        } catch (IOException e) {
            throw new IllegalStateException("比赛快照格式异常", e);
        }

        boolean write = this.directory.actor().getAuthorities().stream().anyMatch(a -> a.getAuthority().equals("race:manage"));
        row.put(
            "canManage",
            write
                && (
                    this.directory.admin()
                        || row.get("createdBy").equals(this.directory.actor().employeeId())
                        || this.directory.canManage() && row.get("departmentId").equals(this.directory.actor().departmentId())
                )
        );
        if (row.get("projectId") != null && Boolean.TRUE.equals(row.get("canManage"))) {
            row.put("canManage", Boolean.TRUE.equals(this.projects.detail((UUID)row.get("projectId")).get("canManage")));
        }

        row.put("canManageViewers", this.directory.admin() && Boolean.TRUE.equals(row.get("canManage")));
    }

    private List<Map<String, Object>> assignedViewers(UUID id) {
        return this.jdbc
            .queryForList(
                "SELECT e.id,e.display_name AS \"displayName\",d.name AS \"departmentName\" FROM race_viewer v JOIN iam_employee e ON e.id=v.employee_id JOIN iam_department d ON d.id=e.department_id WHERE v.race_id=? ORDER BY e.display_name,e.id",
                new Object[]{id}
            );
    }

    private List<Map<String, Object>> eligibleViewers(UUID project) {
        return this.jdbc
            .queryForList(
                "SELECT e.id,e.display_name AS \"displayName\",d.name AS \"departmentName\",true AS available\nFROM iam_employee e JOIN iam_department d ON d.id=e.department_id\nWHERE e.status='ACTIVE' AND d.status='ACTIVE' AND EXISTS\n  (SELECT 1 FROM iam_employee_role er JOIN iam_role r ON r.id=er.role_id AND r.status='ACTIVE'\n    JOIN iam_role_permission rp ON rp.role_id=r.id JOIN iam_permission p ON p.id=rp.permission_id\n    WHERE er.employee_id=e.id AND p.code='race:read')\nAND (?::uuid IS NULL OR (EXISTS\n  (SELECT 1 FROM iam_employee_role er JOIN iam_role r ON r.id=er.role_id AND r.status='ACTIVE'\n    JOIN iam_role_permission rp ON rp.role_id=r.id JOIN iam_permission p ON p.id=rp.permission_id\n    WHERE er.employee_id=e.id AND p.code='project:read') AND EXISTS\n  (SELECT 1 FROM project_record p WHERE p.id=? AND p.deleted_at IS NULL AND\n    (p.manager_id=e.id OR EXISTS (SELECT 1 FROM project_membership m WHERE m.project_id=p.id AND m.employee_id=e.id AND m.left_at IS NULL)\n     OR EXISTS (SELECT 1 FROM iam_employee_role er JOIN iam_role r ON r.id=er.role_id AND r.status='ACTIVE'\n       WHERE er.employee_id=e.id AND (r.code='SYSTEM_ADMIN' OR (r.code='DEPARTMENT_MANAGER' AND p.department_id=e.department_id)))))))\nORDER BY e.display_name,e.id\n",
                new Object[]{project, project}
            );
    }

    private void project(UUID id, boolean write) {
        if (id != null) {
            Map<String, Object> p = this.projects.detail(id);
            if (write && !Boolean.TRUE.equals(p.get("canManage"))) {
                throw new ApiException("PROJECT_READ_ONLY", "只能关联或操作本人有管理权限的项目", HttpStatus.FORBIDDEN);
            }
        }
    }

    private void revision(Map<String, Object> row, long revision) {
        if (((Number)row.get("revision")).longValue() != revision) {
            throw new ApiException("REVISION_CONFLICT", "比赛已被其他操作更新，请核对最新成绩后再操作", HttpStatus.CONFLICT);
        }
    }

    private String json(Object value) {
        try {
            return this.mapper.writeValueAsString(value);
        } catch (IOException e) {
            throw new IllegalStateException("比赛序列化失败", e);
        }
    }

    private String hash(String value) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    public record Command(
        @NotNull UUID commandId,
        @NotNull @PositiveOrZero Long revision,
        @NotBlank @Pattern(regexp = "SCORE|QUALIFY|START_FINAL|RESET_FINAL|RESET|MOTION") String action,
        Integer teamNo,
        Integer delta,
        boolean confirmed,
        boolean reducedMotion,
        @Size(max = 1000) String reason
    ) {
    }

    public record DeleteInput(@NotNull @PositiveOrZero Long revision) {
    }

    public record Input(
        @NotBlank @Size(max = 160) String name,
        UUID projectId,
        @NotNull @Size(max = 20) List<@NotBlank @Size(max = 32) String> teams,
        @NotNull @PositiveOrZero Long revision
    ) {
    }

    public record LayoutInput(@NotNull @PositiveOrZero Long revision, @NotNull @Valid RaceState.ScreenLayout left, @NotNull @Valid RaceState.ScreenLayout right) {
    }

    public record ViewersInput(@NotNull @Size(max = 200) List<UUID> employeeIds, @NotNull @PositiveOrZero Long revision) {
    }
}
