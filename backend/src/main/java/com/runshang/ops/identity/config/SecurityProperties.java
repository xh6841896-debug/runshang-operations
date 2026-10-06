package com.runshang.ops.identity.config;

import java.time.Duration;
import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties("app.security")
/** 从 application.yml 绑定的安全参数，避免将限流、代理和 MFA 策略散落在代码中。 */
public record SecurityProperties(
        List<String> allowedOrigins,
        List<String> trustedProxies,
        Login login,
        Mfa mfa
) {
    /** 登录限流：账号+地址阈值、账号全局阈值及封禁时长。 */
    public record Login(int maxAttempts, int accountMaxAttempts, Duration blockDuration) {
    }

    /** 历史配置兼容字段；当前认证流程不读取此开关，所有角色均不再要求 MFA。 */
    public record Mfa(boolean enforcementEnabled) {
    }
}
