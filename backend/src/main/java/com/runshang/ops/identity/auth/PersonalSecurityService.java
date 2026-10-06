package com.runshang.ops.identity.auth;

import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.identity.management.IdentityAudit;
import com.runshang.ops.identity.management.IdentityManagementService;
import com.runshang.ops.identity.management.SessionRevocation;
import com.runshang.ops.identity.security.UserPrincipal;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 个人安全动作以服务端主体为目标，不接受客户端指定员工 ID。 */
@Service
public class PersonalSecurityService {
    private final JdbcTemplate jdbc;
    private final PasswordEncoder passwords;
    private final LoginThrottleService throttle;
    private final IdentityAudit audit;
    private final SessionRevocation sessions;
    public PersonalSecurityService(JdbcTemplate jdbc, PasswordEncoder passwords, LoginThrottleService throttle,
                                   IdentityAudit audit, SessionRevocation sessions) {
        this.jdbc = jdbc; this.passwords = passwords; this.throttle = throttle; this.audit = audit; this.sessions = sessions;
    }

    @Transactional
    public void changePassword(UserPrincipal principal, String current, String replacement, String source) {
        verifyPassword(principal, current, source);
        IdentityManagementService.validatePassword(replacement);
        if (current.equals(replacement)) throw new ApiException("PASSWORD_UNCHANGED", "新密码不能与当前密码相同", HttpStatus.BAD_REQUEST);
        jdbc.update("UPDATE iam_employee SET password_hash=?,password_changed_at=now(),password_change_required=FALSE WHERE id=?", passwords.encode(replacement), principal.employeeId());
        sessions.afterCommit(List.of(principal.username()));
        audit.record("PASSWORD_CHANGE", "employee", principal.employeeId(), "本人验证原密码后修改密码", null, Map.of("passwordChanged", true));
    }

    /** 行锁保证验证原密码与敏感写入属于同一安全状态，失败次数复用账号级限制。 */
    private void verifyPassword(UserPrincipal principal, String current, String source) {
        throttle.assertAllowed(principal.username(), source);
        var row = jdbc.queryForMap("SELECT password_hash, security_version, status FROM iam_employee WHERE id=? FOR NO KEY UPDATE", principal.employeeId());
        if (((Number) row.get("security_version")).longValue() != principal.securityVersion() || !"ACTIVE".equals(row.get("status")))
            throw new ApiException("SESSION_REVOKED", "账号状态已变化，请重新登录", HttpStatus.UNAUTHORIZED);
        if (!passwords.matches(current, (String) row.get("password_hash"))) {
            boolean limited = throttle.recordFailure(principal.username(), source);
            if (limited) throw new LoginRestrictedException();
            throw new ApiException("INVALID_CREDENTIALS", "当前密码不正确", HttpStatus.UNAUTHORIZED);
        }
    }
}
