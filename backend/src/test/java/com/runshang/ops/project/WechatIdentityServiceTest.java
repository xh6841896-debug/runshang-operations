package com.runshang.ops.project;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.runshang.ops.common.exception.ApiException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import java.time.Duration;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.*;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.redis.core.*;

/** 只隔离微信上游请求，验证浏览器绑定、一次性 state 和身份会话；测试身份不提供生产模拟入口。 */
@ExtendWith(MockitoExtension.class)
class WechatIdentityServiceTest {
    @Mock StringRedisTemplate redis;
    @Mock ValueOperations<String,String> values;
    @Mock HttpServletRequest request;
    @Mock HttpSession session;
    private WechatIdentityService service;
    private final String app="wx1234567890abcdef",token="t".repeat(43);
    @BeforeEach void setup() {
        service=spy(new WechatIdentityService(true,app,"test-secret",new PublicEntryLinks("https://events.example.com"),redis,new ObjectMapper(),request));
        lenient().when(redis.opsForValue()).thenReturn(values);
        lenient().when(request.getSession(true)).thenReturn(session);
        lenient().when(request.getSession(false)).thenReturn(session);
        lenient().when(session.getId()).thenReturn("browser-A");
    }
    @Test void missingCredentialsCannotCreateAnIdentityOrStartAuthorization() {
        var disabled=new WechatIdentityService(true,app,"",new PublicEntryLinks("https://events.example.com"),redis,new ObjectMapper(),request);
        assertThat(disabled.configured()).isFalse();
        assertThatThrownBy(()->disabled.authorize("checkin",token)).isInstanceOf(ApiException.class);
        verifyNoInteractions(redis,request);
    }
    @Test void realWechatRequiresHttpsPublicAddress() {
        var local=new WechatIdentityService(true,app,"test-secret",new PublicEntryLinks("http://127.0.0.1:5173"),redis,new ObjectMapper(),request);
        assertThat(local.configured()).isFalse(); verifyNoInteractions(redis,request);
    }
    @Test void arbitraryReturnAddressCannotEnterOAuthState() {
        assertThatThrownBy(()->service.authorize("https://other.example",token)).isInstanceOf(ApiException.class);
        verifyNoInteractions(redis,request);
    }
    @Test void verifiedCallbackRotatesSessionAndStateCannotBeReplayed() {
        String url=service.authorize("checkin",token),state=url.substring(url.indexOf("&state=")+7,url.indexOf("#wechat_redirect"));
        var saved=ArgumentCaptor.forClass(String.class); verify(values).set(anyString(),saved.capture(),eq(Duration.ofMinutes(5)));
        when(values.getAndDelete(anyString())).thenReturn(saved.getValue(),null);
        doReturn("test-verified-openid").when(service).exchange("wechat-code");
        assertThat(url).contains("scope=snsapi_base").doesNotContain("test-secret");
        assertThat(service.callback(state,"wechat-code")).isEqualTo("https://events.example.com/check-in/"+token);
        verify(request).changeSessionId();
        verify(session).setAttribute("runshang.participant.wechat",new WechatIdentityService.Identity(app,"test-verified-openid"));
        assertThatThrownBy(()->service.callback(state,"wechat-code")).isInstanceOf(ApiException.class);
        verify(service,times(1)).exchange("wechat-code");
    }
    @Test void anotherBrowserCannotConsumeCallbackAsItsIdentity() {
        when(values.getAndDelete(anyString())).thenReturn("{\"session\":\"other-browser\",\"path\":\"/check-in/"+token+"\"}");
        assertThatThrownBy(()->service.callback(token,"wechat-code")).isInstanceOf(ApiException.class);
        verify(service,never()).exchange(anyString()); verify(request,never()).changeSessionId();
    }
    // 授权回调与业务回跳必须同时保留部署目录，防止扫码后离开 /hwpx/。
    @Test void subdirectoryIsKeptForAuthorizationAndVerifiedReturn() {
        var prefixed=spy(new WechatIdentityService(true,app,"test-secret",new PublicEntryLinks("https://h5.vdian.cc/hwpx/"),redis,new ObjectMapper(),request));
        String url=prefixed.authorize("checkin",token), state=url.substring(url.indexOf("&state=")+7,url.indexOf("#wechat_redirect"));
        assertThat(url).contains("redirect_uri=https%3A%2F%2Fh5.vdian.cc%2Fhwpx%2Fapi%2Fv1%2Fpublic%2Fwechat%2Fcallback");
        var saved=ArgumentCaptor.forClass(String.class); verify(values).set(anyString(),saved.capture(),eq(Duration.ofMinutes(5)));
        when(values.getAndDelete(anyString())).thenReturn(saved.getValue());
        doReturn("verified-openid").when(prefixed).exchange("wechat-code");
        assertThat(prefixed.callback(state,"wechat-code")).isEqualTo("https://h5.vdian.cc/hwpx/check-in/"+token);
    }
    @Test void expiredStateCannotCallWechatOrBindSession() {
        when(values.getAndDelete(anyString())).thenReturn(null);
        assertThatThrownBy(()->service.callback(token,"wechat-code")).isInstanceOf(ApiException.class);
        verify(service,never()).exchange(anyString()); verify(session,never()).setAttribute(anyString(),any());
    }
    @Test void oldOfficialAccountIdentityDoesNotAuthenticateNewAccount() {
        when(session.getAttribute("runshang.participant.wechat")).thenReturn(new WechatIdentityService.Identity("wxother-account-id","test-openid"));
        assertThat(service.current()).isNull();
        assertThatThrownBy(()->service.require()).isInstanceOf(ApiException.class);
    }
}
