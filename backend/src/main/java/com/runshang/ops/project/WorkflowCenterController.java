package com.runshang.ops.project;

import com.runshang.ops.common.api.ApiResponse;
import com.runshang.ops.common.web.RequestIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import java.util.UUID;
import org.springframework.web.bind.annotation.*;

/** 工作台与三个中心共享有界分页查询；筛选不能替代服务端项目授权。 */
@RestController
@RequestMapping("/api/v1/workflow")
public class WorkflowCenterController {
    private final WorkflowCenterService service;
    private final HttpServletRequest request;
    public WorkflowCenterController(WorkflowCenterService service,HttpServletRequest request) { this.service=service; this.request=request; }
    @GetMapping("/{kind}")
    public ApiResponse<Object> list(@PathVariable String kind,@RequestParam(defaultValue="") String search,
            @RequestParam(defaultValue="") String status,@RequestParam(defaultValue="") String period,
            @RequestParam(defaultValue="false") boolean mine,@RequestParam(required=false) UUID projectId,
            @RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="25") int pageSize,@RequestParam(required=false) String folder) {
        return ApiResponse.success(service.list(kind,search,status,period,mine,projectId,page,pageSize,folder),RequestIdFilter.current(request));
    }
}
