package com.runshang.ops.project;

import com.runshang.ops.common.api.ApiResponse;
import com.runshang.ops.common.web.RequestIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

/** 外部报名仅按活动随机令牌授权；没有匿名名单查询、后台登录或签到接口。 */
@RestController
@RequestMapping("/api/v1/public/registrations/{token}")
public class PublicRegistrationController {
    private final ActivityRegistrationService registrations;
    private final RegistrationThrottle throttle;
    public PublicRegistrationController(ActivityRegistrationService registrations,RegistrationThrottle throttle) { this.registrations=registrations; this.throttle=throttle; }
    @GetMapping
    public ResponseEntity<ApiResponse<ActivityRegistrationService.PublicView>> info(@PathVariable String token,HttpServletRequest request) {
        throttle.check(request,token,false);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).header("Referrer-Policy","no-referrer")
            .body(ApiResponse.success(registrations.publicInfo(token),RequestIdFilter.current(request)));
    }
    @PostMapping
    public ResponseEntity<ApiResponse<ActivityRegistrationService.Receipt>> submit(@PathVariable String token,
            @Valid @RequestBody ActivityRegistrationService.Submission input,HttpServletRequest request) {
        throttle.check(request,token,true);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).header("Referrer-Policy","no-referrer")
            .body(ApiResponse.success(registrations.submit(token,input),RequestIdFilter.current(request)));
    }
}
