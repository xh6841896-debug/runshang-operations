package com.runshang.ops.project;

import com.runshang.ops.common.api.ApiResponse;
import com.runshang.ops.common.web.RequestIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

/** 员工查看、发布和停用报名码；响应不能缓存，服务端独立核验项目管理范围。 */
@RestController
@RequestMapping("/api/v1/projects/{project}/activities/{activity}/registration")
public class ActivityRegistrationController {
    private final ActivityRegistrationService registrations;
    public ActivityRegistrationController(ActivityRegistrationService registrations) { this.registrations=registrations; }
    @GetMapping
    public ResponseEntity<ApiResponse<ActivityRegistrationService.LinkView>> link(@PathVariable UUID project,@PathVariable UUID activity,HttpServletRequest request) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(ApiResponse.success(registrations.link(project,activity),RequestIdFilter.current(request)));
    }
    @PostMapping
    public ResponseEntity<ApiResponse<ActivityRegistrationService.LinkView>> manage(@PathVariable UUID project,@PathVariable UUID activity,
            @Valid @RequestBody ActivityRegistrationService.ManageInput input,HttpServletRequest request) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(ApiResponse.success(registrations.manage(project,activity,input),RequestIdFilter.current(request)));
    }
}
