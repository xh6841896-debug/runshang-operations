package com.runshang.ops.project;

import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.common.web.ClientAddress;
import jakarta.servlet.http.HttpServletRequest;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

/** 匿名报名按可信来源地址及入口分别限流；Redis 不可用时不能绕过限流写入名单。 */
@Component
public class RegistrationThrottle {
    private static final DefaultRedisScript<Long> COUNT = new DefaultRedisScript<>("""
        local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],120) end; return n
        """,Long.class);
    private final StringRedisTemplate redis;
    private final ClientAddress address;
    private final int sourceLimit,linkLimit;
    public RegistrationThrottle(StringRedisTemplate redis,ClientAddress address,
            @Value("${app.registration.source-limit:600}") int sourceLimit,
            @Value("${app.registration.link-limit:3000}") int linkLimit) {
        this.redis=redis; this.address=address; this.sourceLimit=sourceLimit; this.linkLimit=linkLimit;
        if (sourceLimit<1 || linkLimit<1) throw new IllegalArgumentException("报名限流额度必须大于零");
    }
    public void check(HttpServletRequest request,String token,boolean submitting) {
        checkRegistration(request,token,submitting?"submit":"read",submitting?sourceLimit:1200,submitting?linkLimit:6000);
    }
    public void checkReceipt(HttpServletRequest request,String token) {
        // 报名高峰触发写限流时，已提交用户仍有单独的回执查验额度。
        checkRegistration(request,token,"receipt",1200,6000);
    }
    private void checkRegistration(HttpServletRequest request,String token,String operation,int sourceLimit,int linkLimit) {
        if (!token.matches("[A-Za-z0-9_-]{43}")) throw new ApiException("REGISTRATION_UNAVAILABLE","报名链接无效或已停用",HttpStatus.NOT_FOUND);
        long now=System.currentTimeMillis();
        if (!within(operation+":ip:"+digest(address.from(request)),sourceLimit,now)
            || !within(operation+":link:"+digest(token),linkLimit,now))
            throw new Limited(60-(int)(now%60000)/1000);
    }
    static final class Limited extends ApiException {
        final int retryAfter;
        Limited(int retryAfter) {
            super("REGISTRATION_LIMITED","报名较集中，请等待 "+retryAfter+" 秒后重试，当前资料已保留",HttpStatus.TOO_MANY_REQUESTS);
            this.retryAfter=retryAfter;
        }
    }
    /** 现场多人共用 Wi-Fi 时不能套用报名的低 IP 配额；同时按已验证微信限制单人重复请求。 */
    public void checkParticipant(HttpServletRequest request,String token,boolean submitting,WechatIdentityService.Identity identity) {
        if (!token.matches("[A-Za-z0-9_-]{43}")) throw new ApiException("PARTICIPANT_UNAVAILABLE","入口无效或已停用",HttpStatus.NOT_FOUND);
        String operation="participant:"+(submitting?"submit":"read");
        count(operation+":ip:"+digest(address.from(request)),submitting?600:1200);
        count(operation+":link:"+digest(token),submitting?3000:6000);
        if (identity!=null) count(operation+":identity:"+digest(identity.appId()+"\0"+identity.openId()),submitting?12:120);
    }
    /** 问卷现场多人共用 Wi-Fi，沿用现场入口配额，不套用低频报名的每 IP 十次限制。 */
    public void checkSurvey(HttpServletRequest request,String token,boolean submitting) {
        if(!token.matches("[A-Za-z0-9_-]{43}"))throw new ApiException("SURVEY_UNAVAILABLE","问卷未发布、已停收或暂不可用",HttpStatus.NOT_FOUND);
        String operation="survey:"+(submitting?"submit":"read");
        count(operation+":ip:"+digest(address.from(request)),submitting?600:1200);
        count(operation+":link:"+digest(token),submitting?3000:6000);
    }
    private void count(String subject,int limit) {
        if (!within(subject,limit,System.currentTimeMillis())) throw new ApiException("REGISTRATION_LIMITED","操作频繁，请稍后再试",HttpStatus.TOO_MANY_REQUESTS);
    }
    private boolean within(String subject,int limit,long now) {
        Long count=redis.execute(COUNT,List.of("registration:"+subject+":"+now/60000));
        return count!=null && count<=limit;
    }
    /** Redis 键及提交摘要不保留手机号、网址令牌或 IP 明文。 */
    static String digest(String text) {
        try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(text.getBytes(StandardCharsets.UTF_8))); }
        catch (NoSuchAlgorithmException exception) { throw new IllegalStateException("SHA-256 不可用",exception); }
    }
}
