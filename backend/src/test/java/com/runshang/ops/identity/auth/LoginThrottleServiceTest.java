package com.runshang.ops.identity.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.runshang.ops.identity.config.SecurityProperties;
import java.time.Duration;
import java.util.List;
import static org.mockito.ArgumentMatchers.*;
import org.springframework.data.redis.core.script.RedisScript;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;

/** 用 Redis 模拟对象验证登录限流阈值、提示内容和过期窗口。 */
class LoginThrottleServiceTest {

    private StringRedisTemplate redis;
    private ValueOperations<String, String> values;
    private LoginThrottleService service;

    @BeforeEach
    @SuppressWarnings("unchecked")
    void setUp() {
        redis = mock(StringRedisTemplate.class);
        values = mock(ValueOperations.class);
        when(redis.opsForValue()).thenReturn(values);
        service = new LoginThrottleService(
                redis,
                new SecurityProperties(
                        List.of("http://127.0.0.1:5173"),
                        List.of(),
                        new SecurityProperties.Login(5, 20, Duration.ofMinutes(15)),
                        new SecurityProperties.Mfa(true)
                )
        );
    }

    /** 达到阈值后拒绝登录，同时异常消息不能回显内部账号。 */
    @Test
    void blocksAtConfiguredThresholdWithoutExposingTheIdentifier() {
        when(values.get(anyString())).thenReturn("5");

        assertThatThrownBy(() -> service.assertAllowed("some-user", "127.0.0.1"))
                .isInstanceOf(LoginRestrictedException.class)
                .hasMessageNotContaining("some-user");
    }

    /** 两个维度的首次失败都要建立 15 分钟自动过期窗口。 */
    @Test
    void startsAWindowOnFirstFailure() {
        when(redis.execute(any(RedisScript.class), anyList(), eq("900"))).thenReturn(1L);

        boolean restricted = service.recordFailure("employee", "127.0.0.1");

        assertThat(restricted).isFalse();
        verify(redis, times(2)).execute(any(RedisScript.class), anyList(), eq("900"));
    }
}
