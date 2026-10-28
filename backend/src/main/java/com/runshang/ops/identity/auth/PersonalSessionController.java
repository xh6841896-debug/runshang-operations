package com.runshang.ops.identity.auth;

import com.runshang.ops.common.api.ApiResponse;
import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.common.web.RequestIdFilter;
import com.runshang.ops.identity.management.IdentityAudit;
import com.runshang.ops.identity.security.UserPrincipal;
import jakarta.servlet.http.HttpServletRequest;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.*;
import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.session.FindByIndexNameSessionRepository;
import org.springframework.session.Session;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

/** 仅查询和撤销本人会话；返回单向摘要作为操作标识，绝不把可用于登录的 Session ID 交给前端。 */
@RestController
@RequestMapping("/api/v1/auth/sessions")
public class PersonalSessionController {
    private final FindByIndexNameSessionRepository<? extends Session> sessions;
    private final IdentityAudit audit;
    public PersonalSessionController(FindByIndexNameSessionRepository<? extends Session> sessions, IdentityAudit audit) { this.sessions=sessions; this.audit=audit; }
    public static final String DEVICE_ATTRIBUTE="runshang.device-label";
    public record SessionView(String id,String device,Instant createdAt,Instant lastAccessedAt,Instant expiresAt,boolean current) {}

    @GetMapping
    public ResponseEntity<ApiResponse<List<SessionView>>> list(@AuthenticationPrincipal UserPrincipal user,HttpServletRequest request) {
        String current=request.getSession(false).getId();
        var result=sessions.findByPrincipalName(user.username()).values().stream().filter(s->!s.isExpired())
            .map(s->new SessionView(handle(s.getId()),Objects.toString(s.getAttribute(DEVICE_ATTRIBUTE),"未记录的浏览器"),s.getCreationTime(),s.getLastAccessedTime(),s.getLastAccessedTime().plus(s.getMaxInactiveInterval()),s.getId().equals(current)))
            .sorted(Comparator.comparing(SessionView::current).reversed().thenComparing(SessionView::lastAccessedAt,Comparator.reverseOrder())).toList();
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(ApiResponse.success(result,RequestIdFilter.current(request)));
    }

    @DeleteMapping("/{id}")
    @Transactional
    public ResponseEntity<ApiResponse<Object>> revoke(@AuthenticationPrincipal UserPrincipal user,@PathVariable String id,HttpServletRequest request) {
        // 只在本人的索引内比对摘要，猜到其他账号的摘要也不能撤销；当前会话应使用正式退出流程。
        var target=sessions.findByPrincipalName(user.username()).values().stream().filter(s->handle(s.getId()).equals(id)).findFirst()
            .orElseThrow(()->new ApiException("SESSION_NOT_FOUND","会话不存在或已退出",HttpStatus.NOT_FOUND));
        if(target.getId().equals(request.getSession(false).getId())) throw new ApiException("CURRENT_SESSION","当前设备请使用退出登录",HttpStatus.CONFLICT);
        // Redis 删除失败直接报错，不把失败的撤销显示为成功；审计仅记录撤销数量，不记录凭据或会话标识。
        sessions.deleteById(target.getId());
        audit.record("SESSION_SELF_REVOKE","employee",user.employeeId(),"本人退出其他登录设备",null,Map.of("revoked",1));
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(ApiResponse.success(null,RequestIdFilter.current(request)));
    }
    private static String handle(String value) {
        try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8))); }
        catch(java.security.NoSuchAlgorithmException exception) { throw new IllegalStateException(exception); }
    }
    /** 仅存简短浏览器/系统类别，避免向列表回显任意 User-Agent 文本或指纹细节。 */
    public static String deviceLabel(String raw) {
        String value=Objects.toString(raw,"");
        String browser=value.contains("Edg/")?"Edge":value.contains("Firefox/")?"Firefox":value.contains("Chrome/")?"Chrome":value.contains("Safari/")?"Safari":"浏览器";
        String system=value.contains("Android")?"Android":value.contains("iPhone")||value.contains("iPad")?"iOS":value.contains("Windows")?"Windows":value.contains("Macintosh")?"macOS":value.contains("Linux")?"Linux":"未知系统";
        return browser+" · "+system;
    }
}
