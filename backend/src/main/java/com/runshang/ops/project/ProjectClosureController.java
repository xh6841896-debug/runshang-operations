package com.runshang.ops.project;

import com.runshang.ops.common.api.ApiResponse;
import com.runshang.ops.common.web.RequestIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.web.bind.annotation.*;

/** 关闭预检与确认分开，提交接口仍在事务内重新授权并重新计算风险。 */
@RestController
@RequestMapping("/api/v1/projects/{project}/closure")
public class ProjectClosureController {
    private final ProjectClosureService service;
    private final HttpServletRequest request;
    public ProjectClosureController(ProjectClosureService service,HttpServletRequest request) { this.service=service; this.request=request; }
    @GetMapping public ApiResponse<Object> overview(@PathVariable UUID project) { return ApiResponse.success(service.overview(project),RequestIdFilter.current(request)); }
    @PostMapping public ApiResponse<Object> transition(@PathVariable UUID project,@Valid @RequestBody ProjectClosureService.Input input) { service.transition(project,input); return ApiResponse.success(null,RequestIdFilter.current(request)); }
}
