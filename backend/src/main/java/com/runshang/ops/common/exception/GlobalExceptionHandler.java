package com.runshang.ops.common.exception;

import com.runshang.ops.common.api.ApiResponse;
import com.runshang.ops.common.web.RequestIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.ConstraintViolationException;
import java.util.LinkedHashMap;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
/** 将校验、业务及意外异常统一转换为 ApiResponse，避免向客户端泄露堆栈。 */
public class GlobalExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    /** MFA 注册资料仅通过不缓存的错误响应交给已完成密码验证的当前浏览器。 */
    @ExceptionHandler(com.runshang.ops.identity.mfa.MfaChallengeException.class)
    ResponseEntity<ApiResponse<Object>> handleMfa(com.runshang.ops.identity.mfa.MfaChallengeException exception, HttpServletRequest request) {
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED).header("Cache-Control", "no-store")
                .body(ApiResponse.failure("MFA_REQUIRED", exception.getMessage(), exception.challenge(), RequestIdFilter.current(request)));
    }

    /** 方法级授权失败保持 403，不能被通用异常处理转换成 500。 */
    @ExceptionHandler(org.springframework.security.access.AccessDeniedException.class)
    ResponseEntity<ApiResponse<Void>> handleDenied(HttpServletRequest request) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN).body(ApiResponse.failure("ACCESS_DENIED", "当前账号无权执行此操作", null, RequestIdFilter.current(request)));
    }

    /** 唯一性约束及参数格式异常只返回可操作提示，避免 SQL 参数包含密码哈希等资料进入日志。 */
    @ExceptionHandler(org.springframework.dao.DataIntegrityViolationException.class)
    ResponseEntity<ApiResponse<Void>> handleConflict(HttpServletRequest request) {
        return ResponseEntity.status(HttpStatus.CONFLICT).body(ApiResponse.failure("RECORD_CONFLICT", "账号、类型或模板编码已存在，或记录仍有关联，请刷新检查", null, RequestIdFilter.current(request)));
    }

    @ExceptionHandler({org.springframework.http.converter.HttpMessageNotReadableException.class,
            org.springframework.web.method.annotation.MethodArgumentTypeMismatchException.class})
    ResponseEntity<ApiResponse<Void>> handleMalformed(HttpServletRequest request) {
        return ResponseEntity.badRequest().body(ApiResponse.failure("INVALID_REQUEST", "请求格式不正确", null, RequestIdFilter.current(request)));
    }

    /** 已知业务异常保留其预先定义的错误码与状态。 */
    @ExceptionHandler(org.springframework.web.multipart.MaxUploadSizeExceededException.class)
    ResponseEntity<ApiResponse<Void>> handleUploadSize(HttpServletRequest request) {
        return ResponseEntity.status(HttpStatus.PAYLOAD_TOO_LARGE).body(ApiResponse.failure("FILE_TOO_LARGE", "上传文件超过请求大小限制", null, RequestIdFilter.current(request)));
    }

    /** 文件解析错误不打印用户文件内容和临时路径，返回可重试的输入错误。 */
    @ExceptionHandler(org.springframework.web.multipart.MultipartException.class)
    ResponseEntity<ApiResponse<Void>> handleMultipart(HttpServletRequest request) {
        return ResponseEntity.badRequest().body(ApiResponse.failure("INVALID_UPLOAD", "文件上传格式不正确，请重新选择文件", null, RequestIdFilter.current(request)));
    }

    /** 已知业务异常保留其预先定义的错误码与状态。 */
    @ExceptionHandler(ApiException.class)
    ResponseEntity<ApiResponse<Void>> handleApiException(ApiException exception, HttpServletRequest request) {
        return ResponseEntity.status(exception.status())
                .body(ApiResponse.failure(
                        exception.code(),
                        exception.getMessage(),
                        null,
                        RequestIdFilter.current(request)
                ));
    }

    /** 请求体校验失败时按字段返回第一条错误，便于前端定位控件。 */
    @ExceptionHandler(MethodArgumentNotValidException.class)
    ResponseEntity<ApiResponse<Map<String, String>>> handleValidation(
            MethodArgumentNotValidException exception,
            HttpServletRequest request
    ) {
        Map<String, String> fields = new LinkedHashMap<>();
        exception.getBindingResult().getFieldErrors()
                .forEach(error -> fields.putIfAbsent(error.getField(), error.getDefaultMessage()));
        return ResponseEntity.badRequest().body(ApiResponse.failure(
                "VALIDATION_FAILED",
                "请检查输入内容",
                fields,
                RequestIdFilter.current(request)
        ));
    }

    /** 路径、查询参数等非请求体校验失败时返回通用提示。 */
    @ExceptionHandler(ConstraintViolationException.class)
    ResponseEntity<ApiResponse<Void>> handleConstraint(
            ConstraintViolationException exception,
            HttpServletRequest request
    ) {
        return ResponseEntity.badRequest().body(ApiResponse.failure(
                "VALIDATION_FAILED",
                "请求参数不符合要求",
                null,
                RequestIdFilter.current(request)
        ));
    }

    /** 未预期异常完整记录在服务端，但响应只暴露通用消息和请求编号。 */
    @ExceptionHandler(Exception.class)
    ResponseEntity<ApiResponse<Void>> handleUnexpected(Exception exception, HttpServletRequest request) {
        log.error("Unhandled API error", exception);
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(ApiResponse.failure(
                "INTERNAL_ERROR",
                "系统暂时无法处理该请求，请稍后重试",
                null,
                RequestIdFilter.current(request)
        ));
    }
}
