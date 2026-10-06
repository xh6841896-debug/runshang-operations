package com.runshang.ops.project;

import com.runshang.ops.common.api.ApiResponse;
import com.runshang.ops.common.web.RequestIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.web.bind.annotation.*;

/** 只有显式保存项目模块配置才改变当前项目，不反向修改模板。 */
@RestController
@RequestMapping("/api/v1/projects/{project}/modules")
public class ProjectModuleController {
    private final ProjectModuleService service; private final HttpServletRequest request;
    public ProjectModuleController(ProjectModuleService service,HttpServletRequest request) { this.service=service; this.request=request; }
    @PutMapping public ApiResponse<Object> save(@PathVariable UUID project,@Valid @RequestBody ProjectModuleService.Input input) { service.save(project,input); return ApiResponse.success(null,RequestIdFilter.current(request)); }
}
