package com.runshang.ops.project;

import com.runshang.ops.common.api.ApiResponse;
import com.runshang.ops.common.web.RequestIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.web.bind.annotation.*;

/** 清单接口只传递元数据；文件上传与下载必须经过独立的安全处理流程。 */
@RestController
@RequestMapping("/api/v1")
public class ProjectMaterialController {
    private final ProjectMaterialService service;
    private final HttpServletRequest request;
    public ProjectMaterialController(ProjectMaterialService service,HttpServletRequest request) { this.service=service; this.request=request; }
    private ApiResponse<Object> result(Object data) { return ApiResponse.success(data,RequestIdFilter.current(request)); }
    @GetMapping("/material-categories") public ApiResponse<Object> categories() { return result(service.categories()); }
    @PostMapping("/material-categories") public ApiResponse<Object> createCategory(@Valid @RequestBody MaterialRequests.Category input) { return result(service.category(null,input)); }
    @PutMapping("/material-categories/{id}") public ApiResponse<Object> category(@PathVariable UUID id,@Valid @RequestBody MaterialRequests.Category input) { return result(service.category(id,input)); }
    @GetMapping("/projects/{project}/materials") public ApiResponse<Object> list(@PathVariable UUID project,@RequestParam(defaultValue="0") int page,@RequestParam(required=false) UUID customModuleId,@RequestParam(required=false) UUID activityId) { return result(service.list(project,page,customModuleId,activityId)); }
    @PostMapping("/projects/{project}/materials") public ApiResponse<Object> create(@PathVariable UUID project,@Valid @RequestBody MaterialRequests.Item input) { return result(service.save(project,null,input)); }
    @PutMapping("/projects/{project}/materials/{id}") public ApiResponse<Object> save(@PathVariable UUID project,@PathVariable UUID id,@Valid @RequestBody MaterialRequests.Item input) { return result(service.save(project,id,input)); }
    @PostMapping("/projects/{project}/materials/{id}/exemption") public ApiResponse<Object> exempt(@PathVariable UUID project,@PathVariable UUID id,@RequestParam boolean enabled,@Valid @RequestBody ProjectRequests.RevisionInput input) { service.exemption(project,id,enabled,input); return result(null); }
}
