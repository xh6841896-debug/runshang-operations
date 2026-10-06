package com.runshang.ops.identity.auth;

import com.runshang.ops.common.exception.ApiException;
import org.springframework.http.HttpStatus;

/** 登录次数达到阈值后的统一 429 异常，不透露触发的是哪个限流维度。 */
public class LoginRestrictedException extends ApiException {
    public LoginRestrictedException() {
        super(
                "LOGIN_TEMPORARILY_RESTRICTED",
                "登录尝试过于频繁，请稍后重试或联系系统管理员",
                HttpStatus.TOO_MANY_REQUESTS
        );
    }
}
