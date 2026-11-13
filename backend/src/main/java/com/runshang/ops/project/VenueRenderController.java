package com.runshang.ops.project;

import com.runshang.ops.common.api.ApiResponse;
import com.runshang.ops.common.web.RequestIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

/** 请求保留员工会话和CSRF边界；服务层逐项复核场地或项目权限，不向浏览器暴露FC令牌。 */
@RestController
@RequestMapping("/api/v1/venue-render")
@PreAuthorize("hasAnyAuthority('resource:read','project:read')")
public class VenueRenderController {
    private final VenueRenderService service;private final HttpServletRequest request;
    public VenueRenderController(VenueRenderService service,HttpServletRequest request){this.service=service;this.request=request;}
    @GetMapping("/available")public ApiResponse<Boolean> available(){return ok(service.available());}
    @GetMapping("/status")public ApiResponse<VenueRenderService.Availability> status(){return ok(service.availability());}
    @GetMapping("/storage")public ApiResponse<Map<String,Object>> storage(@RequestParam UUID venueId,@RequestParam(required=false) UUID project,@RequestParam(required=false) UUID activity){return ok(service.storage(venueId,project,activity));}
    @PostMapping("/jobs")@ResponseStatus(HttpStatus.ACCEPTED)public ApiResponse<Map<String,Object>> create(@RequestBody VenueRenderService.Input input){return ok(service.create(input));}
    @GetMapping("/jobs")public ApiResponse<List<Map<String,Object>>> list(@RequestParam UUID venueId,@RequestParam(required=false) UUID project,@RequestParam(required=false) UUID activity){return ok(service.list(venueId,project,activity));}
    @GetMapping("/jobs/{id}")public ApiResponse<Map<String,Object>> get(@PathVariable UUID id){return ok(service.get(id));}
    @PostMapping("/jobs/{id}/resume")@ResponseStatus(HttpStatus.ACCEPTED)public ApiResponse<Map<String,Object>> resume(@PathVariable UUID id){return ok(service.resume(id));}
    @GetMapping("/jobs/{id}/image")public ApiResponse<String> image(@PathVariable UUID id){return ok(service.image(id));}
    @GetMapping("/jobs/{id}/download")public ApiResponse<String> download(@PathVariable UUID id){return ok(service.download(id));}
    private <T>ApiResponse<T> ok(T value){return ApiResponse.success(value,RequestIdFilter.current(request));}
}
