package com.runshang.ops.project;

import com.runshang.ops.common.api.ApiResponse;
import com.runshang.ops.common.web.RequestIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** 场地与活动布局的接口适配，资源和项目权限分别在服务端校验。 */
@RestController
@RequestMapping("/api/v1")
public class VenueLayoutController {
    private final VenueLayoutService layouts;
    private final HttpServletRequest request;

    public VenueLayoutController(VenueLayoutService layouts, HttpServletRequest request) {
        this.layouts = layouts;
        this.request = request;
    }

    @GetMapping("/resources/{venue}/layout")
    public ApiResponse<VenueLayoutService.View> get(@PathVariable UUID venue) {
        return this.ok(this.layouts.get(venue));
    }

    @PutMapping("/resources/{venue}/layout")
    public ApiResponse<VenueLayoutService.View> save(@PathVariable UUID venue, @Valid @RequestBody VenueLayoutService.SaveInput input) {
        return this.ok(this.layouts.save(venue, input));
    }

    @PostMapping("/resources/{venue}/layout/templates")
    public ApiResponse<UUID> template(@PathVariable UUID venue, @Valid @RequestBody VenueLayoutService.TemplateInput input) {
        return this.ok(this.layouts.template(venue, input));
    }

    @GetMapping("/projects/{project}/activities/{activity}/venue-layout")
    public ApiResponse<VenueLayoutService.View> activity(@PathVariable UUID project, @PathVariable UUID activity, @RequestParam(required = false) UUID venueId) {
        return this.ok(this.layouts.activity(project, activity, venueId));
    }

    @PutMapping("/projects/{project}/activities/{activity}/venue-layout")
    public ApiResponse<VenueLayoutService.View> saveActivity(
        @PathVariable UUID project, @PathVariable UUID activity, @Valid @RequestBody VenueLayoutService.ActivityInput input
    ) {
        return this.ok(this.layouts.saveActivity(project, activity, input));
    }

    private <T> ApiResponse<T> ok(T value) {
        return ApiResponse.success(value, RequestIdFilter.current(this.request));
    }
}
