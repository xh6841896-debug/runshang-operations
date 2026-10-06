package com.runshang.ops.identity.auth;

/** 前端提交写请求时所需的 CSRF 令牌及对应头名称。 */
public record CsrfView(String headerName, String parameterName, String token) {
}
