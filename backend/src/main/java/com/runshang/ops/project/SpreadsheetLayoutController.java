package com.runshang.ops.project;

import com.runshang.ops.common.api.ApiResponse;
import com.runshang.ops.common.web.RequestIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;

/** 个性化表格设置不接收员工ID，始终绑定当前已认证员工。 */
@RestController
@RequestMapping("/api/v1/spreadsheet-layouts/{kind}")
public class SpreadsheetLayoutController {
    private final SpreadsheetLayoutService service;private final HttpServletRequest request;
    public SpreadsheetLayoutController(SpreadsheetLayoutService service,HttpServletRequest request){this.service=service;this.request=request;}
    @GetMapping public ApiResponse<SpreadsheetLayoutService.View> get(@PathVariable String kind){return ApiResponse.success(service.get(kind),RequestIdFilter.current(request));}
    @PutMapping public ApiResponse<SpreadsheetLayoutService.View> save(@PathVariable String kind,@Valid @RequestBody SpreadsheetLayoutService.Input input){return ApiResponse.success(service.save(kind,input),RequestIdFilter.current(request));}
}
