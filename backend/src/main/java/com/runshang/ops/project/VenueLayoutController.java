package com.runshang.ops.project;

import com.fasterxml.jackson.databind.JsonNode;
import com.runshang.ops.common.api.ApiResponse;
import com.runshang.ops.common.web.RequestIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.http.MediaType;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

/** 共用场地编辑与活动快照接口均要求员工会话，权限与修订冲突在服务层复核。 */
@RestController
@RequestMapping("/api/v1")
public class VenueLayoutController {
    private final VenueVisualAssetService visuals;private final VenueLayoutService layouts; private final VenueDeepSeekService deepSeek; private final HttpServletRequest request;
    public VenueLayoutController(VenueLayoutService layouts,VenueDeepSeekService deepSeek,HttpServletRequest request,VenueVisualAssetService visuals) { this.visuals=visuals;this.layouts=layouts; this.deepSeek=deepSeek; this.request=request; }
    @GetMapping("/resources/{venue}/layout")
    public ApiResponse<VenueLayoutService.View> get(@PathVariable UUID venue) { return ok(layouts.get(venue)); }
    @PutMapping("/resources/{venue}/layout")
    public ApiResponse<VenueLayoutService.View> save(@PathVariable UUID venue,@Valid @RequestBody VenueLayoutService.SaveInput input) { return ok(layouts.save(venue,input)); }
    @PostMapping("/resources/{venue}/layout/templates")
    public ApiResponse<UUID> template(@PathVariable UUID venue,@Valid @RequestBody VenueLayoutService.TemplateInput input) { return ok(layouts.template(venue,input)); }
    @GetMapping("/projects/{project}/activities/{activity}/venue-layout")
    public ApiResponse<VenueLayoutService.View> activity(@PathVariable UUID project,@PathVariable UUID activity,@RequestParam(required=false) UUID venueId) { return ok(layouts.activity(project,activity,venueId)); }
    @PutMapping("/projects/{project}/activities/{activity}/venue-layout")
    public ApiResponse<VenueLayoutService.View> saveActivity(@PathVariable UUID project,@PathVariable UUID activity,@Valid @RequestBody VenueLayoutService.ActivityInput input) { return ok(layouts.saveActivity(project,activity,input)); }
    @GetMapping("/venue-layout/deepseek")
    @PreAuthorize("hasAnyAuthority('resource:manage','project:read')")
    public ApiResponse<Boolean> modelAvailable() { return ok(deepSeek.available()); }
    @PostMapping(value="/venue-layout/deepseek",consumes=MediaType.MULTIPART_FORM_DATA_VALUE)
    public ApiResponse<JsonNode> analyze(@RequestParam UUID venueId,@RequestParam(required=false) UUID project,
            @RequestParam(required=false) UUID activity,@RequestPart("drawing") MultipartFile drawing) {
        layouts.authorizeModelAnalysis(venueId,project,activity);
        return ok(deepSeek.analyze(drawing));
    }
    /** 素材与当前场地/活动同域授权，响应不包含存储键或永久公开地址。 */
    @PostMapping(value="/venue-layout/visuals",consumes=MediaType.MULTIPART_FORM_DATA_VALUE)
    public ApiResponse<java.util.Map<String,Object>> visualUpload(@RequestParam UUID venueId,@RequestParam(required=false) UUID project,@RequestParam(required=false) UUID activity,@RequestPart("image") MultipartFile image){return ok(visuals.upload(venueId,project,activity,image));}
    @GetMapping("/venue-layout/visuals/{id}")
    public ApiResponse<java.util.Map<String,Object>> visualPreview(@PathVariable UUID id,@RequestParam UUID venueId,@RequestParam(required=false) UUID project,@RequestParam(required=false) UUID activity){return ok(visuals.preview(venueId,project,activity,id));}
    private <T> ApiResponse<T> ok(T value) { return ApiResponse.success(value,RequestIdFilter.current(request)); }
}
