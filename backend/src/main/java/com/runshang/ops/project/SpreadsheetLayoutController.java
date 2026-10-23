package com.runshang.ops.project;

import com.runshang.ops.common.api.ApiResponse;
import com.runshang.ops.common.web.RequestIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** 员工表格偏好入口，员工身份仅从当前认证上下文取得。 */
@RestController
@RequestMapping("/api/v1/spreadsheet-layouts/{kind}")
public class SpreadsheetLayoutController {
    private final SpreadsheetLayoutService service;
    private final HttpServletRequest request;

    public SpreadsheetLayoutController(SpreadsheetLayoutService service, HttpServletRequest request) {
        this.service = service;
        this.request = request;
    }

    @GetMapping
    public ApiResponse<SpreadsheetLayoutService.View> get(@PathVariable String kind) {
        return ApiResponse.success(this.service.get(kind), RequestIdFilter.current(this.request));
    }

    @PutMapping
    public ApiResponse<SpreadsheetLayoutService.View> save(@PathVariable String kind, @Valid @RequestBody SpreadsheetLayoutService.Input input) {
        return ApiResponse.success(this.service.save(kind, input), RequestIdFilter.current(this.request));
    }
}
