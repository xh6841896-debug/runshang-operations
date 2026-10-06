package com.runshang.ops.identity.auth;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;
import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.common.web.ClientAddress;
import jakarta.servlet.http.Cookie;
import java.time.Duration;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

/** 覆盖一次性消费、过期、跨浏览器与未完成滑动，防止轻量校验退化为前端开关。 */
class SlideVerificationTest {
    StringRedisTemplate redis;
    ValueOperations<String,String> values;
    SlideVerification service;
    MockHttpServletRequest request;
    final String token="00000000-0000-0000-0000-000000000001";
    final String binding="00000000-0000-0000-0000-000000000002";
    @BeforeEach @SuppressWarnings("unchecked") void setup() {
        redis=mock(StringRedisTemplate.class); values=mock(ValueOperations.class);
        when(redis.opsForValue()).thenReturn(values);
        service=new SlideVerification(redis,mock(ClientAddress.class),false);
        request=new MockHttpServletRequest(); request.setCookies(new Cookie("LOGIN_SLIDE",binding));
    }
    @Test void consumesOnlyOnce() {
        when(values.getAndDelete("slide:ticket:"+token)).thenReturn(binding,null);
        service.consume(token,request);
        assertThatThrownBy(()->service.consume(token,request)).isInstanceOf(ApiException.class);
    }
    /** TLS 在代理终止时请求仍为内部 HTTP，生产 Cookie 也必须具有 Secure，且不信任客户端转发头。 */
    @Test void productionBindingCookieStaysSecureBehindHttpProxy() {
        var production=new SlideVerification(redis,mock(ClientAddress.class),true);
        request.addHeader("X-Forwarded-Proto","http");
        var response=new MockHttpServletResponse();
        production.challenge(request,response);
        assertThat(response.getHeader("Set-Cookie")).contains("Secure","HttpOnly","SameSite=Strict");
    }
    @Test void rejectsExpiredTicket() {
        assertThatThrownBy(()->service.consume(token,request)).isInstanceOf(ApiException.class);
    }
    @Test void rejectsOtherBrowser() {
        when(values.getAndDelete("slide:ticket:"+token)).thenReturn(binding);
        request.setCookies();
        assertThatThrownBy(()->service.consume(token,request)).isInstanceOf(ApiException.class);
    }
    @Test void rejectsIncompleteSlideWithoutMintingTicket() {
        when(values.getAndDelete("slide:challenge:"+token)).thenReturn(binding+"|170");
        assertThatThrownBy(()->service.verify(new SlideVerification.Proof(token,99),request,new MockHttpServletResponse())).isInstanceOf(ApiException.class);
        verify(values,never()).set(anyString(),anyString(),any(Duration.class));
    }
    @Test void fixedEndPositionDoesNotPassRandomPuzzle() {
        when(values.getAndDelete("slide:challenge:"+token)).thenReturn(binding+"|170");
        assertThatThrownBy(()->service.verify(new SlideVerification.Proof(token,274),request,new MockHttpServletResponse())).isInstanceOf(ApiException.class);
        verify(values,never()).set(anyString(),anyString(),any(Duration.class));
    }
    @Test void completedSlideMintsShortLivedBoundTicket() {
        when(values.getAndDelete("slide:challenge:"+token)).thenReturn(binding+"|170");
        service.verify(new SlideVerification.Proof(token,172),request,new MockHttpServletResponse());
        verify(values).set(startsWith("slide:ticket:"),eq(binding),eq(Duration.ofSeconds(60)));
    }
}
