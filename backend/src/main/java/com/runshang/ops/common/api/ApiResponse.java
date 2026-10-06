package com.runshang.ops.common.api;

import java.time.Instant;

/**
 * 所有 REST 接口使用的统一响应格式。
 * requestId 可将用户看到的错误与同一次请求的服务端日志关联起来。
 */
public record ApiResponse<T>(
        String code,
        String message,
        T data,
        Instant timestamp,
        String requestId
) {
    /** 构造成功响应，业务结果放在 data 中。 */
    public static <T> ApiResponse<T> success(T data, String requestId) {
        return new ApiResponse<>("OK", "操作成功", data, Instant.now(), requestId);
    }

    /** 构造失败响应；data 可按需携带字段级校验详情。 */
    public static <T> ApiResponse<T> failure(String code, String message, T data, String requestId) {
        return new ApiResponse<>(code, message, data, Instant.now(), requestId);
    }
}
