package com.runshang.ops.project;

import com.runshang.ops.common.api.ApiResponse;
import com.runshang.ops.common.web.RequestIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.web.bind.annotation.*;

/** 回收站只开放移入和恢复；类型白名单、实时管理范围、版本及 CSRF 均由服务端验证。 */
@RestController
@RequestMapping("/api/v1/recycle-bin")
public class RecycleBinController {
    private final RecycleBinService service;
    private final HttpServletRequest request;
    public RecycleBinController(RecycleBinService service,HttpServletRequest request) { this.service=service; this.request=request; }
    private ApiResponse<Object> result(Object data) { return ApiResponse.success(data,RequestIdFilter.current(request)); }
    @GetMapping public ApiResponse<Object> list(@RequestParam RecycleBinService.Kind kind,@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="10") int pageSize) { return result(service.list(kind,page,pageSize)); }
    @PostMapping("/{kind}/{id}/trash") public ApiResponse<Object> trash(@PathVariable RecycleBinService.Kind kind,@PathVariable UUID id,@Valid @RequestBody ProjectRequests.RevisionInput input) { service.trash(kind,id,input); return result(null); }
    @PostMapping("/{kind}/{id}/restore") public ApiResponse<Object> restore(@PathVariable RecycleBinService.Kind kind,@PathVariable UUID id,@Valid @RequestBody ProjectRequests.RevisionInput input) { service.restore(kind,id,input); return result(null); }
}
