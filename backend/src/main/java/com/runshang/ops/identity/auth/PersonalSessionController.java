package com.runshang.ops.identity.auth;

import com.runshang.ops.common.api.ApiResponse;
import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.common.web.RequestIdFilter;
import com.runshang.ops.identity.management.IdentityAudit;
import com.runshang.ops.identity.security.UserPrincipal;
import jakarta.servlet.http.HttpServletRequest;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.util.Comparator;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.ResponseEntity.BodyBuilder;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.session.FindByIndexNameSessionRepository;
import org.springframework.session.Session;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** 个人会话入口只操作当前认证员工的会话，保留服务端身份边界。 */
@RestController
@RequestMapping("/api/v1/auth/sessions")
public class PersonalSessionController {
    private final FindByIndexNameSessionRepository<? extends Session> sessions;
    private final IdentityAudit audit;
    public static final String DEVICE_ATTRIBUTE = "runshang.device-label";

    public PersonalSessionController(FindByIndexNameSessionRepository<? extends Session> sessions, IdentityAudit audit) {
        this.sessions = sessions;
        this.audit = audit;
    }

    @GetMapping
    public ResponseEntity<ApiResponse<List<PersonalSessionController.SessionView>>> list(@AuthenticationPrincipal UserPrincipal user, HttpServletRequest request) {
        String current = request.getSession(false).getId();
        List<PersonalSessionController.SessionView> result = this.sessions
            .findByPrincipalName(user.username())
            .values()
            .stream()
            .filter(s -> !s.isExpired())
            .map(
                s -> new PersonalSessionController.SessionView(
                    handle(s.getId()),
                    Objects.toString(s.getAttribute("runshang.device-label"), "未记录的浏览器"),
                    s.getCreationTime(),
                    s.getLastAccessedTime(),
                    s.getLastAccessedTime().plus(s.getMaxInactiveInterval()),
                    s.getId().equals(current)
                )
            )
            .sorted(
                Comparator.comparing(PersonalSessionController.SessionView::current)
                    .reversed()
                    .thenComparing(PersonalSessionController.SessionView::lastAccessedAt, Comparator.reverseOrder())
            )
            .toList();
        return ((BodyBuilder)ResponseEntity.ok().cacheControl(CacheControl.noStore())).body(ApiResponse.success(result, RequestIdFilter.current(request)));
    }

    @DeleteMapping("/{id}")
    @Transactional
    public ResponseEntity<ApiResponse<Object>> revoke(@AuthenticationPrincipal UserPrincipal user, @PathVariable String id, HttpServletRequest request) {
        Session target = this.sessions
            .findByPrincipalName(user.username())
            .values()
            .stream()
            .filter(s -> handle(s.getId()).equals(id))
            .findFirst()
            .orElseThrow(() -> new ApiException("SESSION_NOT_FOUND", "会话不存在或已退出", HttpStatus.NOT_FOUND));
        if (target.getId().equals(request.getSession(false).getId())) {
            throw new ApiException("CURRENT_SESSION", "当前设备请使用退出登录", HttpStatus.CONFLICT);
        }

        this.sessions.deleteById(target.getId());
        this.audit.record("SESSION_SELF_REVOKE", "employee", user.employeeId(), "本人退出其他登录设备", null, Map.of("revoked", 1));
        return ((BodyBuilder)ResponseEntity.ok().cacheControl(CacheControl.noStore())).body(ApiResponse.success(null, RequestIdFilter.current(request)));
    }

    private static String handle(String value) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException(exception);
        }
    }

    public static String deviceLabel(String raw) {
        String value = Objects.toString(raw, "");
        String browser = value.contains("Edg/")
            ? "Edge"
            : (value.contains("Firefox/") ? "Firefox" : (value.contains("Chrome/") ? "Chrome" : (value.contains("Safari/") ? "Safari" : "浏览器")));
        String system = value.contains("Android")
            ? "Android"
            : (
                !value.contains("iPhone") && !value.contains("iPad")
                    ? (value.contains("Windows") ? "Windows" : (value.contains("Macintosh") ? "macOS" : (value.contains("Linux") ? "Linux" : "未知系统")))
                    : "iOS"
            );
        return browser + " · " + system;
    }

    public record SessionView(String id, String device, Instant createdAt, Instant lastAccessedAt, Instant expiresAt, boolean current) {
    }
}
