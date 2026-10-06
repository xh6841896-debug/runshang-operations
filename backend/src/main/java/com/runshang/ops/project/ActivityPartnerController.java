package com.runshang.ops.project;

import com.runshang.ops.common.api.ApiResponse;
import com.runshang.ops.common.web.RequestIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.web.bind.annotation.*;

/** 活动组织单位接口沿用项目模块权限，单位联系人由资源快照提供。 */
@RestController
@RequestMapping("/api/v1/projects/{project}/activities/{activity}/partners")
public class ActivityPartnerController {
    private final ActivityPartnerService service; private final HttpServletRequest request;
    public ActivityPartnerController(ActivityPartnerService service,HttpServletRequest request) { this.service=service; this.request=request; }
    @GetMapping public ApiResponse<Object> list(@PathVariable UUID project,@PathVariable UUID activity) { return ApiResponse.success(service.list(project,activity),RequestIdFilter.current(request)); }
    @PostMapping public ApiResponse<Object> create(@PathVariable UUID project,@PathVariable UUID activity,@Valid @RequestBody ActivityPartnerService.Input input) { return ApiResponse.success(service.save(project,activity,null,input),RequestIdFilter.current(request)); }
    @PutMapping("/{id}") public ApiResponse<Object> save(@PathVariable UUID project,@PathVariable UUID activity,@PathVariable UUID id,@Valid @RequestBody ActivityPartnerService.Input input) { return ApiResponse.success(service.save(project,activity,id,input),RequestIdFilter.current(request)); }
}
