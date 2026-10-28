package com.runshang.ops.project;

import com.runshang.ops.common.api.ApiResponse;
import com.runshang.ops.common.web.RequestIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.PositiveOrZero;
import java.util.UUID;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

/** 议程入口继承项目、活动和讲师上下文；所有关联都由服务端复核来源文件及目标项目。 */
@RestController
@Validated
@RequestMapping("/api/v1")
public class CoursewareController {
    private final CoursewareService service; private final HttpServletRequest request;
    public CoursewareController(CoursewareService service,HttpServletRequest request) { this.service=service; this.request=request; }
    private ApiResponse<Object> result(Object value) { return ApiResponse.success(value,RequestIdFilter.current(request)); }
    @GetMapping("/projects/{project}/activities/{activity}/agenda/{agenda}/courseware")
    public ApiResponse<Object> agenda(@PathVariable UUID project,@PathVariable UUID activity,@PathVariable UUID agenda) { return result(service.agenda(project,activity,agenda)); }
    @PostMapping("/projects/{project}/activities/{activity}/agenda/{agenda}/courseware")
    public ApiResponse<Object> link(@PathVariable UUID project,@PathVariable UUID activity,@PathVariable UUID agenda,@RequestBody @Valid CoursewareService.Link input) { return result(service.link(project,activity,agenda,input)); }
    @PostMapping(value="/projects/{project}/activities/{activity}/agenda/{agenda}/courseware/upload",consumes="multipart/form-data")
    public ApiResponse<Object> upload(@PathVariable UUID project,@PathVariable UUID activity,@PathVariable UUID agenda,@RequestParam @PositiveOrZero long revision,@RequestPart MultipartFile file) { return result(service.upload(project,activity,agenda,revision,file)); }
    @GetMapping("/resources/{lecturer}/courseware/project-files")
    public ApiResponse<Object> projectFiles(@PathVariable UUID lecturer) { return result(service.projectFiles(lecturer)); }
    @GetMapping("/resources/{lecturer}/courseware/summary")
    public ApiResponse<Object> summary(@PathVariable UUID lecturer) { return result(service.summary(lecturer)); }
    @GetMapping("/resources/{lecturer}/courseware/usages")
    public ApiResponse<Object> usages(@PathVariable UUID lecturer,@RequestParam(required=false) UUID resourceFileId,@RequestParam(required=false) UUID materialVersionId) { return result(service.usages(lecturer,resourceFileId,materialVersionId)); }
}
