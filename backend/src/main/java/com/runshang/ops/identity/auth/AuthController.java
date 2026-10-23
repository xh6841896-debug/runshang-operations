package com.runshang.ops.identity.auth;

import com.runshang.ops.audit.application.LoginAuditService;
import com.runshang.ops.audit.domain.LoginResult;
import com.runshang.ops.common.api.ApiResponse;
import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.common.web.ClientAddress;
import com.runshang.ops.common.web.RequestIdFilter;
import com.runshang.ops.identity.domain.RecordStatus;
import com.runshang.ops.identity.repository.EmployeeRepository;
import com.runshang.ops.identity.security.UserPrincipal;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.logout.SecurityContextLogoutHandler;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** 认证入口保留验证码、CSRF 与会话校验，个人会话管理拆到独立控制器。 */
@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {
    private final AuthenticationManager authenticationManager;
    private final SecurityContextRepository securityContexts;
    private final LoginThrottleService throttle;
    private final LoginAuditService loginAudit;
    private final EmployeeRepository employees;
    private final ClientAddress clientAddress;
    private final SlideVerification verification;
    private final JdbcTemplate jdbc;

    public AuthController(
        AuthenticationManager authenticationManager,
        SecurityContextRepository securityContexts,
        LoginThrottleService throttle,
        LoginAuditService loginAudit,
        EmployeeRepository employees,
        ClientAddress clientAddress,
        SlideVerification verification,
        JdbcTemplate jdbc
    ) {
        this.authenticationManager = authenticationManager;
        this.securityContexts = securityContexts;
        this.throttle = throttle;
        this.loginAudit = loginAudit;
        this.employees = employees;
        this.clientAddress = clientAddress;
        this.verification = verification;
        this.jdbc = jdbc;
    }

    @PostMapping("/login")
    @Transactional
    public ApiResponse<CurrentUserView> login(@Valid @RequestBody LoginRequest body, HttpServletRequest request, HttpServletResponse response) {
        String username = body.username().trim();
        String sourceAddress = this.clientAddress.from(request);
        String requestId = RequestIdFilter.current(request);
        this.throttle.assertAllowed(username, sourceAddress);
        this.verification.consume(body.verificationTicket(), request);

        Authentication authentication;
        try {
            authentication = this.authenticationManager.authenticate(UsernamePasswordAuthenticationToken.unauthenticated(username, body.password()));
        } catch (AuthenticationException exception) {
            boolean restricted = this.throttle.recordFailure(username, sourceAddress);
            this.loginAudit
                .record(
                    null,
                    username,
                    restricted ? LoginResult.THROTTLED : LoginResult.FAILURE,
                    "INVALID_CREDENTIALS",
                    sourceAddress,
                    request.getHeader("User-Agent"),
                    requestId
                );
            if (restricted) {
                throw new LoginRestrictedException();
            }

            throw new ApiException("INVALID_CREDENTIALS", "账号或密码不正确", HttpStatus.UNAUTHORIZED);
        }

        UserPrincipal principal = (UserPrincipal)authentication.getPrincipal();
        Map<String, Object> row = this.jdbc
            .queryForMap("SELECT security_version, status FROM iam_employee WHERE id=? FOR NO KEY UPDATE", new Object[]{principal.employeeId()});
        if (((Number)row.get("security_version")).longValue() == principal.securityVersion() && "ACTIVE".equals(row.get("status"))) {
            this.throttle.reset(username, sourceAddress);
            long currentVersion = this.employees.findCurrentSecurityVersion(principal.employeeId(), RecordStatus.ACTIVE, Instant.now()).orElseThrow();
            UserPrincipal sessionPrincipal = principal.withSecurityVersion(currentVersion).withoutCredentials();
            UsernamePasswordAuthenticationToken sessionAuthentication = UsernamePasswordAuthenticationToken.authenticated(
                sessionPrincipal, null, sessionPrincipal.getAuthorities()
            );
            sessionAuthentication.setDetails(authentication.getDetails());
            this.employees.markLoginSucceeded(principal.employeeId(), Instant.now());
            this.loginAudit.record(principal.employeeId(), username, LoginResult.SUCCESS, null, sourceAddress, request.getHeader("User-Agent"), requestId);
            HttpSession session = request.getSession(true);
            session.setAttribute("runshang.device-label", PersonalSessionController.deviceLabel(request.getHeader("User-Agent")));
            if (body.rememberMe()) {
                session.setMaxInactiveInterval((int)Duration.ofDays(7L).toSeconds());
            }

            request.changeSessionId();
            SecurityContext context = SecurityContextHolder.createEmptyContext();
            context.setAuthentication(sessionAuthentication);
            SecurityContextHolder.setContext(context);
            this.securityContexts.saveContext(context, request, response);
            return ApiResponse.success(CurrentUserView.from(sessionPrincipal), requestId);
        } else {
            throw new ApiException("AUTH_STATE_CHANGED", "账号状态已变化，请重新登录", HttpStatus.UNAUTHORIZED);
        }
    }

    @GetMapping("/me")
    public ApiResponse<CurrentUserView> me(Authentication authentication, HttpServletRequest request) {
        UserPrincipal principal = (UserPrincipal)authentication.getPrincipal();
        return ApiResponse.success(CurrentUserView.from(principal), RequestIdFilter.current(request));
    }

    @GetMapping("/csrf")
    public ApiResponse<CsrfView> csrf(CsrfToken token, HttpServletRequest request) {
        return ApiResponse.success(new CsrfView(token.getHeaderName(), token.getParameterName(), token.getToken()), RequestIdFilter.current(request));
    }

    @PostMapping("/logout")
    public ApiResponse<Void> logout(Authentication authentication, HttpServletRequest request, HttpServletResponse response) {
        String username = authentication == null ? "unknown" : authentication.getName();
        UUID employeeId = authentication != null && authentication.getPrincipal() instanceof UserPrincipal principal ? principal.employeeId() : null;
        this.loginAudit
            .record(
                employeeId, username, LoginResult.LOGOUT, null, this.clientAddress.from(request), request.getHeader("User-Agent"), RequestIdFilter.current(request)
            );
        new SecurityContextLogoutHandler().logout(request, response, authentication);
        return ApiResponse.success(null, RequestIdFilter.current(request));
    }
}
