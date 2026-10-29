package com.runshang.ops.project;

import com.runshang.ops.common.api.ApiResponse;
import com.runshang.ops.common.web.RequestIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.*;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

/** 仅在用户确认整批归档时解析共享资源候选，不在扫描阶段创建讲师或场地。 */
@RestController
@RequestMapping("/api/v1/projects/{project}/historical-materials/resources")
public class HistoricalResourceController {
    public record Candidate(@NotBlank @Size(max=100) String key,@NotNull ResourceService.Kind kind,
            @NotBlank @Size(max=160) String name,@NotNull @Size(max=160) String organization,
            @NotNull @Size(max=500) String address,@NotNull @Size(max=100) String region) {}
    public record Input(boolean confirmed,@NotNull @Size(min=1,max=40) List<@Valid Candidate> candidates) {}
    private final HistoricalResourceService service;
    public HistoricalResourceController(HistoricalResourceService service) { this.service=service; }
    @PostMapping public ResponseEntity<ApiResponse<Object>> resolve(@PathVariable UUID project,@Valid @RequestBody Input input,HttpServletRequest request) {
        return ResponseEntity.ok().header("Cache-Control","no-store").body(ApiResponse.success(service.resolve(project,input),RequestIdFilter.current(request)));
    }
}
