package com.runshang.ops.common.web;

import com.runshang.ops.common.api.ApiResponse;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Instant;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.beans.factory.annotation.Value;

@RestController
@RequestMapping("/api/v1/system")
/** 提供给登录后工作台的轻量服务存活检查。 */
public class HealthController {
    @Value("${APP_BUILD_REVISION:unknown}") private String revision;

    /** 登录员工仅能读取发布标识，网关继续封闭运维健康检查和基础设施详情。 */
    @GetMapping("/version")
    public ApiResponse<Map<String,String>> version(HttpServletRequest request) {
        return ApiResponse.success(Map.of("revision",revision), RequestIdFilter.current(request));
    }

    /** 返回应用自身状态；基础设施深度健康信息不对普通用户暴露。 */
    @GetMapping("/health")
    public ApiResponse<Map<String, Object>> health(HttpServletRequest request) {
        return ApiResponse.success(
                Map.of("status", "UP", "service", "runshang-project-operations", "time", Instant.now(), "revision", revision),
                RequestIdFilter.current(request)
        );
    }
}
