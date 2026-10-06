package com.runshang.ops.project;

import com.runshang.ops.common.api.ApiResponse;
import com.runshang.ops.common.web.RequestIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.web.bind.annotation.*;

/** 在线参会数据由内部员工维护，不调用会议平台或向外部人员自动发送链接。 */
@RestController
@RequestMapping("/api/v1/projects/{project}/activities/{activity}/online")
public class OnlineParticipationController {
    private final OnlineParticipationService service; private final HttpServletRequest request;
    public OnlineParticipationController(OnlineParticipationService service,HttpServletRequest request) { this.service=service; this.request=request; }
    @GetMapping public ApiResponse<Object> list(@PathVariable UUID project,@PathVariable UUID activity,@RequestParam(defaultValue="0") int page) { return ApiResponse.success(service.list(project,activity,page),RequestIdFilter.current(request)); }
    @PostMapping public ApiResponse<Object> create(@PathVariable UUID project,@PathVariable UUID activity,@Valid @RequestBody OnlineParticipationService.Input input) { return ApiResponse.success(service.create(project,activity,input),RequestIdFilter.current(request)); }
    @PostMapping("/{id}/match") public ApiResponse<Object> match(@PathVariable UUID project,@PathVariable UUID activity,@PathVariable UUID id,@Valid @RequestBody OnlineParticipationService.Match input) { service.match(project,activity,id,input); return ApiResponse.success(null,RequestIdFilter.current(request)); }
}
