package com.runshang.ops.project;

import com.runshang.ops.common.api.ApiResponse;
import com.runshang.ops.common.web.RequestIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.web.bind.annotation.*;

/** 仅提供授权文件目录；下载、预览和上传继续使用原业务接口，保留签名时效和审计。 */
@RestController
@RequestMapping("/api/v1/files")
public class FileCenterController {
    private final FileCenterService service;
    public FileCenterController(FileCenterService service){this.service=service;}
    @GetMapping public ApiResponse<Object> list(@RequestParam(defaultValue="") String search,
            @RequestParam(defaultValue="") String source,@RequestParam(defaultValue="0") int page,
            @RequestParam(defaultValue="20") int pageSize,HttpServletRequest request){
        return ApiResponse.success(service.list(search,source,page,pageSize),RequestIdFilter.current(request));
    }
}
