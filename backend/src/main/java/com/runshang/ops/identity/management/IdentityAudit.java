package com.runshang.ops.identity.management;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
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

/** 身份变更与脱敏前后快照在同一事务提交，任何审计失败都会回滚业务写入。 */
@Service
public class IdentityAudit {
    private final JdbcTemplate jdbc;
    private final ObjectMapper mapper;
    private final HttpServletRequest request;
    private final ClientAddress address;

    public IdentityAudit(JdbcTemplate jdbc, ObjectMapper mapper, HttpServletRequest request, ClientAddress address) {
        this.jdbc = jdbc; this.mapper = mapper; this.request = request; this.address = address;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void record(String action, String type, UUID id, String reason, Object before, Object after) {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        var actor = auth != null && auth.getPrincipal() instanceof UserPrincipal user ? user : null;
        recordAs(actor == null ? null : actor.employeeId(), actor == null ? null : actor.departmentId(),
                action, type, id, reason, before, after);
    }

    /** MFA 建立会话之前也必须记载已通过密码认证的员工，禁止记录密钥或恢复码。 */
    @Transactional(propagation = Propagation.MANDATORY)
    public void recordAs(UUID actor, UUID department, String action, String type, UUID id,
                         String reason, Object before, Object after) {
        try {
            jdbc.update("""
                    INSERT INTO business_audit_log (actor_employee_id, department_id, action, resource_type,
                        resource_id, request_id, ip_address, reason, before_data, after_data)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?::jsonb, ?::jsonb)
                    """, actor, department, action, type, id.toString(), RequestIdFilter.current(request),
                    // 原因选填不影响完整审计；省略、null 和空白原因统一按空串保存。
                    address.from(request), reason==null ? "" : reason.trim(), mapper.writeValueAsString(before), mapper.writeValueAsString(after));
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("审计快照序列化失败", exception);
        }
    }
}
