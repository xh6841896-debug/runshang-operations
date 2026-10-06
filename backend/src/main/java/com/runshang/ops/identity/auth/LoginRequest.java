package com.runshang.ops.identity.auth;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** 登录请求；滑动凭证只允许使用一次；长度上限在进入密码校验前阻止异常大输入消耗资源。 */
public record LoginRequest(
        @NotBlank(message = "请输入内部账号")
        @Size(max = 128, message = "账号长度不能超过 128 个字符")
        String username,
        @NotBlank(message = "请输入密码")
        @Size(max = 256, message = "密码长度不符合要求")
        String password,
        boolean rememberMe,
        @NotBlank @Size(max = 36) String verificationTicket
) {
}
