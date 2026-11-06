package com.runshang.ops.project;

import static com.runshang.ops.project.ProjectRequests.*;
import com.runshang.ops.common.api.ApiResponse;
import com.runshang.ops.common.web.RequestIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.web.bind.annotation.*;

/** 项目路由只接收白名单 DTO，服务端授权和 CSRF 不依赖前端按钮是否可见。 */
@RestController
@RequestMapping("/api/v1/projects")
public class ProjectController {
    private final ProjectService service;
    private final ResourceService resources;
    private final HttpServletRequest request;
    public ProjectController(ProjectService service,ResourceService resources,HttpServletRequest request) { this.service=service; this.resources=resources; this.request=request; }
    private ApiResponse<Object> result(Object data) { return ApiResponse.success(data,RequestIdFilter.current(request)); }
    @GetMapping public ApiResponse<Object> list(@RequestParam(defaultValue="") String search,@RequestParam(required=false) UUID typeId,@RequestParam(defaultValue="0") int page) { return result(service.list(search,typeId,page)); }
    @GetMapping("/catalog") public ApiResponse<Object> catalog() { return result(service.catalog()); }
    @GetMapping("/options") public ApiResponse<Object> options(@RequestParam(required=false) UUID projectId) { return result(service.options(projectId)); }
    @GetMapping("/{id}") public ApiResponse<Object> detail(@PathVariable UUID id) { return result(service.detail(id)); }
    @GetMapping("/{id}/resource-options") public ApiResponse<Object> resourceOptions(@PathVariable UUID id,@RequestParam ResourceService.Kind kind,@RequestParam(defaultValue="") String search,@RequestParam(defaultValue="0") int page) { return result(resources.projectOptions(id,kind,search,page)); }
    @PostMapping public ApiResponse<Object> create(@Valid @RequestBody CreateInput input) { return result(service.create(input)); }
    @PutMapping("/{id}") public ApiResponse<Object> update(@PathVariable UUID id,@Valid @RequestBody UpdateInput input) { service.update(id,input); return result(null); }
    @PostMapping("/{id}/members") public ApiResponse<Object> member(@PathVariable UUID id,@Valid @RequestBody MemberInput input) { service.saveMember(id,input); return result(null); }
    @PostMapping("/{id}/members/batch") public ApiResponse<Object> members(@PathVariable UUID id,@Valid @RequestBody MembersInput input) { service.saveMembers(id,input); return result(null); }
    @GetMapping("/{id}/members/{employeeId}/handover") public ApiResponse<Object> handover(@PathVariable UUID id,@PathVariable UUID employeeId) { return result(service.handoverPreview(id,employeeId)); }
    @PostMapping("/{id}/members/{employeeId}/remove") public ApiResponse<Object> remove(@PathVariable UUID id,@PathVariable UUID employeeId,@Valid @RequestBody MemberRemovalInput input) { service.removeMember(id,employeeId,input); return result(null); }
    @GetMapping("/{id}/audit") public ApiResponse<Object> logs(@PathVariable UUID id,@RequestParam(defaultValue="0") int page) { return result(service.logs(id,page)); }
}
