package com.runshang.ops.identity.management;

import static com.runshang.ops.identity.management.IdentityRequests.*;
import com.runshang.ops.common.api.ApiResponse;
import com.runshang.ops.common.web.RequestIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.web.bind.annotation.*;

/** 管理 API 的路由适配层；权限在安全链和应用服务双重校验，写请求仍要求 CSRF。 */
@RestController
@RequestMapping("/api/v1/admin/identity")
public class IdentityManagementController {
    private final IdentityManagementService service;
    private final HttpServletRequest request;
    public IdentityManagementController(IdentityManagementService service, HttpServletRequest request) { this.service = service; this.request = request; }
    private ApiResponse<Object> result(Object data) { return ApiResponse.success(data, RequestIdFilter.current(request)); }
    @GetMapping public ApiResponse<Object> overview() { return result(service.overview()); }
    @PostMapping("/departments") public ApiResponse<Object> createDepartment(@Valid @RequestBody DepartmentInput body) { return result(service.saveDepartment(null, body)); }
    @PutMapping("/departments/{id}") public ApiResponse<Object> updateDepartment(@PathVariable UUID id, @Valid @RequestBody DepartmentInput body) { return result(service.saveDepartment(id, body)); }
    @PostMapping("/employees") public ApiResponse<Object> createEmployee(@Valid @RequestBody EmployeeInput body) { return result(service.saveEmployee(null, body)); }
    @PostMapping("/employees/batch") public ApiResponse<Object> batch(@Valid @RequestBody BatchInput body) { return result(service.createBatch(body)); }
    @PutMapping("/employees/{id}") public ApiResponse<Object> updateEmployee(@PathVariable UUID id, @Valid @RequestBody EmployeeInput body) { return result(service.saveEmployee(id, body)); }
    @PostMapping("/roles") public ApiResponse<Object> createRole(@Valid @RequestBody RoleInput body) { return result(service.saveRole(null, body)); }
    @PutMapping("/roles/{id}") public ApiResponse<Object> updateRole(@PathVariable UUID id, @Valid @RequestBody RoleInput body) { return result(service.saveRole(id, body)); }
    // 岗位写入沿用系统管理员门禁、CSRF、组织写锁和审计，不增加新的登录身份。
    @PostMapping("/positions") public ApiResponse<Object> createPosition(@Valid @RequestBody PositionInput body) { return result(service.savePosition(null, body)); }
    @PutMapping("/positions/{id}") public ApiResponse<Object> updatePosition(@PathVariable UUID id, @Valid @RequestBody PositionInput body) { return result(service.savePosition(id, body)); }
    @PostMapping("/employees/{id}/password") public ApiResponse<Object> password(@PathVariable UUID id, @Valid @RequestBody PasswordInput body) { service.resetPassword(id, body); return result(null); }
    @PostMapping("/employees/{id}/sessions/revoke") public ApiResponse<Object> sessions(@PathVariable UUID id, @Valid @RequestBody ActionInput body) { service.revokeSessions(id, body); return result(null); }
    @PostMapping("/permission-preview") public ApiResponse<Object> preview(@Valid @RequestBody PermissionPreview body){return result(service.preview(body));}
    @GetMapping("/project-options") public ApiResponse<Object> projectOptions(@RequestParam(defaultValue="") String search,@RequestParam(required=false) java.util.Set<UUID> ids){return result(service.projectOptions(search,ids==null?java.util.Set.of():ids));}
    @GetMapping("/audit") public ApiResponse<Object> audit(@RequestParam(defaultValue = "0") int page) { return result(service.logs(page)); }
}
