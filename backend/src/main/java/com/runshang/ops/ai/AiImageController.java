package com.runshang.ops.ai;

import com.runshang.ops.common.api.ApiResponse;
import com.runshang.ops.common.web.RequestIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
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
    public ApiResponse<List<AiImageService.Job>> list(@RequestParam(defaultValue="false") boolean queue) { return ok(service.list(queue)); }

    // 图库只签发本人本页成图的短时缩略图地址；原图仍按需预览。
    @GetMapping("/gallery")
    public ResponseEntity<ApiResponse<AiImageService.Gallery>> gallery(@RequestParam(defaultValue="1") int page,
            @RequestParam(defaultValue="") String query,@RequestParam(required=false) AiImageService.Kind kind,
            @RequestParam(required=false) LocalDate day,@RequestParam(defaultValue="false") boolean favorites) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(ok(service.gallery(page,query,kind,day,favorites)));
    }

    @PutMapping("/jobs/{id}/favorite")
    public ApiResponse<Void> favorite(@PathVariable UUID id,@RequestParam boolean selected) {
        service.favorite(id,selected);
        return ok(null);
    }

    // 沿用员工会话与 CSRF 校验，服务层仅允许删除本人已完成的图库成图。
    @DeleteMapping("/jobs/{id}")
    public ApiResponse<Void> delete(@PathVariable UUID id) {
        service.delete(id);
        return ok(null);
    }

    public record ArchiveInput(@NotNull UUID project,@NotBlank @Size(max=150) String name) {}

    @PostMapping("/jobs/{id}/archive")
    public ApiResponse<UUID> archive(@PathVariable UUID id,@Valid @RequestBody ArchiveInput input) {
        return ok(service.archive(id,input.project(),input.name()));
    }

    @PostMapping(value="/jobs",consumes=MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.ACCEPTED)
    public ApiResponse<UUID> create(@RequestParam AiImageService.Kind kind,
            @RequestParam(defaultValue="") String prompt, @RequestParam(required=false) AiImageService.Format format,
            @RequestParam(defaultValue="4") int megapixels, @RequestParam(required=false) MultipartFile image,
            @RequestParam(required=false) UUID from, @ModelAttribute AiImageService.Options options) {
        return ok(service.create(kind,prompt,format,megapixels,image,from,options));
    }

    // 方案端点只允许发起员工读取，原始描述和优化结果不进入可共享的项目数据。
    @PostMapping(value="/plans",consumes=MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.ACCEPTED)
    public ApiResponse<UUID> plan(@RequestParam String prompt,@RequestParam(required=false) AiImageService.Format format,
            @ModelAttribute AiImageService.Options options) {
        return ok(service.createPlan(prompt,format,options));
    }

    @GetMapping("/plans/{id}")
    public ResponseEntity<ApiResponse<AiImageService.Plan>> planStatus(@PathVariable UUID id) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(ok(service.plan(id)));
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

    // 工作机令牌只能进入该接口，更新还需匹配当前任务的有效租约。
    @PostMapping("/{id}/progress")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void progress(@PathVariable UUID id,@RequestHeader("X-AI-Job-Lease") UUID lease,
                  @RequestParam(required=false) Integer percent,@RequestParam(required=false) Integer width,
                  @RequestParam(required=false) Integer height) {
        service.progress(id,lease,percent,width,height);
    }

    // 旧版工作机仅回传正文和文案，新工作机同时保存用于确认出图的指令。
    record PlanResult(@NotBlank @Size(max=3000) String text,@Size(max=2000) String copy,@Size(max=10000) String renderPrompt) {}

    // 只有持有当前任务租约的工作机能提交文本结果。
    @PostMapping("/{id}/plan")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void completePlan(@PathVariable UUID id,@RequestHeader("X-AI-Job-Lease") UUID lease,@Valid @RequestBody PlanResult result) {
        service.completePlan(id,lease,result.text(),result.copy(),result.renderPrompt());
    }

    @PostMapping(value="/{id}/complete",consumes=MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void complete(@PathVariable UUID id,@RequestHeader("X-AI-Job-Lease") UUID lease,
                  @RequestParam MultipartFile png,@RequestParam(required=false) MultipartFile psd) {
        service.complete(id,lease,png,psd);
    }

    @PostMapping("/{id}/failed")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void fail(@PathVariable UUID id,@RequestHeader("X-AI-Job-Lease") UUID lease,@RequestParam(defaultValue="WORKER_FAILED") String reason) {
        service.fail(id,lease,reason);
    }
}
