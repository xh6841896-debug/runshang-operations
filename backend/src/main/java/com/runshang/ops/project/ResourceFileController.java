package com.runshang.ops.project;

import com.runshang.ops.common.api.ApiResponse;
import com.runshang.ops.common.web.RequestIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

/** 资源库下载与项目快照下载使用不同入口，后者必须提供有权项目中的使用记录。 */
@RestController
@Validated
@RequestMapping("/api/v1")
public class ResourceFileController {
    private final ResourceFileService service; private final HttpServletRequest request;
    public ResourceFileController(ResourceFileService service,HttpServletRequest request) { this.service=service; this.request=request; }
    private ApiResponse<Object> result(Object value) { return ApiResponse.success(value,RequestIdFilter.current(request)); }
    @GetMapping("/resource-files/policy") public ApiResponse<Object> policy() { return result(service.policy()); }
    @PostMapping("/resources/{resource}/files/{file}/preview") public ResponseEntity<ApiResponse<Object>> preview(@PathVariable UUID resource,@PathVariable UUID file) { return ResponseEntity.ok().header("Cache-Control","no-store").body(result(service.preview(resource,file))); }
    @PostMapping("/projects/{project}/resource-usages/{usage}/files/{file}/preview") public ResponseEntity<ApiResponse<Object>> projectPreview(@PathVariable UUID project,@PathVariable UUID usage,@PathVariable UUID file) { return ResponseEntity.ok().header("Cache-Control","no-store").body(result(service.projectPreview(project,usage,file))); }
    @GetMapping("/resources/{resource}/files") public ApiResponse<Object> list(@PathVariable UUID resource) { return result(service.list(resource)); }
    @PostMapping("/projects/{project}/historical-materials/{material}/shared-resource") public ResponseEntity<ApiResponse<Object>> shareHistorical(@PathVariable UUID project,@PathVariable UUID material,@Valid @RequestBody ResourceFileService.SharedArchiveInput input) { return ResponseEntity.ok().header("Cache-Control","no-store").body(result(service.shareHistorical(project,material,input))); }
    // 原件只经已认证响应传输，浏览器内容预览不内联执行 Office、HTML 或 PDF 脚本。
    @PostMapping("/resources/{resource}/files/{file}/content") public ResponseEntity<byte[]> content(@PathVariable UUID resource,@PathVariable UUID file) {
        var content=service.content(resource,file);
        return ResponseEntity.ok().header("Cache-Control","no-store").header("X-Content-Type-Options","nosniff")
            .header("Content-Type","application/octet-stream").header("Content-Disposition","attachment").body(content.bytes());
    }
    // 上传元数据错误使用普通中文文案，并由统一异常处理按参数名定位到输入框。
    @PostMapping(value="/resources/{resource}/files",consumes="multipart/form-data") public ApiResponse<Object> upload(@PathVariable UUID resource,@RequestPart MultipartFile file,@RequestParam @NotBlank(message="请填写资料名称") @Size(max=160,message="资料名称不能超过 160 个字符") String name,@RequestParam @NotBlank(message="请选择资料分类") @Size(max=100,message="资料分类不能超过 100 个字符") String category,@RequestParam(required=false) @Size(max=1000,message="补充说明不能超过 1000 个字符") String reason) { return result(service.upload(resource,file,name,category,reason)); }
    @PostMapping("/resources/{resource}/files/{file}/download") public ResponseEntity<ApiResponse<Object>> download(@PathVariable UUID resource,@PathVariable UUID file) { return ResponseEntity.ok().header("Cache-Control","no-store").body(result(service.download(resource,file))); }
    @GetMapping("/projects/{project}/resource-usages/{usage}/files") public ApiResponse<Object> projectList(@PathVariable UUID project,@PathVariable UUID usage) { return result(service.projectFiles(project,usage)); }
    @PostMapping("/projects/{project}/resource-usages/{usage}/files/{file}/download") public ResponseEntity<ApiResponse<Object>> projectDownload(@PathVariable UUID project,@PathVariable UUID usage,@PathVariable UUID file) { return ResponseEntity.ok().header("Cache-Control","no-store").body(result(service.projectDownload(project,usage,file))); }
}
