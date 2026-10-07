package com.runshang.ops.project;

import static com.runshang.ops.project.ProjectRequests.*;
import com.runshang.ops.common.api.ApiResponse;
import com.runshang.ops.common.web.RequestIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.web.bind.annotation.*;

/** 管理员模板 API：保存草稿与发布是两个显式操作，发布须提交最新修订号，操作原因选填。 */
@RestController
@RequestMapping("/api/v1/admin/project-templates")
public class TemplateCatalogController {
    private final TemplateCatalogService service;
    private final HttpServletRequest request;
    public TemplateCatalogController(TemplateCatalogService service,HttpServletRequest request) { this.service=service; this.request=request; }
    private ApiResponse<Object> result(Object data) { return ApiResponse.success(data,RequestIdFilter.current(request)); }
    @GetMapping public ApiResponse<Object> overview() { return result(service.overview()); }
    @PostMapping("/types") public ApiResponse<Object> createType(@Valid @RequestBody TypeInput input) { return result(service.saveType(null,input)); }
    @PutMapping("/types/{id}") public ApiResponse<Object> updateType(@PathVariable UUID id,@Valid @RequestBody TypeInput input) { return result(service.saveType(id,input)); }
    @PostMapping("/templates") public ApiResponse<Object> createTemplate(@Valid @RequestBody TemplateInput input) { return result(service.saveTemplate(null,input)); }
    @PutMapping("/templates/{id}") public ApiResponse<Object> updateTemplate(@PathVariable UUID id,@Valid @RequestBody TemplateInput input) { return result(service.saveTemplate(id,input)); }
    @PostMapping("/templates/{id}/publish") public ApiResponse<Object> publish(@PathVariable UUID id,@Valid @RequestBody RevisionInput input) { return result(service.publish(id,input)); }
    @GetMapping("/templates/{id}/versions") public ApiResponse<Object> versions(@PathVariable UUID id) { return result(service.versions(id)); }
}
