package com.runshang.ops.project;

import com.runshang.ops.common.api.ApiResponse;
import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.common.web.RequestIdFilter;
import io.micrometer.core.instrument.MeterRegistry;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.function.Supplier;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

/** 外部报名仅按活动随机令牌授权；没有匿名名单查询、后台登录或签到接口。 */
@RestController
@RequestMapping("/api/v1/public/registrations/{token}")
public class PublicRegistrationController {
    private final ActivityRegistrationService registrations;
    private final RegistrationThrottle throttle;
    private final MeterRegistry metrics;
    public PublicRegistrationController(ActivityRegistrationService registrations,RegistrationThrottle throttle,MeterRegistry metrics) {
        this.registrations=registrations; this.throttle=throttle; this.metrics=metrics;
    }
    @GetMapping
    public ResponseEntity<ApiResponse<ActivityRegistrationService.PublicView>> info(@PathVariable String token,HttpServletRequest request) {
        throttle.check(request,token,false);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).header("Referrer-Policy","no-referrer")
            .body(ApiResponse.success(registrations.publicInfo(token),RequestIdFilter.current(request)));
    }
    @PostMapping
    public ResponseEntity<ApiResponse<ActivityRegistrationService.Receipt>> submit(@PathVariable String token,
            @Valid @RequestBody ActivityRegistrationService.Submission input,HttpServletRequest request) {
        return measured("submit",request,()->{
            throttle.check(request,token,true);
            return registrations.submit(token,input);
        });
    }
    @PostMapping("/receipt")
    public ResponseEntity<ApiResponse<ActivityRegistrationService.Receipt>> receipt(@PathVariable String token,
            @Valid @RequestBody ActivityRegistrationService.ReceiptLookup input,HttpServletRequest request) {
        return measured("receipt",request,()->{
            throttle.checkReceipt(request,token);
            return registrations.lookupReceipt(token,input);
        });
    }
    /** 指标只统计结果类别，标签禁止包含报名编号、活动令牌或个人资料。 */
    private ResponseEntity<ApiResponse<ActivityRegistrationService.Receipt>> measured(String operation,HttpServletRequest request,
            Supplier<ActivityRegistrationService.Receipt> action) {
        ActivityRegistrationService.Receipt result;
        try { result=action.get(); }
        catch (RuntimeException exception) {
            metrics.counter("registration.requests","operation",operation,"outcome",
                exception instanceof RegistrationThrottle.Limited?"limited":exception instanceof ApiException?"rejected":"error").increment();
            throw exception;
        }
        metrics.counter("registration.requests","operation",operation,"outcome",result==null?"absent":"confirmed").increment();
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).header("Referrer-Policy","no-referrer")
            .body(ApiResponse.success(result,RequestIdFilter.current(request)));
    }
    @ExceptionHandler(RegistrationThrottle.Limited.class)
    ResponseEntity<ApiResponse<Void>> limited(RegistrationThrottle.Limited exception,HttpServletRequest request) {
        return ResponseEntity.status(exception.status()).cacheControl(CacheControl.noStore())
            .header(HttpHeaders.RETRY_AFTER,Integer.toString(exception.retryAfter))
            .body(ApiResponse.failure(exception.code(),exception.getMessage(),null,RequestIdFilter.current(request)));
    }
}
