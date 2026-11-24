package com.runshang.ops.ai;

import com.runshang.ops.common.api.ApiResponse;
import com.runshang.ops.common.web.RequestIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

/** 员工入口继续使用全局会话及 CSRF。文件签名只在服务层核对任务归属后生成。 */
@RestController
@RequestMapping("/api/v1/ai-images")
public class AiImageController {
    private final AiImageService service;
    private final HttpServletRequest request;

    public AiImageController(AiImageService service,HttpServletRequest request) {
        this.service = service;
        this.request = request;
    }

    @GetMapping("/status")
    public ApiResponse<AiImageService.Availability> status() { return ok(service.availability()); }

    @GetMapping("/jobs")
    public ApiResponse<List<AiImageService.Job>> list() { return ok(service.list()); }

    @PostMapping(value="/jobs",consumes=MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.ACCEPTED)
    public ApiResponse<UUID> create(@RequestParam AiImageService.Kind kind,
            @RequestParam(defaultValue="") String prompt, @RequestParam(defaultValue="LANDSCAPE") AiImageService.Format format,
            @RequestParam(defaultValue="4") int megapixels, @RequestParam(required=false) MultipartFile image, @RequestParam(required=false) UUID from) {
        return ok(service.create(kind,prompt,format,megapixels,image,from));
    }

    @GetMapping("/jobs/{id}/image")
    public ApiResponse<String> image(@PathVariable UUID id,@RequestParam(defaultValue="false") boolean download) {
        return ok(service.link(id,false,download));
    }

    @GetMapping("/jobs/{id}/psd")
    public ApiResponse<String> psd(@PathVariable UUID id) { return ok(service.link(id,true,true)); }

    private <T> ApiResponse<T> ok(T value) { return ApiResponse.success(value,RequestIdFilter.current(request)); }
}

/** 工作机接口使用独立令牌链，仅接受租约内的任务和文件，浏览器会话不能访问。 */
@RestController
@RequestMapping("/api/v1/ai-worker")
class AiImageWorkerController {
    private final AiImageService service;

    AiImageWorkerController(AiImageService service) { this.service = service; }

    @PostMapping("/heartbeat")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void heartbeat() { service.heartbeat(); }

    @PostMapping("/claim")
    ResponseEntity<AiImageService.WorkerJob> claim() {
        var job = service.claim();
        return job == null ? ResponseEntity.noContent().build() : ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(job);
    }

    @GetMapping("/{id}/source")
    ResponseEntity<byte[]> source(@PathVariable UUID id,@RequestHeader("X-AI-Job-Lease") UUID lease) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).contentType(MediaType.APPLICATION_OCTET_STREAM)
            .body(service.source(id,lease));
    }

    @PostMapping(value="/{id}/complete",consumes=MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void complete(@PathVariable UUID id,@RequestHeader("X-AI-Job-Lease") UUID lease,
                  @RequestParam MultipartFile png,@RequestParam(required=false) MultipartFile psd) {
        service.complete(id,lease,png,psd);
    }

    @PostMapping("/{id}/failed")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void fail(@PathVariable UUID id,@RequestHeader("X-AI-Job-Lease") UUID lease) {
        service.fail(id,lease);
    }
}
