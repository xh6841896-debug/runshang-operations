package com.runshang.ops.project;

import com.runshang.ops.common.api.ApiResponse;
import com.runshang.ops.common.web.RequestIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.web.bind.annotation.*;

/** 内部员工管理题目、发布入口及查看结果；公开填写使用独立且不返回答卷的接口。 */
@RestController
@RequestMapping("/api/v1/projects/{project}/activities/{activity}/surveys")
public class EvaluationController {
    private final EvaluationService service; private final PublicSurveyService publicSurveys; private final HttpServletRequest request;
    public EvaluationController(EvaluationService service,PublicSurveyService publicSurveys,HttpServletRequest request) { this.service=service;this.publicSurveys=publicSurveys; this.request=request; }
    private ApiResponse<Object> result(Object value) { return ApiResponse.success(value,RequestIdFilter.current(request)); }
    @GetMapping("/{id}/publication") public ApiResponse<Object> publication(@PathVariable UUID project,@PathVariable UUID activity,@PathVariable UUID id){return result(publicSurveys.publication(project,activity,id));}
    @PostMapping("/{id}/publication") public ApiResponse<Object> publish(@PathVariable UUID project,@PathVariable UUID activity,@PathVariable UUID id,@Valid @RequestBody PublicSurveyService.Publication input){return result(publicSurveys.publish(project,activity,id,input));}
    @GetMapping public ApiResponse<Object> list(@PathVariable UUID project,@PathVariable UUID activity) { return result(service.list(project,activity)); }
    @PostMapping public ApiResponse<Object> create(@PathVariable UUID project,@PathVariable UUID activity,@Valid @RequestBody EvaluationRequests.Survey input) { return result(service.survey(project,activity,null,input)); }
    @PutMapping("/{id}") public ApiResponse<Object> save(@PathVariable UUID project,@PathVariable UUID activity,@PathVariable UUID id,@Valid @RequestBody EvaluationRequests.Survey input) { return result(service.survey(project,activity,id,input)); }
    @GetMapping("/{id}/responses") public ApiResponse<Object> responses(@PathVariable UUID project,@PathVariable UUID activity,@PathVariable UUID id,@RequestParam(defaultValue="0") int page) { return result(service.results(project,activity,id,page)); }
    @PostMapping("/{id}/responses") public ApiResponse<Object> response(@PathVariable UUID project,@PathVariable UUID activity,@PathVariable UUID id,@Valid @RequestBody EvaluationRequests.Response input) { return result(service.response(project,activity,id,input)); }
    @PostMapping("/{id}/feedback") public ApiResponse<Object> feedback(@PathVariable UUID project,@PathVariable UUID activity,@PathVariable UUID id,@Valid @RequestBody EvaluationRequests.Feedback input) { service.feedback(project,activity,id,input); return result(null); }
}
