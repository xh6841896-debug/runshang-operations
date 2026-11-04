package com.runshang.ops.project;

import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.common.web.ClientAddress;
import jakarta.servlet.http.HttpServletRequest;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.List;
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
    public RegistrationThrottle(StringRedisTemplate redis,ClientAddress address) { this.redis=redis; this.address=address; }
    public void check(HttpServletRequest request,String token,boolean submitting) {
        if (!token.matches("[A-Za-z0-9_-]{43}")) throw new ApiException("REGISTRATION_UNAVAILABLE","报名链接无效或已停用",HttpStatus.NOT_FOUND);
        String operation=submitting?"submit":"read";
        count(operation+":ip:"+digest(address.from(request)),submitting?10:120);
        count(operation+":link:"+digest(token),submitting?180:2000);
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
        Long count=redis.execute(COUNT,List.of("registration:"+subject+":"+System.currentTimeMillis()/60000));
        if (count==null || count>limit) throw new ApiException("REGISTRATION_LIMITED","操作频繁，请稍后再试",HttpStatus.TOO_MANY_REQUESTS);
    }
    /** Redis 键及提交摘要不保留手机号、网址令牌或 IP 明文。 */
    static String digest(String text) {
        try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(text.getBytes(StandardCharsets.UTF_8))); }
        catch (NoSuchAlgorithmException exception) { throw new IllegalStateException("SHA-256 不可用",exception); }
    }
}
