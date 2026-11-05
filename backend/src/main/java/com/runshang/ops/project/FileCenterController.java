package com.runshang.ops.project;

import com.runshang.ops.common.api.ApiResponse;
import com.runshang.ops.common.web.RequestIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

/** 授权目录提供批量下载与可恢复删除；单文件读取复用原业务接口，保留短时签名和审计。 */
@RestController
@RequestMapping("/api/v1/files")
public class FileCenterController {
    private final FileCenterService service;
    private final FileOperationsService operations;
    public FileCenterController(FileCenterService service,FileOperationsService operations){this.service=service;this.operations=operations;}
    @GetMapping("/favorites") public ApiResponse<Object> favorites(HttpServletRequest request){return ApiResponse.success(service.favorites(),RequestIdFilter.current(request));}
    @PostMapping("/favorites") public ApiResponse<Object> favorite(@Valid @RequestBody FileCenterService.Favorite input,HttpServletRequest request){service.favorite(input,false);return ApiResponse.success(null,RequestIdFilter.current(request));}
    @DeleteMapping("/favorites") public ApiResponse<Object> unfavorite(@Valid @RequestBody FileCenterService.Favorite input,HttpServletRequest request){service.favorite(input,true);return ApiResponse.success(null,RequestIdFilter.current(request));}
    @GetMapping public ApiResponse<Object> list(@RequestParam(defaultValue="") String search,
            @RequestParam(defaultValue="") String source,@RequestParam(defaultValue="0") int page,
            @RequestParam(defaultValue="20") int pageSize,HttpServletRequest request){
        return ApiResponse.success(service.list(search,source,page,pageSize),RequestIdFilter.current(request));
    }
    @GetMapping("/browse") public ApiResponse<Object> browse(@RequestParam(defaultValue="") String folder,@RequestParam(defaultValue="") String search,
            @RequestParam(defaultValue="") String source,@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="25") int pageSize,
            @RequestParam(defaultValue="false") boolean recycled,@Valid @ModelAttribute FileCenterService.Filters filters,HttpServletRequest request){
        return ApiResponse.success(service.browse(folder,search,source,page,pageSize,recycled,filters),RequestIdFilter.current(request));
    }
    @PostMapping("/archive") public ResponseEntity<org.springframework.core.io.Resource> archive(@Valid @RequestBody FileOperationsService.Selection selection){
        var archive=operations.archive(selection);
        return ResponseEntity.ok().header("Cache-Control","no-store").header("Content-Type","application/zip")
            .header("Content-Disposition","attachment; filename=files.zip").body(archive);
    }
    /** 批量回收、恢复、永久清空复用动作权限与行版本，不能从前端勾选推导授权。 */
    @PostMapping("/batch") public ApiResponse<Object> batch(@Valid @RequestBody FileOperationsService.Batch input,HttpServletRequest request){
        return ApiResponse.success(operations.batch(input),RequestIdFilter.current(request));
    }
    @PostMapping("/{source}/{id}/trash") public ApiResponse<Object> trash(@PathVariable String source,@PathVariable UUID id,@Valid @RequestBody FileOperationsService.Change input,HttpServletRequest request){
        operations.recycle(source,id,input,false);return ApiResponse.success(null,RequestIdFilter.current(request));
    }
    @PostMapping("/{source}/{id}/restore") public ApiResponse<Object> restore(@PathVariable String source,@PathVariable UUID id,@Valid @RequestBody FileOperationsService.Change input,HttpServletRequest request){
        operations.recycle(source,id,input,true);return ApiResponse.success(null,RequestIdFilter.current(request));
    }
}
