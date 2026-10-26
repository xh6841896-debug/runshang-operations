package com.runshang.ops.identity.auth;

import com.runshang.ops.audit.application.LoginAuditService;
import com.runshang.ops.audit.domain.LoginResult;
import com.runshang.ops.common.api.ApiResponse;
import com.runshang.ops.common.web.ClientAddress;
import com.runshang.ops.common.web.RequestIdFilter;
import com.runshang.ops.identity.repository.EmployeeRepository;
import com.runshang.ops.identity.security.UserPrincipal;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import java.time.Instant;
import java.util.UUID;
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

@RestController
@RequestMapping("/api/v1/auth")
/** 建立、查询和销毁内部员工的服务端登录会话。 */
public class AuthController {

    private final AuthenticationManager authenticationManager;
    private final SecurityContextRepository securityContexts;
    private final LoginThrottleService throttle;
    private final LoginAuditService loginAudit;
    private final EmployeeRepository employees;
    private final ClientAddress clientAddress;
    private final SlideVerification verification;
    private final org.springframework.jdbc.core.JdbcTemplate jdbc;

    public AuthController(
            AuthenticationManager authenticationManager,
            SecurityContextRepository securityContexts,
            LoginThrottleService throttle,
            LoginAuditService loginAudit,
            EmployeeRepository employees,
            ClientAddress clientAddress,
            SlideVerification verification, org.springframework.jdbc.core.JdbcTemplate jdbc
    ) {
        this.authenticationManager = authenticationManager;
        this.securityContexts = securityContexts;
        this.throttle = throttle;
        this.loginAudit = loginAudit;
        this.employees = employees;
        this.clientAddress = clientAddress;
        this.verification = verification; this.jdbc = jdbc;
    }

    /**
     * 登录顺序固定为：限流检查、一次性滑动校验、密码认证、审计、创建安全会话。
     * 任一步失败都不会把密码哈希或账号是否存在等内部信息返回给客户端。
     */
    @PostMapping("/login")
    @Transactional
    public ApiResponse<CurrentUserView> login(
            @Valid @RequestBody LoginRequest body,
            HttpServletRequest request,
            HttpServletResponse response
    ) {
        String username = body.username().trim();
        String sourceAddress = clientAddress.from(request);
        String requestId = RequestIdFilter.current(request);
        throttle.assertAllowed(username, sourceAddress);
        verification.consume(body.verificationTicket(), request);

        // 在认证前后都不创建 Session，避免失败登录留下大量无效会话。
        Authentication authentication;
        try {
            authentication = authenticationManager.authenticate(
                    UsernamePasswordAuthenticationToken.unauthenticated(username, body.password())
            );
        } catch (AuthenticationException exception) {
            boolean restricted = throttle.recordFailure(username, sourceAddress);
            loginAudit.record(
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
            throw new com.runshang.ops.common.exception.ApiException(
                    "INVALID_CREDENTIALS",
                    "账号或密码不正确",
                    org.springframework.http.HttpStatus.UNAUTHORIZED
            );
        }

        // 与改密、停用操作串行核对安全版本，防止旧密码认证结果建立新会话。
        UserPrincipal principal = (UserPrincipal) authentication.getPrincipal();
        var row = jdbc.queryForMap("SELECT security_version, status FROM iam_employee WHERE id=? FOR NO KEY UPDATE", principal.employeeId());
        if (((Number) row.get("security_version")).longValue() != principal.securityVersion() || !"ACTIVE".equals(row.get("status")))
            throw new com.runshang.ops.common.exception.ApiException("AUTH_STATE_CHANGED", "账号状态已变化，请重新登录", org.springframework.http.HttpStatus.UNAUTHORIZED);

        // 进入 Session 的主体会先移除密码哈希，再保存到 Redis。
        throttle.reset(username, sourceAddress);
        long currentVersion = employees.findCurrentSecurityVersion(principal.employeeId(),
                com.runshang.ops.identity.domain.RecordStatus.ACTIVE, Instant.now()).orElseThrow();
        UserPrincipal sessionPrincipal = principal.withSecurityVersion(currentVersion).withoutCredentials();
        var sessionAuthentication = UsernamePasswordAuthenticationToken.authenticated(
                sessionPrincipal,
                null,
                sessionPrincipal.getAuthorities()
        );
        sessionAuthentication.setDetails(authentication.getDetails());

        employees.markLoginSucceeded(principal.employeeId(), Instant.now());
        loginAudit.record(
                principal.employeeId(),
                username,
                LoginResult.SUCCESS,
                null,
                sourceAddress,
                request.getHeader("User-Agent"),
                requestId
        );

        // 只有完成全部门禁后才创建 Session；记住登录只延长空闲超时时间。
        HttpSession session = request.getSession(true);
        // 登录设备列表只需类别，不保存完整浏览器指纹或将会话凭据返回客户端。
        session.setAttribute(PersonalSessionController.DEVICE_ATTRIBUTE, PersonalSessionController.deviceLabel(request.getHeader("User-Agent")));
        if (body.rememberMe()) {
            session.setMaxInactiveInterval((int) java.time.Duration.ofDays(7).toSeconds());
        }
        // 更换 Session ID 阻断登录前固定的会话标识被继续利用。
        request.changeSessionId();
        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(sessionAuthentication);
        SecurityContextHolder.setContext(context);
        securityContexts.saveContext(context, request, response);

        return ApiResponse.success(CurrentUserView.from(sessionPrincipal), requestId);
    }

    /** 返回当前会话中的最小员工视图，用于前端恢复登录状态。 */
    @GetMapping("/me")
    public ApiResponse<CurrentUserView> me(Authentication authentication, HttpServletRequest request) {
        UserPrincipal principal = (UserPrincipal) authentication.getPrincipal();
        return ApiResponse.success(CurrentUserView.from(principal), RequestIdFilter.current(request));
    }

    /** 显式触发并返回当前会话 CSRF 令牌，供前端写请求使用。 */
    @GetMapping("/csrf")
    public ApiResponse<CsrfView> csrf(CsrfToken token, HttpServletRequest request) {
        return ApiResponse.success(
                new CsrfView(token.getHeaderName(), token.getParameterName(), token.getToken()),
                RequestIdFilter.current(request)
        );
    }

    /** 先记录退出审计，再由 Spring Security 清理会话与安全上下文。 */
    @PostMapping("/logout")
    public ApiResponse<Void> logout(
            Authentication authentication,
            HttpServletRequest request,
            HttpServletResponse response
    ) {
        String username = authentication == null ? "unknown" : authentication.getName();
        UUID employeeId = authentication != null && authentication.getPrincipal() instanceof UserPrincipal principal
                ? principal.employeeId()
                : null;
        loginAudit.record(
                employeeId,
                username,
                LoginResult.LOGOUT,
                null,
                clientAddress.from(request),
                request.getHeader("User-Agent"),
                RequestIdFilter.current(request)
        );
        new SecurityContextLogoutHandler().logout(request, response, authentication);
        return ApiResponse.success(null, RequestIdFilter.current(request));
    }
}
