package com.runshang.ops.audit.application;

import com.runshang.ops.common.web.ClientAddress;
import com.runshang.ops.common.web.RequestIdFilter;
import com.runshang.ops.identity.security.UserPrincipal;
import jakarta.servlet.http.HttpServletRequest;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
/** 将当前员工、部门、请求编号和来源地址写入不可变业务审计表。 */
public class AuditService {

    private final JdbcTemplate jdbc;
    private final HttpServletRequest request;
    private final ClientAddress clientAddress;

    public AuditService(JdbcTemplate jdbc, HttpServletRequest request, ClientAddress clientAddress) {
        this.jdbc = jdbc;
        this.request = request;
        this.clientAddress = clientAddress;
    }

    /** 使用独立事务保存审计记录，使审计写入边界与调用方业务事务清晰分离。 */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void record(String action, String resourceType, String resourceId, String reason) {
        var authentication = SecurityContextHolder.getContext().getAuthentication();
        UserPrincipal principal = authentication != null && authentication.getPrincipal() instanceof UserPrincipal user
                ? user
                : null;
        jdbc.update(
                """
                INSERT INTO business_audit_log (
                    id, actor_employee_id, action, resource_type, resource_id,
                    department_id, request_id, ip_address, reason
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                UUID.randomUUID(),
                principal == null ? null : principal.employeeId(),
                action,
                resourceType,
                resourceId,
                principal == null ? null : principal.departmentId(),
                RequestIdFilter.current(request),
                clientAddress.from(request),
                reason
        );
    }
}
