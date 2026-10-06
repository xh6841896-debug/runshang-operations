package com.runshang.ops.identity.auth;

import com.runshang.ops.common.api.ApiResponse;
import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.common.web.ClientAddress;
import com.runshang.ops.common.web.RequestIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.Duration;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.web.bind.annotation.*;

/** 轻量滑动交互校验：短时、浏览器绑定、单次使用；不能替代密码认证与业务授权。 */
@RestController
@RequestMapping("/api/v1/auth/slide")
public class SlideVerification {
    private final StringRedisTemplate redis;
    private final ClientAddress address;
    private final boolean secureCookie;
    public SlideVerification(StringRedisTemplate redis, ClientAddress address,
            @Value("${server.servlet.session.cookie.secure:true}") boolean secureCookie) {
        this.redis = redis; this.address = address; this.secureCookie = secureCookie;
    }
    public record Challenge(String id, String background, String piece, int top) {}
    public record Proof(@NotBlank @Size(max=36) String id, int position) {}
    public record Ticket(String ticket) {}

    @GetMapping
    public ApiResponse<Challenge> challenge(HttpServletRequest request, HttpServletResponse response) {
        // 固定时间桶自动过期，匿名挑战不创建登录会话，也不能无限申请 Redis 记录。
        String rate = "slide:rate:" + address.from(request) + ":" + System.currentTimeMillis() / 60000;
        Long count = redis.opsForValue().increment(rate);
        redis.expire(rate, Duration.ofMinutes(2));
        if (count != null && count > 30) throw new ApiException("SLIDE_LIMITED", "操作频繁，请稍后再试", HttpStatus.TOO_MANY_REQUESTS);
        String binding = cookie(request);
        if (binding.isEmpty()) binding = UUID.randomUUID().toString();
        response.addHeader("Set-Cookie", ResponseCookie.from("LOGIN_SLIDE", binding).httpOnly(true)
                // 生产 HTTPS 由代理终止，安全标记依赖受控部署配置，不能由可伪造转发头或内部 HTTP 改变。
                .secure(secureCookie).sameSite("Strict").path("/api/v1/auth").maxAge(Duration.ofMinutes(10)).build().toString());
        String id = UUID.randomUUID().toString();
        var puzzle = LoginPuzzle.create();
        redis.opsForValue().set("slide:challenge:" + id, binding + "|" + puzzle.target(), Duration.ofMinutes(2));
        response.setHeader("Cache-Control", "no-store");
        return ApiResponse.success(new Challenge(id, puzzle.background(), puzzle.piece(), puzzle.top()), RequestIdFilter.current(request));
    }

    @PostMapping
    public ApiResponse<Ticket> verify(@Valid @RequestBody Proof body, HttpServletRequest request, HttpServletResponse response) {
        String expected = redis.opsForValue().getAndDelete("slide:challenge:" + body.id());
        // 一张图只允许提交一次；范围和容差由服务端决定，客户端不接收答案数值。
        if (expected == null) invalid();
        String[] state = expected.split("\\|", -1);
        if (state.length != 2 || !state[0].equals(cookie(request)) || body.position() < 0 || body.position() > 274
                || Math.abs(body.position() - Integer.parseInt(state[1])) > 3) invalid();
        String ticket = UUID.randomUUID().toString();
        redis.opsForValue().set("slide:ticket:" + ticket, state[0], Duration.ofSeconds(60));
        response.setHeader("Cache-Control", "no-store");
        return ApiResponse.success(new Ticket(ticket), RequestIdFilter.current(request));
    }

    /** 凭证在密码校验前原子消费；登录失败也必须重新滑动，禁止重放。 */
    public void consume(String ticket, HttpServletRequest request) {
        if (ticket == null || ticket.length() != 36) invalid();
        String expected = redis.opsForValue().getAndDelete("slide:ticket:" + ticket);
        if (expected == null || !expected.equals(cookie(request))) invalid();
    }
    private String cookie(HttpServletRequest request) {
        if (request.getCookies() != null) for (var cookie : request.getCookies())
            if ("LOGIN_SLIDE".equals(cookie.getName()) && cookie.getValue().matches("[a-f0-9-]{36}")) return cookie.getValue();
        return "";
    }
    private void invalid() { throw new ApiException("SLIDE_INVALID", "拼图未对齐或已过期，请重试", HttpStatus.BAD_REQUEST); }
}
