package com.runshang.ops.common.exception;

import org.springframework.http.HttpStatus;
import java.util.Map;

/** 业务层可主动抛出的接口异常，同时携带稳定错误码和 HTTP 状态。 */
public class ApiException extends RuntimeException {

    private final String code;
    private final HttpStatus status;
    private final Map<String, String> fields;

    public ApiException(String code, String message, HttpStatus status) {
        this(code, message, status, Map.of());
    }

    /** 业务校验可以显式指出字段；只返回预先定义的提示，禁止携带密码或用户提交值。 */
    public ApiException(String code, String message, HttpStatus status, Map<String, String> fields) {
        super(message);
        this.code = code;
        this.status = status;
        this.fields = Map.copyOf(fields);
    }

    public Map<String, String> fields() { return fields; }

    public String code() {
        return code;
    }

    public HttpStatus status() {
        return status;
    }
}
