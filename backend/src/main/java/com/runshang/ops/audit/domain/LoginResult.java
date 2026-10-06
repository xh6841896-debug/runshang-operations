package com.runshang.ops.audit.domain;

/** 登录审计结果，区分普通失败、触发限流、MFA 门禁和主动退出。 */
public enum LoginResult {
    SUCCESS,
    FAILURE,
    THROTTLED,
    MFA_REQUIRED,
    LOGOUT
}
