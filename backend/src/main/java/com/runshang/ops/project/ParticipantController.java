package com.runshang.ops.project;

import com.runshang.ops.common.api.ApiResponse;
import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.common.web.RequestIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.net.URI;
import java.util.UUID;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;

/** 员工入口继续按项目授权；外部仅能使用独立活动凭证及后端验证的微信，所有业务 POST 保留 CSRF。 */
@RestController
@RequestMapping("/api/v1")
public class ParticipantController {
    private final WechatBindingService binding;
    private final WechatCheckInService checkin;
    private final WechatIdentityService wechat;
    private final RegistrationThrottle throttle;
    private final PublicEntryLinks links;
    public ParticipantController(WechatBindingService binding,WechatCheckInService checkin,WechatIdentityService wechat,RegistrationThrottle throttle,PublicEntryLinks links) { this.binding=binding; this.checkin=checkin; this.wechat=wechat; this.throttle=throttle; this.links=links; }
    @PostMapping("/projects/{project}/activities/{activity}/roster/{roster}/wechat-link")
    public ResponseEntity<?> bindingLink(@PathVariable UUID project,@PathVariable UUID activity,@PathVariable UUID roster,@Valid @RequestBody WechatBindingService.Manage input,HttpServletRequest request) { return result(binding.manage(project,activity,roster,input),request); }
    @GetMapping("/projects/{project}/activities/{activity}/attendance/{node}/check-in")
    public ResponseEntity<?> checkinLink(@PathVariable UUID project,@PathVariable UUID activity,@PathVariable UUID node,HttpServletRequest request) { return result(checkin.link(project,activity,node),request); }
    @PostMapping("/projects/{project}/activities/{activity}/attendance/{node}/check-in")
    public ResponseEntity<?> checkinManage(@PathVariable UUID project,@PathVariable UUID activity,@PathVariable UUID node,@Valid @RequestBody WechatCheckInService.Manage input,HttpServletRequest request) { return result(checkin.manage(project,activity,node,input),request); }
    @GetMapping("/public/participant-bindings/{token}")
    public ResponseEntity<?> bindingView(@PathVariable String token,HttpServletRequest request) { throttle.checkParticipant(request,token,false,wechat.current()); return result(binding.view(token),request); }
    @PostMapping("/public/participant-bindings/{token}")
    public ResponseEntity<?> bind(@PathVariable String token,@Valid @RequestBody WechatBindingService.Confirm input,HttpServletRequest request) { throttle.checkParticipant(request,token,true,wechat.current()); return result(binding.bind(token,input),request); }
    @GetMapping("/public/check-ins/{token}")
    public ResponseEntity<?> checkinView(@PathVariable String token,HttpServletRequest request) { throttle.checkParticipant(request,token,false,wechat.current()); return result(checkin.view(token),request); }
    @PostMapping("/public/check-ins/{token}")
    public ResponseEntity<?> confirm(@PathVariable String token,@Valid @RequestBody WechatBindingService.Confirm input,HttpServletRequest request) { throttle.checkParticipant(request,token,true,wechat.current()); return result(checkin.confirm(token,input),request); }
    @GetMapping("/public/wechat/start")
    public ResponseEntity<Void> start(@RequestParam String kind,@RequestParam String token,HttpServletRequest request) { throttle.checkParticipant(request,token,false,wechat.current()); return redirect(wechat.authorize(kind,token)); }
    @GetMapping("/public/wechat/callback")
    public ResponseEntity<Void> callback(@RequestParam(required=false) String state,@RequestParam(required=false) String code) {
        // 失败只回固定提示页，不把上游错误、code、state 或密钥暴露给页面或日志。
        try { return redirect(wechat.callback(state,code)); }
        catch (ApiException exception) { return redirect(links.base()+"/wechat-error"); }
    }
    private ResponseEntity<Void> redirect(String url) { return ResponseEntity.status(HttpStatus.SEE_OTHER).location(URI.create(url)).cacheControl(CacheControl.noStore()).header("Referrer-Policy","no-referrer").build(); }
    private ResponseEntity<?> result(Object value,HttpServletRequest request) { return ResponseEntity.ok().cacheControl(CacheControl.noStore()).header("Referrer-Policy","no-referrer").body(ApiResponse.success(value,RequestIdFilter.current(request))); }
}
