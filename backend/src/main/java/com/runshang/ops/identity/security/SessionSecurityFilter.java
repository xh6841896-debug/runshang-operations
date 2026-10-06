package com.runshang.ops.identity.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.runshang.ops.common.api.ApiResponse;
import com.runshang.ops.common.web.RequestIdFilter;
import com.runshang.ops.identity.domain.RecordStatus;
import com.runshang.ops.identity.repository.EmployeeRepository;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.time.Instant;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.logout.SecurityContextLogoutHandler;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * 对每个已登录请求复核账号状态和 securityVersion。
 * 管理员禁用账号、锁定账号或提升安全版本后，旧会话无需等待自然过期即可撤销。
 */
public class SessionSecurityFilter extends OncePerRequestFilter {

    private final EmployeeRepository employees;
    private final ObjectMapper objectMapper;

    public SessionSecurityFilter(EmployeeRepository employees, ObjectMapper objectMapper) {
        this.employees = employees;
        this.objectMapper = objectMapper;
    }

    /** 安全快照不再有效时销毁会话，并立即返回统一的 401 响应。 */
    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication != null && authentication.getPrincipal() instanceof UserPrincipal principal) {
            boolean current = employees.findCurrentSecurityVersion(
                            principal.employeeId(),
                            RecordStatus.ACTIVE,
                            Instant.now()
                    )
                    .filter(version -> version == principal.securityVersion())
                    .isPresent();
            if (!current) {
                new SecurityContextLogoutHandler().logout(request, response, authentication);
                response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
                response.setContentType(MediaType.APPLICATION_JSON_VALUE);
                objectMapper.writeValue(
                        response.getOutputStream(),
                        ApiResponse.failure(
                                "SESSION_REVOKED",
                                "账号安全状态已变化，请重新登录",
                                null,
                                RequestIdFilter.current(request)
                        )
                );
                return;
            }
            // 临时密码会话只能改密、查询自身或退出，不能通过直接调用 API 绕过前端引导。
            if (principal.passwordChangeRequired() && !java.util.Set.of(
                    "/api/v1/auth/me", "/api/v1/auth/csrf", "/api/v1/auth/logout", "/api/v1/auth/password"
            ).contains(request.getRequestURI())) {
                response.setStatus(HttpServletResponse.SC_FORBIDDEN);
                response.setContentType(MediaType.APPLICATION_JSON_VALUE);
                objectMapper.writeValue(response.getOutputStream(), ApiResponse.failure("PASSWORD_CHANGE_REQUIRED", "请先修改临时密码", null, RequestIdFilter.current(request)));
                return;
            }
        }
        filterChain.doFilter(request, response);
    }
}
