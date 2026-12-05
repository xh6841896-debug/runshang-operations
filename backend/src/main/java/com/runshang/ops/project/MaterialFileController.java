package com.runshang.ops.project;

import com.runshang.ops.common.api.ApiResponse;
import com.runshang.ops.common.web.RequestIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.time.LocalDate;
import java.util.UUID;
import com.runshang.ops.project.MaterialFileService.HistoricalCheck;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

/** 多部分上传仍经过会话及 CSRF；签名响应禁止缓存，客户端不能选择存储键。 */
@RestController
@Validated
@RequestMapping("/api/v1/projects/{project}")
public class MaterialFileController {
    private final MaterialFileService service;
    private final HttpServletRequest request;
    public MaterialFileController(MaterialFileService service,HttpServletRequest request) { this.service=service; this.request=request; }
    private ApiResponse<Object> result(Object value) { return ApiResponse.success(value,RequestIdFilter.current(request)); }
    /** 批量归档按文件独立提交；预览和提交都执行服务端授权，不接受客户端给出的存储路径。 */
    @PostMapping("/historical-materials/check")
    public ApiResponse<Object> historicalCheck(@PathVariable UUID project,@RequestBody @NotNull @Size(max=500) java.util.List<@Valid HistoricalCheck> entries) { return result(service.historicalCheck(project,entries)); }
    @PostMapping(value="/historical-materials",consumes="multipart/form-data")
    public ApiResponse<Object> historical(@PathVariable UUID project,@RequestPart MultipartFile file,
            @RequestParam @NotBlank @Size(max=160) String name,@RequestParam UUID categoryId,
            @RequestParam @DateTimeFormat(iso=DateTimeFormat.ISO.DATE) LocalDate materialDate,
            @RequestParam(required=false) UUID activityId,@RequestParam @NotBlank @Size(max=1000) String originalPath,@RequestParam UUID importId) {
        return result(service.historical(project,file,name,categoryId,materialDate,activityId,originalPath,importId));
    }
    /** 直接归档沿用 JSON 请求的 CSRF 校验，客户端仅提交筛选和目标材料，不能指定存储地址。 */
    @PostMapping("/generated-materials") public ApiResponse<Object> generated(@PathVariable UUID project,@Valid @RequestBody MaterialFileService.GeneratedInput input) { return result(service.archiveGenerated(project,input)); }
    @GetMapping("/materials/{material}/files") public ApiResponse<Object> versions(@PathVariable UUID project,@PathVariable UUID material) { return result(service.versions(project,material)); }
    /** 可选标识对应一次用户上传操作。网络断开重试沿用标识，主动重新上传使用新标识。 */
    @PostMapping(value="/materials/{material}/files",consumes="multipart/form-data")
    public ApiResponse<Object> upload(@PathVariable UUID project,@PathVariable UUID material,@RequestPart MultipartFile file,
            @RequestParam @PositiveOrZero long revision,@RequestParam(required=false) @Size(max=1000) String reason,
            @RequestParam(required=false) @Size(max=1000) String originalPath,@RequestParam(required=false) UUID uploadRequestId) {
        return result(service.upload(project,material,file,revision,reason,originalPath,uploadRequestId));
    }
    @PostMapping("/materials/{material}/files/{version}/download") public ResponseEntity<ApiResponse<Object>> download(@PathVariable UUID project,@PathVariable UUID material,@PathVariable UUID version) {
        return ResponseEntity.ok().header("Cache-Control","no-store").body(result(service.download(project,material,version)));
    }
    @PostMapping("/materials/{material}/files/{version}/content") public ResponseEntity<byte[]> content(@PathVariable UUID project,@PathVariable UUID material,@PathVariable UUID version) {
        var content=service.content(project,material,version);
        return ResponseEntity.ok().header("Cache-Control","no-store").header("X-Content-Type-Options","nosniff")
            .header("Content-Type","application/octet-stream").header("Content-Disposition","attachment").body(content.bytes());
    }
    @PostMapping("/materials/{material}/final-version") public ApiResponse<Object> finalVersion(@PathVariable UUID project,@PathVariable UUID material,@Valid @RequestBody MaterialFileService.FinalInput input) { service.finalizeVersion(project,material,input); return result(null); }
    @PostMapping("/materials/{material}/reviews") public ApiResponse<Object> review(@PathVariable UUID project,@PathVariable UUID material,@Valid @RequestBody MaterialFileService.Review input) { service.review(project,material,input); return result(null); }
    @PostMapping(value="/supplementary-materials",consumes="multipart/form-data")
    public ApiResponse<Object> supplement(@PathVariable UUID project,@RequestPart MultipartFile file,
            @RequestParam @NotBlank @Size(max=160) String name,@RequestParam UUID categoryId,
            @RequestParam @DateTimeFormat(iso=DateTimeFormat.ISO.DATE) LocalDate materialDate,
            @RequestParam(required=false) @Size(max=1000) String reason) { return result(service.supplement(project,file,name,categoryId,materialDate,reason)); }
}
