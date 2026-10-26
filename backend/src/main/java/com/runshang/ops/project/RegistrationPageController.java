package com.runshang.ops.project;

import com.runshang.ops.common.api.ApiResponse;
import com.runshang.ops.common.web.RequestIdFilter;
import jakarta.validation.Valid;
import jakarta.servlet.http.HttpServletRequest;
import java.util.*;
import org.springframework.web.bind.annotation.*;

/** 设计接口只供内部员工使用，服务层独立复核项目范围和管理资格，公开页面仍走原报名令牌入口。 */
@RestController
@RequestMapping("/api/v1")
public class RegistrationPageController {
    private final RegistrationPageService pages;
    private final HttpServletRequest request;
    public RegistrationPageController(RegistrationPageService pages,HttpServletRequest request) { this.pages=pages; this.request=request; }
    @GetMapping("/projects/{project}/activities/{activity}/registration-page")
    public ApiResponse<RegistrationPageService.PageView> get(@PathVariable UUID project,@PathVariable UUID activity) { return ok(pages.get(project,activity)); }
    @PutMapping("/projects/{project}/activities/{activity}/registration-page")
    public ApiResponse<RegistrationPageService.PageView> save(@PathVariable UUID project,@PathVariable UUID activity,@Valid @RequestBody RegistrationPageService.DraftInput input) { return ok(pages.save(project,activity,input)); }
    @PostMapping("/projects/{project}/activities/{activity}/registration-page/publish")
    public ApiResponse<RegistrationPageService.PageView> publish(@PathVariable UUID project,@PathVariable UUID activity,@Valid @RequestBody RegistrationPageService.RevisionInput input) { return ok(pages.publish(project,activity,input)); }
    @PostMapping("/projects/{project}/activities/{activity}/registration-page/restore")
    public ApiResponse<RegistrationPageService.PageView> restore(@PathVariable UUID project,@PathVariable UUID activity,@Valid @RequestBody RegistrationPageService.RestoreInput input) { return ok(pages.restore(project,activity,input)); }
    @GetMapping("/registration-page-templates")
    public ApiResponse<List<Map<String,Object>>> templates() { return ok(pages.templates()); }
    @PostMapping("/projects/{project}/activities/{activity}/registration-page/templates")
    public ApiResponse<UUID> template(@PathVariable UUID project,@PathVariable UUID activity,@Valid @RequestBody RegistrationPageService.TemplateInput input) { return ok(pages.saveTemplate(project,activity,input)); }
    private <T> ApiResponse<T> ok(T value) { return ApiResponse.success(value,RequestIdFilter.current(request)); }
}
