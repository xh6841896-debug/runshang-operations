package com.runshang.ops.workspace;

import com.runshang.ops.common.api.ApiResponse;
import com.runshang.ops.common.web.RequestIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.time.LocalDate;
import java.util.UUID;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.*;

/** 日历沿用原员工认证和 CSRF，不接收或返回客户端指定的员工所有人。 */
@RestController
@RequestMapping("/api/v1/workspace/calendar-events")
public class CalendarEventController {
    private final CalendarEventService service;
    private final HttpServletRequest request;
    public CalendarEventController(CalendarEventService service,HttpServletRequest request) {this.service=service;this.request=request;}
    @GetMapping
    public ApiResponse<CalendarEventService.Page> list(@RequestParam @DateTimeFormat(iso=DateTimeFormat.ISO.DATE) LocalDate from,
                                                     @RequestParam @DateTimeFormat(iso=DateTimeFormat.ISO.DATE) LocalDate to) {
        return ApiResponse.success(service.list(from,to),RequestIdFilter.current(request));
    }
    @PostMapping
    public ApiResponse<CalendarEventService.View> create(@Valid @RequestBody CalendarEventService.Input input) {
        return ApiResponse.success(service.save(null,input),RequestIdFilter.current(request));
    }
    @PutMapping("/{id}")
    public ApiResponse<CalendarEventService.View> update(@PathVariable UUID id,@Valid @RequestBody CalendarEventService.Input input) {
        return ApiResponse.success(service.save(id,input),RequestIdFilter.current(request));
    }
    @DeleteMapping("/{id}")
    public ApiResponse<Void> delete(@PathVariable UUID id,@RequestParam long revision) {
        service.delete(id,revision);return ApiResponse.success(null,RequestIdFilter.current(request));
    }
}
