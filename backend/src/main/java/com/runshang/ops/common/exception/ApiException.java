package com.runshang.ops.common.exception;

import org.springframework.http.HttpStatus;

/** 业务层可主动抛出的接口异常，同时携带稳定错误码和 HTTP 状态。 */
public class ApiException extends RuntimeException {

    private final String code;
    private final HttpStatus status;

    public ApiException(String code, String message, HttpStatus status) {
        super(message);
        this.code = code;
        this.status = status;
    }

    public String code() {
        return code;
    }

    public HttpStatus status() {
        return status;
    }
}
