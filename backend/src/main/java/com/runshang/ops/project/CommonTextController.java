package com.runshang.ops.project;

import com.runshang.ops.common.api.ApiResponse;
import com.runshang.ops.common.web.RequestIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.web.bind.annotation.*;

/** 常用项入口沿用员工会话与 CSRF，不接受客户端指定存储所有人。 */
@RestController @RequestMapping("/api/v1/common-text")
public class CommonTextController {
 private final CommonTextService service;
 public CommonTextController(CommonTextService service){this.service=service;}
 @GetMapping("/{field}") public ApiResponse<Object> list(@PathVariable String field,HttpServletRequest request){return ApiResponse.success(service.list(field),RequestIdFilter.current(request));}
 @PostMapping("/{field}") public ApiResponse<Object> save(@PathVariable String field,@Valid @RequestBody CommonTextService.Input input,HttpServletRequest request){service.save(field,input);return ApiResponse.success(null,RequestIdFilter.current(request));}
 @DeleteMapping("/{id}") public ApiResponse<Object> delete(@PathVariable UUID id,HttpServletRequest request){service.delete(id);return ApiResponse.success(null,RequestIdFilter.current(request));}
}
