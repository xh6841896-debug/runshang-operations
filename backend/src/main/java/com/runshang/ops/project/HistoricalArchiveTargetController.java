package com.runshang.ops.project;

import com.runshang.ops.common.api.ApiResponse;
import com.runshang.ops.common.web.RequestIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;

/** 仅在用户确认归档时解析目标，选文件和本机整理阶段不创建任何业务记录。 */
@RestController
@RequestMapping("/api/v1/historical-materials/target")
public class HistoricalArchiveTargetController {
    private final HistoricalArchiveTargetService service;
    public HistoricalArchiveTargetController(HistoricalArchiveTargetService service){this.service=service;}
    @PostMapping public ApiResponse<Object> resolve(@Valid @RequestBody HistoricalArchiveTargetService.Target input,HttpServletRequest request){
        return ApiResponse.success(service.resolve(input),RequestIdFilter.current(request));
    }
}
