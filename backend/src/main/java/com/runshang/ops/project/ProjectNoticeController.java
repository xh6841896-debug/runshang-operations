package com.runshang.ops.project;

import com.runshang.ops.common.api.ApiResponse;
import com.runshang.ops.common.web.RequestIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.UUID;
import org.springframework.web.bind.annotation.*;

/** 站内阅读操作不发送邮件或任何外部消息。 */
@RestController
@RequestMapping("/api/v1/projects/notices")
public class ProjectNoticeController {
    public record Mark(UUID projectId,@NotNull UUID itemId,@NotBlank @Size(max=40) String kind,@Min(0) @Max(100000) int page,boolean read,
            @NotNull @Size(max=20) String status,@NotNull @Size(max=20) String priority,@NotNull @Size(max=20) String deadline) {}
    private final ProjectNoticeService service; private final HttpServletRequest request;
    public ProjectNoticeController(ProjectNoticeService service,HttpServletRequest request) { this.service=service; this.request=request; }
    @GetMapping public ApiResponse<Object> list(@RequestParam(defaultValue="") String status,@RequestParam(defaultValue="") String priority,@RequestParam(defaultValue="") String deadline,@RequestParam(required=false) UUID projectId,@RequestParam(defaultValue="0") int page) { return ApiResponse.success(service.workspace(status,priority,deadline,projectId,page),RequestIdFilter.current(request)); }
    @PostMapping public ApiResponse<Object> mark(@Valid @RequestBody Mark input) { service.mark(input.projectId(),input.itemId(),input.kind(),input.page(),input.read(),input.status(),input.priority(),input.deadline()); return ApiResponse.success(null,RequestIdFilter.current(request)); }
}
