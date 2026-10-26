package com.runshang.ops.project;

import com.runshang.ops.common.api.ApiResponse;
import com.runshang.ops.common.web.RequestIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.web.bind.annotation.*;

/** 共用场地编辑与活动快照接口均要求员工会话，权限与修订冲突在服务层复核。 */
@RestController
@RequestMapping("/api/v1")
public class VenueLayoutController {
    private final VenueLayoutService layouts; private final HttpServletRequest request;
    public VenueLayoutController(VenueLayoutService layouts,HttpServletRequest request) { this.layouts=layouts; this.request=request; }
    @GetMapping("/resources/{venue}/layout")
    public ApiResponse<VenueLayoutService.View> get(@PathVariable UUID venue) { return ok(layouts.get(venue)); }
    @PutMapping("/resources/{venue}/layout")
    public ApiResponse<VenueLayoutService.View> save(@PathVariable UUID venue,@Valid @RequestBody VenueLayoutService.SaveInput input) { return ok(layouts.save(venue,input)); }
    @PostMapping("/resources/{venue}/layout/templates")
    public ApiResponse<UUID> template(@PathVariable UUID venue,@Valid @RequestBody VenueLayoutService.TemplateInput input) { return ok(layouts.template(venue,input)); }
    @GetMapping("/projects/{project}/activities/{activity}/venue-layout")
    public ApiResponse<VenueLayoutService.View> activity(@PathVariable UUID project,@PathVariable UUID activity,@RequestParam(required=false) UUID venueId) { return ok(layouts.activity(project,activity,venueId)); }
    @PutMapping("/projects/{project}/activities/{activity}/venue-layout")
    public ApiResponse<VenueLayoutService.View> saveActivity(@PathVariable UUID project,@PathVariable UUID activity,@Valid @RequestBody VenueLayoutService.ActivityInput input) { return ok(layouts.saveActivity(project,activity,input)); }
    private <T> ApiResponse<T> ok(T value) { return ApiResponse.success(value,RequestIdFilter.current(request)); }
}
