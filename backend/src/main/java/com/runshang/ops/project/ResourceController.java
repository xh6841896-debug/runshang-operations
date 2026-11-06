package com.runshang.ops.project;

import com.runshang.ops.common.api.ApiResponse;
import com.runshang.ops.common.web.RequestIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.web.bind.annotation.*;

/** 共享资源入口不面向外部人员；服务层限制主档维护、检索及历史项目范围。 */
@RestController
@RequestMapping("/api/v1/resources")
public class ResourceController {
    private final ResourceService service; private final HttpServletRequest request;
    public ResourceController(ResourceService service,HttpServletRequest request) { this.service=service; this.request=request; }
    private ApiResponse<Object> result(Object value) { return ApiResponse.success(value,RequestIdFilter.current(request)); }
    @GetMapping public ApiResponse<Object> list(@RequestParam ResourceService.Kind kind,@RequestParam(defaultValue="") String search,@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="") String region,@RequestParam(defaultValue="") String category,@RequestParam(defaultValue="") String status) { return result(service.list(kind,search,page,region,category,status)); }
    @PostMapping public ApiResponse<Object> create(@Valid @RequestBody ResourceService.Input input) { return result(service.save(null,input)); }
    @PutMapping("/{id}") public ApiResponse<Object> save(@PathVariable UUID id,@Valid @RequestBody ResourceService.Input input) { return result(service.save(id,input)); }
    @PutMapping("/{id}/photo") public ApiResponse<Object> photo(@PathVariable UUID id,@Valid @RequestBody ResourceService.Photo input) { return result(service.photo(id,input)); }
    @GetMapping("/{id}/history") public ApiResponse<Object> history(@PathVariable UUID id) { return result(service.history(id)); }
    @PostMapping("/{id}/merge") public ApiResponse<Object> merge(@PathVariable UUID id,@Valid @RequestBody ResourceService.Merge input) { service.merge(id,input); return result(null); }
    @GetMapping("/{id}/merge-preview") public ApiResponse<Object> mergePreview(@PathVariable UUID id,@RequestParam UUID targetId) { return result(service.mergePreview(id,targetId)); }
}
