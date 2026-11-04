package com.runshang.ops.identity.management;

import static com.runshang.ops.identity.management.IdentityRequests.*;

import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.identity.security.UserPrincipal;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 内部组织管理应用服务：仅系统管理员操作，SQL 参数化，所有返回值显式排除认证秘密。 */
@Service
@Transactional
@PreAuthorize("hasRole('SYSTEM_ADMIN') and hasAuthority('identity:manage')")
public class IdentityManagementService {
    private final JdbcTemplate jdbc;
    private final PasswordEncoder passwords;
    private final IdentityAudit audit;
    private final SessionRevocation sessions;
    private final com.runshang.ops.project.ProjectReferences projects;
    private static final String EMPLOYEE_VIEW = """
            SELECT e.id, e.username, e.display_name AS "displayName", e.department_id AS "departmentId",
                e.status, e.revision, e.password_change_required AS "passwordChangeRequired",
                EXISTS (SELECT 1 FROM iam_mfa m WHERE m.employee_id=e.id) AS "mfaEnrolled"
            FROM iam_employee e
            """;

    public IdentityManagementService(JdbcTemplate jdbc, PasswordEncoder passwords, IdentityAudit audit, SessionRevocation sessions, com.runshang.ops.project.ProjectReferences projects) {
        this.jdbc = jdbc; this.passwords = passwords; this.audit = audit; this.sessions = sessions; this.projects = projects;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> overview() {
        return Map.of("departments", departments(), "employees", employees(), "roles", roles(), "positions", positions(),
                "permissions", jdbc.queryForList("SELECT id, code, description FROM iam_permission ORDER BY code"));
    }

    private List<Map<String, Object>> departments() {
        return jdbc.queryForList("""
                SELECT id, code, name, parent_id AS "parentId", manager_employee_id AS "managerEmployeeId",
                    status, sort_order AS "sortOrder", revision FROM iam_department ORDER BY sort_order, code
                """);
    }

    private List<Map<String, Object>> employees() {
        var rows = jdbc.queryForList(EMPLOYEE_VIEW + " ORDER BY e.username");
        rows.forEach(row -> {
            row.put("roleIds", ids("SELECT role_id FROM iam_employee_role WHERE employee_id=?", row.get("id")));
            row.put("positionIds", ids("SELECT position_id FROM iam_employee_position WHERE employee_id=?", row.get("id")));
        });
        return rows;
    }

    private List<Map<String, Object>> roles() {
        var rows = jdbc.queryForList("""
                SELECT id, code, name, description, system_role AS "systemRole", important_role AS "importantRole",
                    status, revision,read_scope AS "readScope",write_scope AS "writeScope" FROM iam_role ORDER BY system_role DESC, code
                """);
        rows.forEach(row -> {row.put("permissionIds", ids("SELECT permission_id FROM iam_role_permission WHERE role_id=?", row.get("id")));
            row.put("readProjectIds",ids("SELECT unnest(read_projects) FROM iam_role WHERE id=?",row.get("id")));
            row.put("writeProjectIds",ids("SELECT unnest(write_projects) FROM iam_role WHERE id=?",row.get("id")));});
        return rows;
    }

    private List<Map<String, Object>> positions() {
        return jdbc.queryForList("""
                SELECT p.id,p.code,p.name,p.description,p.status,p.sort_order AS "sortOrder",p.revision,
                    (SELECT count(*) FROM iam_employee_position ep WHERE ep.position_id=p.id) AS "employeeCount"
                FROM iam_position p ORDER BY p.sort_order,p.code
                """);
    }

    /** 岗位在身份写锁内维护，修订号冲突不覆盖其他管理员的修改，分配关系不授予权限。 */
    public UUID savePosition(UUID id, PositionInput input) {
        lock();
        var before = id == null ? null : position(id);
        if (before != null) checkRevision(before, input.revision());
        UUID target = id == null ? UUID.randomUUID() : id;
        if (id == null) jdbc.update("INSERT INTO iam_position(id,code,name,description,status,sort_order) VALUES (?,?,?,?,?,?)",
                target,input.code(),input.name().trim(),Objects.toString(input.description(),""),input.status(),input.sortOrder());
        else jdbc.update("UPDATE iam_position SET code=?,name=?,description=?,status=?,sort_order=?,revision=revision+1 WHERE id=?",
                input.code(),input.name().trim(),Objects.toString(input.description(),""),input.status(),input.sortOrder(),target);
        audit.record(id == null ? "POSITION_CREATE" : "POSITION_UPDATE", "position",target,input.reason(),before,position(target));
        return target;
    }

    private Map<String,Object> position(UUID id) {
        return positions().stream().filter(row -> id.equals(row.get("id"))).findFirst().orElseThrow(() -> missing("岗位"));
    }

    /** 串行化身份写事务，防止并发移除最后一位管理员或同时创建部门环。 */
    private void lock() {
        jdbc.execute("SELECT pg_advisory_xact_lock(712091008)");
        // 等待写锁期间管理员可能已被撤权，不能继续使用进入请求时的旧权限快照。
        var principal = (UserPrincipal) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
        if (count("SELECT count(*) FROM iam_employee WHERE id=? AND status='ACTIVE' AND security_version=?",
                principal.employeeId(), principal.securityVersion()) != 1)
            throw new ApiException("SESSION_REVOKED", "账号安全状态已变化，请重新登录", HttpStatus.UNAUTHORIZED);
    }

    public UUID saveDepartment(UUID id, DepartmentInput input) {
        lock();
        var before = id == null ? null : department(id);
        if (id != null) checkRevision(before, input.revision());
        UUID target = id == null ? UUID.randomUUID() : id;
        if (input.parentId() != null) {
            activeDepartment(input.parentId());
            UUID ancestor = input.parentId();
            Set<UUID> visited = new HashSet<>();
            while (ancestor != null) {
                if (ancestor.equals(target) || !visited.add(ancestor)) fail("DEPARTMENT_CYCLE", "上级部门不能是自身或下级部门");
                ancestor = (UUID) department(ancestor).get("parentId");
            }
        }
        if (input.managerEmployeeId() != null) {
            var manager = employee(input.managerEmployeeId());
            if (!target.equals(manager.get("departmentId")) || !"ACTIVE".equals(manager.get("status")))
                fail("INVALID_MANAGER", "负责人必须是本部门的在职员工；请先建立部门和员工");
        }
        if ("DISABLED".equals(input.status()) && id != null) {
            long employees = count("SELECT count(*) FROM iam_employee WHERE department_id=? AND status='ACTIVE'", id);
            long children = count("SELECT count(*) FROM iam_department WHERE parent_id=? AND status='ACTIVE'", id);
            // 项目写入共用组织事务锁，检查与停用之间不会并发加入新项目。
            long activeProjects = projects.activeInDepartment(id);
            if (employees + children + activeProjects > 0) fail("DEPARTMENT_IN_USE", "部门仍关联 " + employees + " 名启用员工、" + children + " 个启用子部门和 " + activeProjects + " 个未结束项目，请先完成转移或停用");
        }
        if (id == null) jdbc.update("""
                INSERT INTO iam_department(id, code, name, parent_id, manager_employee_id, status, sort_order)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """, target, input.code(), input.name().trim(), input.parentId(), input.managerEmployeeId(), input.status(), input.sortOrder());
        else jdbc.update("""
                UPDATE iam_department SET code=?, name=?, parent_id=?, manager_employee_id=?, status=?, sort_order=? WHERE id=?
                """, input.code(), input.name().trim(), input.parentId(), input.managerEmployeeId(), input.status(), input.sortOrder(), id);
        audit.record(id == null ? "DEPARTMENT_CREATE" : "DEPARTMENT_UPDATE", "department", target, input.reason(), before, department(target));
        return target;
    }

    public UUID saveEmployee(UUID id, EmployeeInput input) {
        lock();
        var before = id == null ? null : employee(id);
        if (before != null) checkRevision(before, input.revision());
        activeDepartment(input.departmentId());
        for (UUID roleId : input.roleIds()) if (!"ACTIVE".equals(role(roleId).get("status"))) fail("ROLE_DISABLED", "不能分配已停用角色");
        UUID target = id == null ? UUID.randomUUID() : id;
        if (id != null && (!"ACTIVE".equals(input.status()) || !input.departmentId().equals(before.get("departmentId")))) {
            if (count("SELECT count(*) FROM iam_department WHERE manager_employee_id=?", id) > 0)
                fail("EMPLOYEE_IS_MANAGER", "请先更换关联部门的负责人，再调动或停用该员工");
        }
        if (target.equals(actor()) && (!"ACTIVE".equals(input.status()) || !input.roleIds().equals(new HashSet<>((List<?>) before.get("roleIds")))))
            fail("SELF_ACCESS_CHANGE", "不能停用自己或修改自己的角色，请由另一位管理员操作");
        if (id == null) {
            validatePassword(input.initialPassword());
            jdbc.update("""
                    INSERT INTO iam_employee(id, department_id, username, display_name, password_hash, status, password_change_required)
                    VALUES (?, ?, ?, ?, ?, ?, TRUE)
                    """, target, input.departmentId(), input.username(), input.displayName().trim(), passwords.encode(input.initialPassword()), input.status());
        } else {
            if (input.initialPassword() != null && !input.initialPassword().isEmpty()) fail("USE_PASSWORD_ACTION", "修改密码请使用重置密码操作");
            jdbc.update("UPDATE iam_employee SET department_id=?, username=?, display_name=?, status=? WHERE id=?",
                    input.departmentId(), input.username(), input.displayName().trim(), input.status(), target);
        }
        var oldRoles = ids("SELECT role_id FROM iam_employee_role WHERE employee_id=?", target);
        for (UUID old : oldRoles) if (!input.roleIds().contains(old)) jdbc.update("DELETE FROM iam_employee_role WHERE employee_id=? AND role_id=?", target, old);
        for (UUID added : input.roleIds()) if (!oldRoles.contains(added)) jdbc.update(
                "INSERT INTO iam_employee_role(employee_id,role_id,assigned_by) VALUES (?,?,?)", target, added, actor());
        // 岗位只记录员工职责；停用岗位可保留或移除，但不可再分配给其他员工。
        if (input.positionIds() != null) {
            var oldPositions = ids("SELECT position_id FROM iam_employee_position WHERE employee_id=?", target);
            for (UUID added : input.positionIds()) {
                var selected = position(added);
                if (!oldPositions.contains(added) && !"ACTIVE".equals(selected.get("status"))) fail("POSITION_DISABLED", "不能分配已停用岗位");
            }
            for (UUID old : oldPositions) if (!input.positionIds().contains(old)) jdbc.update("DELETE FROM iam_employee_position WHERE employee_id=? AND position_id=?",target,old);
            for (UUID added : input.positionIds()) if (!oldPositions.contains(added)) jdbc.update("INSERT INTO iam_employee_position(employee_id,position_id,assigned_by) VALUES (?,?,?)",target,added,actor());
        }
        ensureAdministrator();
        if (before != null) sessions.afterCommit(List.of((String) before.get("username"), input.username()));
        audit.record(id == null ? "EMPLOYEE_CREATE" : "EMPLOYEE_UPDATE", "employee", target, input.reason(), before, employee(target));
        return target;
    }

    /** 批量创建采用单事务；任何一行无效都不产生部分账号。 */
    public List<UUID> createBatch(BatchInput input) {
        lock();
        return input.employees().stream().map(row -> saveEmployee(null, row)).toList();
    }

    public UUID saveRole(UUID id, RoleInput input) {
        lock();
        var before = id == null ? null : role(id);
        if (before != null) {
            checkRevision(before, input.revision());
            // 预设角色的名称、状态和权限均可维护；编码是项目范围与管理员门禁使用的稳定身份键。
            if (Boolean.TRUE.equals(before.get("systemRole")) && !input.code().equals(before.get("code")))
                fail("SYSTEM_ROLE_CODE_IMMUTABLE", "预设角色编码不能更改，请修改名称或权限");
        }
        boolean administratorRole = before != null && "SYSTEM_ADMIN".equals(before.get("code"));
        var permissions = jdbc.queryForList("SELECT id, code FROM iam_permission");
        for (UUID permission : input.permissionIds()) {
            var match = permissions.stream().filter(p -> permission.equals(p.get("id"))).findFirst()
                    .orElseThrow(() -> new ApiException("PERMISSION_NOT_FOUND", "权限不存在", HttpStatus.BAD_REQUEST));
            if (!administratorRole && Set.of("identity:manage", "template:manage").contains(match.get("code"))) fail("ADMIN_PERMISSION_RESERVED", "身份与模板管理权限仅属于系统管理员");
        }
        UUID target = id == null ? UUID.randomUUID() : id;
        var affected = jdbc.queryForList("SELECT e.username FROM iam_employee e JOIN iam_employee_role er ON er.employee_id=e.id WHERE er.role_id=?", String.class, target);
        // 范围属于角色的具体动作，旧客户端省略时保持现有配置；新角色默认仅限参与/负责的项目。
        String read=input.readScope()==null?(before==null?"PARTICIPATING":(String)before.get("readScope")):input.readScope();
        String write=input.writeScope()==null?(before==null?"RESPONSIBLE":(String)before.get("writeScope")):input.writeScope();
        var readIds=scopeProjects(input.readProjectIds(),before,"readProjectIds");
        var writeIds=scopeProjects(input.writeProjectIds(),before,"writeProjectIds");
        if(!read.equals("SELECTED"))readIds=Set.of();
        if(!write.equals("SELECTED"))writeIds=Set.of();
        for(var selected:List.of(readIds,writeIds)) for(UUID project:selected) if(count("SELECT count(*) FROM project_record WHERE id=? AND deleted_at IS NULL",project)!=1)
            fail("PROJECT_SCOPE_CHANGED","指定项目不存在或已变化，请重新选择");
        if (id == null) jdbc.update("""
                INSERT INTO iam_role(id,code,name,description,important_role,status,read_scope,write_scope,read_projects,write_projects) VALUES (?,?,?,?,?,?,?,?,?::uuid[],?::uuid[])
                """, target, input.code(), input.name().trim(), input.description(), input.importantRole(), input.status(),read,write,array(readIds),array(writeIds));
        else jdbc.update("UPDATE iam_role SET code=?,name=?,description=?,important_role=?,status=?,read_scope=?,write_scope=?,read_projects=?::uuid[],write_projects=?::uuid[] WHERE id=?",
                input.code(), input.name().trim(), input.description(), input.importantRole(), input.status(),read,write,array(readIds),array(writeIds), target);
        var old = ids("SELECT permission_id FROM iam_role_permission WHERE role_id=?", target);
        for (UUID permission : old) if (!input.permissionIds().contains(permission)) jdbc.update("DELETE FROM iam_role_permission WHERE role_id=? AND permission_id=?", target, permission);
        for (UUID permission : input.permissionIds()) if (!old.contains(permission)) jdbc.update("INSERT INTO iam_role_permission(role_id,permission_id) VALUES (?,?)", target, permission);
        // 权限现在可直接修改，必须连同状态检查有效治理能力，不能只保留一个空壳管理员角色。
        ensureAdministrator();
        // 显示名等资料也属于会话快照，统一使所有受影响会话失效。
        jdbc.update("UPDATE iam_employee SET security_version=security_version+1 WHERE id IN (SELECT employee_id FROM iam_employee_role WHERE role_id=?)", target);
        sessions.afterCommit(affected);
        audit.record(id == null ? "ROLE_CREATE" : "ROLE_UPDATE", "role", target, input.reason(), before, role(target));
        return target;
    }

    /** 授权界面只搜索项目标识和名称，不经由此入口返回业务内容。 */
    @Transactional(readOnly=true)
    public List<Map<String,Object>> projectOptions(String search,Set<UUID> selected) {
        if(search.length()>100 || selected.size()>200)fail("PROJECT_SCOPE_FILTER","项目筛选超出范围");
        if(!selected.isEmpty())return jdbc.queryForList("SELECT id,name FROM project_record WHERE deleted_at IS NULL AND id=ANY(?::uuid[]) ORDER BY name,id",array(selected));
        String pattern="%"+search.trim().replace("!","!!").replace("%","!%").replace("_","!_")+"%";
        return jdbc.queryForList("SELECT id,name FROM project_record WHERE deleted_at IS NULL AND name ILIKE ? ESCAPE '!' ORDER BY name,id LIMIT 25",pattern);
    }
    /** 预览从真实角色配置生成，项目范围表达式与正式授权共用；这里没有实际写入或撤销会话。 */
    @Transactional(readOnly=true)
    public Map<String,Object> preview(PermissionPreview input) {
        var permissions=jdbc.queryForList("SELECT id,code,description FROM iam_permission");
        if(input.role()!=null){
            var role=input.role();Map<String,Object> before=input.roleId()==null?Map.of():role(input.roleId());
            var wanted=role.permissionIds();
            var added=permissions.stream().filter(p->wanted.contains(p.get("id"))&&!((Collection<?>)before.getOrDefault("permissionIds",List.of())).contains(p.get("id"))).map(p->p.get("description")).toList();
            var removed=permissions.stream().filter(p->!wanted.contains(p.get("id"))&&((Collection<?>)before.getOrDefault("permissionIds",List.of())).contains(p.get("id"))).map(p->p.get("description")).toList();
            String readScope=role.readScope()==null?(String)before.getOrDefault("readScope","PARTICIPATING"):role.readScope(),writeScope=role.writeScope()==null?(String)before.getOrDefault("writeScope","RESPONSIBLE"):role.writeScope();
            var readProjects=scopeProjects(role.readProjectIds(),before,"readProjectIds");
            var writeProjects=scopeProjects(role.writeProjectIds(),before,"writeProjectIds");
            return Map.of("inactiveRole",!"ACTIVE".equals(role.status()),"affectedEmployees",input.roleId()==null?0:count("SELECT count(*) FROM iam_employee_role WHERE role_id=?",input.roleId()),"added",added,"removed",removed,
                "readScope",readScope,"writeScope",writeScope,"readProjects",readScope.equals("SELECTED")&&!readProjects.isEmpty()?projectOptions("",readProjects):List.of(),"writeProjects",writeScope.equals("SELECTED")&&!writeProjects.isEmpty()?projectOptions("",writeProjects):List.of());
        }
        if("DISABLED".equals(input.status()))return Map.of("disabled",true,"readableProjects",0,"manageableProjects",0,"projects",List.of(),"roles",List.of(),"operations",List.of());
        var selected=input.roleIds()==null?Set.<UUID>of():input.roleIds();
        var grants=roles().stream().filter(r->selected.contains(r.get("id"))&&"ACTIVE".equals(r.get("status"))).toList();
        var values=new ArrayList<String>();var args=new ArrayList<Object>();
        for(var role:grants){
            values.add("SELECT ?::text AS read_scope,?::text AS write_scope,?::uuid[] AS read_projects,?::uuid[] AS write_projects,?::text[] AS permissions");
            args.add(role.get("readScope"));args.add(role.get("writeScope"));
            args.add(array(new HashSet<>(ids("SELECT unnest(read_projects) FROM iam_role WHERE id=?",role.get("id")))));
            args.add(array(new HashSet<>(ids("SELECT unnest(write_projects) FROM iam_role WHERE id=?",role.get("id")))));
            @SuppressWarnings("unchecked") var ids=(List<UUID>)role.get("permissionIds");
            args.add("{"+permissions.stream().filter(p->ids.contains(p.get("id"))).map(p->(String)p.get("code")).collect(java.util.stream.Collectors.joining(","))+"}");
        }
        if(values.isEmpty())values.add("SELECT 'NONE'::text read_scope,'NONE'::text write_scope,ARRAY[]::uuid[] read_projects,ARRAY[]::uuid[] write_projects,ARRAY[]::text[] permissions");
        UUID employee=input.employeeId()==null?new UUID(0,0):input.employeeId(),department=input.departmentId()==null?((UserPrincipal)SecurityContextHolder.getContext().getAuthentication().getPrincipal()).departmentId():input.departmentId();
        args.add(employee);args.add(department);
        String roleSql=" FROM permission_roles r WHERE ";
        String read="EXISTS(SELECT 1"+roleSql+com.runshang.ops.project.ProjectScopePolicy.permission("project:read",false,true)+")";
        String manage="EXISTS(SELECT 1"+roleSql+com.runshang.ops.project.ProjectScopePolicy.permission("MANAGE",true,true)+")";
        String download="EXISTS(SELECT 1"+roleSql+com.runshang.ops.project.ProjectScopePolicy.permission("project:file:read",false,true)+")";
        String trash="EXISTS(SELECT 1"+roleSql+com.runshang.ops.project.ProjectScopePolicy.permission("project:file:trash",true,true)+")";
        String prefix="WITH permission_roles AS ("+String.join(" UNION ALL ",values)+"), e AS (SELECT ?::uuid id,?::uuid department_id), access AS (SELECT p.id,p.name,p.status,"+manage+" AS \"canManage\","+download+" AS \"canDownload\",("+manage+" AND "+trash+") AS \"canDelete\" FROM project_record p CROSS JOIN e WHERE p.deleted_at IS NULL AND "+read+") ";
        var counts=jdbc.queryForMap(prefix+"SELECT count(*) AS \"readableProjects\",count(*) FILTER(WHERE \"canManage\") AS \"manageableProjects\" FROM access",args.toArray());
        var result=new LinkedHashMap<String,Object>(counts);
        result.put("projects",jdbc.queryForList(prefix+"SELECT * FROM access ORDER BY name,id LIMIT 20",args.toArray()));
        var grantedIds=new HashSet<Object>();grants.forEach(r->grantedIds.addAll((Collection<?>)r.get("permissionIds")));
        result.put("operations",permissions.stream().filter(p->grantedIds.contains(p.get("id"))).map(p->p.get("description")).toList());
        result.put("roles",grants.stream().map(r->Map.of("name",r.get("name"),"readScope",r.get("readScope"),"writeScope",r.get("writeScope"))).toList());
        return result;
    }

    /** 写入与预览共用已保存的项目集合，省略字段保持原设置，空集合明确表示清空。 */
    @SuppressWarnings("unchecked")
    private static Set<UUID> scopeProjects(Set<UUID> input,Map<String,Object> before,String key){return input!=null?input:before==null?Set.of():new HashSet<>((List<UUID>)before.getOrDefault(key,List.of()));}
    private static String array(Set<UUID> ids){return "{"+ids.stream().map(UUID::toString).sorted().collect(java.util.stream.Collectors.joining(","))+"}";}

    public void resetPassword(UUID id, PasswordInput input) {
        lock(); var before = employee(id); checkRevision(before, input.revision()); validatePassword(input.password());
        if (id.equals(actor())) fail("USE_SELF_PASSWORD", "请使用个人安全设置修改自己的密码");
        jdbc.update("UPDATE iam_employee SET password_hash=?, password_changed_at=now(), password_change_required=TRUE, locked_until=NULL WHERE id=?", passwords.encode(input.password()), id);
        sessions.afterCommit(List.of((String) before.get("username")));
        audit.record("PASSWORD_RESET", "employee", id, input.reason(), before, employee(id));
    }

    public void revokeSessions(UUID id, ActionInput input) {
        lock(); var before = employee(id); checkRevision(before, input.revision());
        jdbc.update("UPDATE iam_employee SET security_version=security_version+1 WHERE id=?", id);
        sessions.afterCommit(List.of((String) before.get("username")));
        audit.record("SESSIONS_REVOKE", "employee", id, input.reason(), before, employee(id));
    }

    public void resetMfa(UUID id, ActionInput input) {
        lock(); var before = employee(id); checkRevision(before, input.revision());
        if (id.equals(actor())) fail("SELF_MFA_RESET", "请由另一位管理员核验身份后重置验证器");
        jdbc.queryForList("SELECT id FROM iam_employee WHERE id=? FOR UPDATE", id);
        jdbc.update("DELETE FROM iam_mfa WHERE employee_id=?", id);
        jdbc.update("UPDATE iam_employee SET security_version=security_version+1, mfa_required=TRUE WHERE id=?", id);
        sessions.afterCommit(List.of((String) before.get("username")));
        audit.record("MFA_RESET", "employee", id, input.reason(), before, employee(id));
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> logs(int page) {
        if (page < 0 || page > 100000) fail("INVALID_PAGE", "页码不合法");
        return jdbc.queryForList("""
                SELECT a.id, a.action, a.resource_type AS "resourceType", a.resource_id AS "resourceId",
                    e.display_name AS "actorName", a.reason, a.request_id AS "requestId",
                    a.before_data::text AS "beforeData", a.after_data::text AS "afterData", a.occurred_at AS "occurredAt"
                FROM business_audit_log a LEFT JOIN iam_employee e ON e.id=a.actor_employee_id
                WHERE a.resource_type IN ('employee','department','role','mfa')
                ORDER BY a.occurred_at DESC, a.id LIMIT 50 OFFSET ?
                """, page * 50);
    }

    private Map<String, Object> department(UUID id) { return departments().stream().filter(r -> id.equals(r.get("id"))).findFirst().orElseThrow(() -> missing("部门")); }
    private Map<String, Object> employee(UUID id) {
        var rows = jdbc.queryForList(EMPLOYEE_VIEW + " WHERE e.id=?", id);
        if (rows.isEmpty()) throw missing("员工");
        var row = rows.getFirst(); row.put("roleIds", ids("SELECT role_id FROM iam_employee_role WHERE employee_id=?", id));
        row.put("positionIds", ids("SELECT position_id FROM iam_employee_position WHERE employee_id=?", id)); return row;
    }
    private Map<String, Object> role(UUID id) { return roles().stream().filter(r -> id.equals(r.get("id"))).findFirst().orElseThrow(() -> missing("角色")); }
    private void activeDepartment(UUID id) { if (!"ACTIVE".equals(department(id).get("status"))) fail("DEPARTMENT_DISABLED", "请选择启用部门"); }
    private List<UUID> ids(String sql, Object id) { return jdbc.queryForList(sql, UUID.class, id); }
    private long count(String sql, Object... args) { return Objects.requireNonNull(jdbc.queryForObject(sql, Long.class, args)); }
    private UUID actor() { return ((UserPrincipal) SecurityContextHolder.getContext().getAuthentication().getPrincipal()).employeeId(); }
    private void ensureAdministrator() {
        if (count("""
                SELECT count(*) FROM iam_employee e JOIN iam_employee_role er ON er.employee_id=e.id
                JOIN iam_role r ON r.id=er.role_id JOIN iam_department d ON d.id=e.department_id
                WHERE e.status='ACTIVE' AND d.status='ACTIVE' AND r.code='SYSTEM_ADMIN' AND r.status='ACTIVE'
                  AND EXISTS (SELECT 1 FROM iam_employee_role access_er JOIN iam_role access_r ON access_r.id=access_er.role_id
                    JOIN iam_role_permission rp ON rp.role_id=access_r.id JOIN iam_permission p ON p.id=rp.permission_id
                    WHERE access_er.employee_id=e.id AND access_r.status='ACTIVE' AND p.code='identity:manage')
                  AND EXISTS (SELECT 1 FROM iam_employee_role access_er JOIN iam_role access_r ON access_r.id=access_er.role_id
                    JOIN iam_role_permission rp ON rp.role_id=access_r.id JOIN iam_permission p ON p.id=rp.permission_id
                    WHERE access_er.employee_id=e.id AND access_r.status='ACTIVE' AND p.code='workspace:view')
                """) == 0) fail("LAST_ADMINISTRATOR", "至少保留一名启用且可管理组织权限的系统管理员");
    }
    private void checkRevision(Map<String,Object> row, long expected) {
        if (((Number) row.get("revision")).longValue() != expected) throw new ApiException("STALE_REVISION", "记录已被更新，请刷新后重新编辑", HttpStatus.CONFLICT);
    }
    /** 用户约定最低八字符；BCrypt 仍以字节为上限，禁止长密码被静默截断，强度提示不作为组合限制。 */
    public static void validatePassword(String password) {
        if (password == null || password.length() < 8 || password.isBlank())
            fail("PASSWORD_POLICY", "密码至少需要 8 个字符");
        if (password.getBytes(StandardCharsets.UTF_8).length > 72)
            fail("PASSWORD_POLICY", "密码过长，请缩短后重试");
    }
    private static ApiException missing(String name) { return new ApiException("IDENTITY_NOT_FOUND", name + "不存在", HttpStatus.NOT_FOUND); }
    private static void fail(String code, String message) { throw new ApiException(code, message, HttpStatus.BAD_REQUEST); }
}
