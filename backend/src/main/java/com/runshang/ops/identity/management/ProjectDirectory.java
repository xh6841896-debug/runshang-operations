package com.runshang.ops.identity.management;

import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.identity.security.UserPrincipal;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;

/** 向项目模块提供最小内部员工目录与安全复核接口，不返回账号凭据或身份管理视图。 */
@Service
public class ProjectDirectory {
    private final JdbcTemplate jdbc;
    private static final String CAN_MANAGE = """
            EXISTS (SELECT 1 FROM iam_employee_role er JOIN iam_role r ON r.id=er.role_id AND r.status='ACTIVE'
                JOIN iam_role_permission rp ON rp.role_id=r.id JOIN iam_permission p ON p.id=rp.permission_id
                WHERE er.employee_id=e.id AND p.code IN ('project:manage','project:assigned-manage'))
            """;
    public ProjectDirectory(JdbcTemplate jdbc) { this.jdbc = jdbc; }
    public UserPrincipal actor() { return (UserPrincipal) SecurityContextHolder.getContext().getAuthentication().getPrincipal(); }
    public boolean admin() { return actor().roles().contains("SYSTEM_ADMIN"); }
    /** 共享主档写权限独立于项目管理，成员维护资源不会顺带获得项目创建或跨项目管理能力。 */
    public boolean canManageResources() { return actor().getAuthorities().stream().anyMatch(a -> "resource:manage".equals(a.getAuthority())); }
    // 项目专属管理权限还须在项目服务与负责人、显式成员职责相交，不扩展全局资源管理权限。
    public boolean canManage() { return actor().getAuthorities().stream().anyMatch(a -> Set.of("project:manage","project:assigned-manage").contains(a.getAuthority())); }

    /** 与组织写事务共用短事务锁，等待后重新检查安全版本，防止撤权或停用与项目授权写入竞争。 */
    public void lockForWrite() {
        jdbc.execute("SELECT pg_advisory_xact_lock(712091008)");
        verifyActor();
    }

    /** 项目事务共享身份锁，并由项目行锁串行化；组织和共享目录写入仍持有排他锁。 */
    public void lockForProjectWrite() {
        jdbc.execute("SELECT pg_advisory_xact_lock_shared(712091008)");
        verifyActor();
    }

    private void verifyActor() {
        var user = actor();
        Long count = jdbc.queryForObject("""
                SELECT count(*) FROM iam_employee e JOIN iam_department d ON d.id=e.department_id
                WHERE e.id=? AND e.security_version=? AND e.status='ACTIVE' AND d.status='ACTIVE'
                    AND (e.locked_until IS NULL OR e.locked_until<=now())
                """, Long.class, user.employeeId(), user.securityVersion());
        if (count == null || count != 1) throw new ApiException("SESSION_REVOKED", "账号安全状态已变化，请重新登录", HttpStatus.UNAUTHORIZED);
    }

    public Map<String,Object> requireEmployee(UUID id, boolean manager) {
        var rows = jdbc.queryForList("SELECT e.id, e.department_id AS \"departmentId\", " + CAN_MANAGE + " AS \"canManage\" "
                + "FROM iam_employee e JOIN iam_department d ON d.id=e.department_id WHERE e.id=? AND e.status='ACTIVE' AND d.status='ACTIVE'", id);
        if (rows.isEmpty() || (manager && !Boolean.TRUE.equals(rows.getFirst().get("canManage"))))
            throw new ApiException("INVALID_PROJECT_EMPLOYEE", manager ? "项目管理职责只能授予启用且拥有项目管理权限的内部员工" : "请选择启用部门中的在职内部员工", HttpStatus.BAD_REQUEST);
        return rows.getFirst();
    }

    /** 跨部门选人只公开姓名、部门及能否承担管理职责；只有创建者或已授权管理者会调用目录。 */
    public Map<String,Object> options() {
        var employees = jdbc.queryForList("SELECT e.id, e.display_name AS \"displayName\", e.department_id AS \"departmentId\", "
                + CAN_MANAGE + " AS \"canManage\" FROM iam_employee e JOIN iam_department d ON d.id=e.department_id "
                + "WHERE e.status='ACTIVE' AND d.status='ACTIVE' ORDER BY e.display_name, e.id");
        var departments = jdbc.queryForList("SELECT id, name FROM iam_department WHERE status='ACTIVE' ORDER BY sort_order, code");
        return Map.of("employees", employees, "departments", departments, "administrator", admin(),
                "employeeId", actor().employeeId(), "departmentId", actor().departmentId());
    }
}
