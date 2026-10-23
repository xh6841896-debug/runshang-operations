package com.runshang.ops.project;

import com.runshang.ops.common.api.ApiResponse;
import com.runshang.ops.common.web.RequestIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** 报名页草稿、发布与模板的 HTTP 入口，授权由业务服务复核。 */
@RestController
@RequestMapping("/api/v1")
public class RegistrationPageController {
    private final RegistrationPageService pages;
    private final HttpServletRequest request;

    public RegistrationPageController(RegistrationPageService pages, HttpServletRequest request) {
        this.pages = pages;
        this.request = request;
    }

    @GetMapping("/projects/{project}/activities/{activity}/registration-page")
    public ApiResponse<RegistrationPageService.PageView> get(@PathVariable UUID project, @PathVariable UUID activity) {
        return this.ok(this.pages.get(project, activity));
    }

    @PutMapping("/projects/{project}/activities/{activity}/registration-page")
    public ApiResponse<RegistrationPageService.PageView> save(
        @PathVariable UUID project, @PathVariable UUID activity, @Valid @RequestBody RegistrationPageService.DraftInput input
    ) {
        return this.ok(this.pages.save(project, activity, input));
    }

    @PostMapping("/projects/{project}/activities/{activity}/registration-page/publish")
    public ApiResponse<RegistrationPageService.PageView> publish(
        @PathVariable UUID project, @PathVariable UUID activity, @Valid @RequestBody RegistrationPageService.RevisionInput input
    ) {
        return this.ok(this.pages.publish(project, activity, input));
    }

    @PostMapping("/projects/{project}/activities/{activity}/registration-page/restore")
    public ApiResponse<RegistrationPageService.PageView> restore(
        @PathVariable UUID project, @PathVariable UUID activity, @Valid @RequestBody RegistrationPageService.RestoreInput input
    ) {
        return this.ok(this.pages.restore(project, activity, input));
    }

    @GetMapping("/registration-page-templates")
    public ApiResponse<List<Map<String, Object>>> templates() {
        return this.ok(this.pages.templates());
    }

    @PostMapping("/projects/{project}/activities/{activity}/registration-page/templates")
    public ApiResponse<UUID> template(@PathVariable UUID project, @PathVariable UUID activity, @Valid @RequestBody RegistrationPageService.TemplateInput input) {
        return this.ok(this.pages.saveTemplate(project, activity, input));
    }

    private <T> ApiResponse<T> ok(T value) {
        return ApiResponse.success(value, RequestIdFilter.current(this.request));
    }
}
