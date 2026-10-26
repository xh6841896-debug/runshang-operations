package com.runshang.ops.project;

import com.runshang.ops.common.api.ApiResponse;
import com.runshang.ops.common.web.RequestIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;

/** 草稿入口沿用员工会话与CSRF；不接受客户端指定草稿所有人。 */
@RestController
@RequestMapping("/api/v1/form-drafts/{key}")
public class FormDraftController {
    private final FormDraftService service;
    private final HttpServletRequest request;
    public FormDraftController(FormDraftService service, HttpServletRequest request) { this.service=service; this.request=request; }
    @GetMapping
    public ApiResponse<FormDraftService.View> get(@PathVariable String key) { return ApiResponse.success(service.get(key), RequestIdFilter.current(request)); }
    @PutMapping
    public ApiResponse<FormDraftService.View> save(@PathVariable String key, @Valid @RequestBody FormDraftService.Input input) { return ApiResponse.success(service.save(key,input), RequestIdFilter.current(request)); }
    @DeleteMapping
    public ApiResponse<Void> delete(@PathVariable String key, @RequestParam long revision) { service.delete(key,revision); return ApiResponse.success(null, RequestIdFilter.current(request)); }
}
