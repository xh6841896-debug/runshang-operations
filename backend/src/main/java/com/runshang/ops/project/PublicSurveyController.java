package com.runshang.ops.project;

import com.runshang.ops.common.api.ApiResponse;
import com.runshang.ops.common.web.RequestIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;

/** 扫码者不登录即可填答，提交沿用 CSRF 与入口限流；没有匿名统计或答卷查询路由。 */
@RestController @RequestMapping("/api/v1/public/surveys/{token}")
public class PublicSurveyController {
 private final PublicSurveyService service;private final RegistrationThrottle throttle;
 public PublicSurveyController(PublicSurveyService service,RegistrationThrottle throttle){this.service=service;this.throttle=throttle;}
 @GetMapping public ResponseEntity<ApiResponse<Object>> info(@PathVariable String token,HttpServletRequest request){throttle.checkSurvey(request,token,false);return response(service.info(token),request);}
 @PostMapping public ResponseEntity<ApiResponse<Object>> submit(@PathVariable String token,@Valid @RequestBody PublicSurveyService.Submission input,HttpServletRequest request){throttle.checkSurvey(request,token,true);service.submit(token,input);return response(java.util.Map.of("submitted",true),request);}
 private ResponseEntity<ApiResponse<Object>> response(Object value,HttpServletRequest request){return ResponseEntity.ok().cacheControl(CacheControl.noStore()).header("Referrer-Policy","no-referrer").body(ApiResponse.success(value,RequestIdFilter.current(request)));}
}
