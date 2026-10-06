package com.runshang.ops.project;

import com.runshang.ops.common.api.ApiResponse;
import com.runshang.ops.common.web.RequestIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.web.bind.annotation.*;

/** 当前项目资源及沟通入口，响应不暴露共享库内其他项目历史。 */
@RestController
@RequestMapping("/api/v1/projects/{project}")
public class ProjectResourceUsageController {
    private final ProjectResourceUsageService service; private final HttpServletRequest request;
    public ProjectResourceUsageController(ProjectResourceUsageService service,HttpServletRequest request) { this.service=service; this.request=request; }
    private ApiResponse<Object> result(Object value) { return ApiResponse.success(value,RequestIdFilter.current(request)); }
    @GetMapping("/resource-usages") public ApiResponse<Object> usages(@PathVariable UUID project,@RequestParam(defaultValue="0") int page) { return result(service.usages(project,page)); }
    @PostMapping("/resource-usages/{id}/review") public ApiResponse<Object> review(@PathVariable UUID project,@PathVariable UUID id,@Valid @RequestBody ProjectResourceUsageService.Review input) { service.review(project,id,input); return result(null); }
    @GetMapping("/communications") public ApiResponse<Object> communications(@PathVariable UUID project,@RequestParam(defaultValue="0") int page) { return result(service.communications(project,page)); }
    @PostMapping("/communications") public ApiResponse<Object> communication(@PathVariable UUID project,@Valid @RequestBody ProjectResourceUsageService.Communication input) { return result(service.communication(project,input)); }
}
