package com.runshang.ops.project;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.runshang.ops.common.exception.ApiException;
import jakarta.servlet.http.HttpServletRequest;
import java.io.Serializable;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.*;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

/** 只验证参会人的微信账号，不创建 Spring Security 员工身份；OpenID 与密钥始终留在服务端。 */
@Service
public class WechatIdentityService {
    private static final String IDENTITY="runshang.participant.wechat";
    public record Identity(String appId,String openId) implements Serializable {}
    private final boolean enabled;
    private final String appId,secret;
    private final PublicEntryLinks links;
    private final StringRedisTemplate redis;
    private final ObjectMapper mapper;
    private final HttpServletRequest request;
    private final HttpClient client=HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).followRedirects(HttpClient.Redirect.NEVER).build();
    public WechatIdentityService(@Value("${app.registration.wechat.enabled:false}") boolean enabled,
        @Value("${app.registration.wechat.app-id:}") String appId,@Value("${app.registration.wechat.app-secret:}") String secret,
        PublicEntryLinks links,StringRedisTemplate redis,ObjectMapper mapper,HttpServletRequest request) {
        this.enabled=enabled; this.appId=appId; this.secret=secret; this.links=links; this.redis=redis; this.mapper=mapper; this.request=request;
    }
    public boolean enabled() { return enabled; }
    public boolean configured() {
        if (!enabled || !appId.matches("wx[a-zA-Z0-9]{16}") || secret.isBlank()) return false;
        try { return links.base().startsWith("https://"); } catch (ApiException exception) { return false; }
    }
    public Identity current() {
        var session=request.getSession(false);
        if (!configured() || session==null) return null;
        var value=session.getAttribute(IDENTITY);
        return value instanceof Identity identity && appId.equals(identity.appId())?identity:null;
    }
    public Identity require() {
        if (!configured()) throw new ApiException("WECHAT_NOT_CONFIGURED","微信绑定尚未开通",HttpStatus.CONFLICT);
        var identity=current();
        if (identity==null) throw new ApiException("WECHAT_REQUIRED","请使用微信重新扫码",HttpStatus.UNAUTHORIZED);
        return identity;
    }
    public String authorize(String kind,String token) {
        if (!configured()) throw new ApiException("WECHAT_NOT_CONFIGURED","微信绑定尚未开通",HttpStatus.CONFLICT);
        if (!token.matches("[A-Za-z0-9_-]{43}")) throw new ApiException("WECHAT_ENTRY","入口无效",HttpStatus.NOT_FOUND);
        String path=switch(kind) { case "registration" -> "/registration/"; case "binding" -> "/participant/"; case "checkin" -> "/check-in/"; default -> throw new ApiException("WECHAT_ENTRY","入口无效",HttpStatus.BAD_REQUEST); };
        var session=request.getSession(true); session.removeAttribute(IDENTITY);
        String state=links.token();
        // state 在 Redis 中绑定发起浏览器及白名单路径；回调只消费一次，不能携带任意外部回跳地址。
        try { redis.opsForValue().set("participant:oauth:"+RegistrationThrottle.digest(state),mapper.writeValueAsString(Map.of(
            "session",RegistrationThrottle.digest(session.getId()),"path",path+token)),Duration.ofMinutes(5)); }
        catch (Exception exception) { throw new ApiException("WECHAT_UNAVAILABLE","微信识别暂不可用，请稍后重试",HttpStatus.SERVICE_UNAVAILABLE); }
        return "https://open.weixin.qq.com/connect/oauth2/authorize?appid="+encode(appId)+"&redirect_uri="+encode(links.base()+"/api/v1/public/wechat/callback")
            +"&response_type=code&scope=snsapi_base&state="+state+"#wechat_redirect";
    }
    public String callback(String state,String code) {
        requireConfiguration();
        var session=request.getSession(false);
        if (session==null || state==null || !state.matches("[A-Za-z0-9_-]{43}") || code==null || !code.matches("[A-Za-z0-9_-]{1,256}")) fail();
        try {
            String saved=redis.opsForValue().getAndDelete("participant:oauth:"+RegistrationThrottle.digest(state));
            if (saved==null) fail();
            var context=mapper.readTree(saved);
            if (!RegistrationThrottle.digest(session.getId()).equals(context.path("session").asText())) fail();
            String path=context.path("path").asText();
            if (!path.matches("/(registration|participant|check-in)/[A-Za-z0-9_-]{43}")) fail();
            String openId=exchange(code);
            request.changeSessionId(); session.setAttribute(IDENTITY,new Identity(appId,openId));
            return links.base()+path;
        } catch (ApiException exception) { throw exception; }
        catch (Exception exception) { throw new ApiException("WECHAT_UNAVAILABLE","微信识别暂不可用，请重新扫码",HttpStatus.SERVICE_UNAVAILABLE); }
    }
    String exchange(String code) {
        // 上游固定为微信 HTTPS API；不保存 access_token、不记录包含 AppSecret 的 URL 或上游响应。
        var uri=URI.create("https://api.weixin.qq.com/sns/oauth2/access_token?appid="+encode(appId)+"&secret="+encode(secret)+"&code="+encode(code)+"&grant_type=authorization_code");
        try {
            var response=client.send(HttpRequest.newBuilder(uri).timeout(Duration.ofSeconds(10)).GET().build(),HttpResponse.BodyHandlers.ofInputStream());
            try (var body=response.body()) {
                byte[] bytes=body.readNBytes(8193); if (response.statusCode()!=200 || bytes.length>8192) fail();
                var data=mapper.readTree(bytes); String openId=data.path("openid").asText();
                if (data.path("errcode").asInt()!=0 || !openId.matches("[A-Za-z0-9_-]{1,128}") || data.path("access_token").asText().isBlank()) fail();
                return openId;
            }
        } catch (InterruptedException exception) { Thread.currentThread().interrupt(); throw new ApiException("WECHAT_UNAVAILABLE","微信识别暂不可用，请重新扫码",HttpStatus.SERVICE_UNAVAILABLE); }
        catch (ApiException exception) { throw exception; }
        catch (Exception exception) { throw new ApiException("WECHAT_UNAVAILABLE","微信识别暂不可用，请重新扫码",HttpStatus.SERVICE_UNAVAILABLE); }
    }
    private void requireConfiguration() { if (!configured()) throw new ApiException("WECHAT_NOT_CONFIGURED","微信绑定尚未开通",HttpStatus.CONFLICT); }
    private void fail() { throw new ApiException("WECHAT_AUTH_FAILED","微信识别失败，请重新扫码",HttpStatus.UNAUTHORIZED); }
    private String encode(String value) { return URLEncoder.encode(value,StandardCharsets.UTF_8); }
}
