package com.runshang.ops.project;

import com.runshang.ops.common.api.ApiResponse;
import com.runshang.ops.common.web.RequestIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.web.bind.annotation.*;

/** 执行 API 只接收固定业务输入；服务层在事务锁后复核项目范围及成员分配。 */
@RestController
@RequestMapping("/api/v1/projects")
public class ProjectExecutionController {
    private final ProjectLifecycleService lifecycle;
    private final ProjectExecutionService execution;
    private final ProjectRiskService risks;
    private final HttpServletRequest request;
    public ProjectExecutionController(ProjectLifecycleService lifecycle,ProjectExecutionService execution,ProjectRiskService risks,HttpServletRequest request) {
        this.lifecycle=lifecycle; this.execution=execution; this.risks=risks; this.request=request;
    }
    private ApiResponse<Object> result(Object data) { return ApiResponse.success(data,RequestIdFilter.current(request)); }
    @GetMapping("/{id}/confirmation") public ApiResponse<Object> confirmation(@PathVariable UUID id) { return result(lifecycle.options(id)); }
    @PostMapping("/{id}/confirmers") public ApiResponse<Object> confirmer(@PathVariable UUID id,@Valid @RequestBody ProjectRequests.ConfirmerInput input) { lifecycle.addConfirmer(id,input); return result(null); }
    @PostMapping("/{id}/transition") public ApiResponse<Object> transition(@PathVariable UUID id,@Valid @RequestBody ExecutionRequests.Transition input) { lifecycle.transition(id,input); return result(null); }
    @GetMapping("/{id}/work") public ApiResponse<Object> work(@PathVariable UUID id,@RequestParam ExecutionRequests.Kind kind,@RequestParam(defaultValue="0") int page) { return result(execution.list(id,kind,page)); }
    @GetMapping("/{id}/work-options") public ApiResponse<Object> options(@PathVariable UUID id) { return result(execution.options(id)); }
    @PostMapping("/{id}/work") public ApiResponse<Object> create(@PathVariable UUID id,@Valid @RequestBody ExecutionRequests.Work input) { return result(execution.save(id,null,input)); }
    // 反馈使用独立输入边界，正式计划与问题转任务继续由项目管理者授权。
    @PostMapping("/{id}/issue-feedback") public ApiResponse<Object> report(@PathVariable UUID id,@Valid @RequestBody ExecutionRequests.IssueReport input) { return result(execution.reportIssue(id,input)); }
    @PostMapping("/{id}/work/{work}/task") public ApiResponse<Object> issueTask(@PathVariable UUID id,@PathVariable UUID work,@Valid @RequestBody ExecutionRequests.Work input) { return result(execution.taskFromIssue(id,work,input)); }
    @PutMapping("/{id}/work/{work}") public ApiResponse<Object> save(@PathVariable UUID id,@PathVariable UUID work,@Valid @RequestBody ExecutionRequests.Work input) { return result(execution.save(id,work,input)); }
    @PostMapping("/{id}/work/{work}/progress") public ApiResponse<Object> progress(@PathVariable UUID id,@PathVariable UUID work,@Valid @RequestBody ExecutionRequests.Progress input) { execution.progress(id,work,input); return result(null); }
    @GetMapping("/{id}/work/{work}/logs") public ApiResponse<Object> logs(@PathVariable UUID id,@PathVariable UUID work,@RequestParam(defaultValue="0") int page) { return result(execution.logs(id,work,page)); }
    @PostMapping("/{id}/work/{work}/logs") public ApiResponse<Object> log(@PathVariable UUID id,@PathVariable UUID work,@Valid @RequestBody ExecutionRequests.Log input) { execution.log(id,work,input); return result(null); }
    @GetMapping("/{id}/indicators") public ApiResponse<Object> indicators(@PathVariable UUID id,@RequestParam(defaultValue="0") int page) { return result(execution.indicators(id,page)); }
    @PostMapping("/{id}/indicators") public ApiResponse<Object> indicator(@PathVariable UUID id,@Valid @RequestBody ExecutionRequests.Indicator input) { return result(execution.indicator(id,null,input)); }
    @PutMapping("/{id}/indicators/{indicator}") public ApiResponse<Object> indicator(@PathVariable UUID id,@PathVariable UUID indicator,@Valid @RequestBody ExecutionRequests.Indicator input) { return result(execution.indicator(id,indicator,input)); }
    @GetMapping("/{id}/execution-overview") public ApiResponse<Object> overview(@PathVariable UUID id,@RequestParam(defaultValue="0") int page) { return result(risks.overview(id,page)); }
    @GetMapping("/workspace") public ApiResponse<Object> workspace(@RequestParam(defaultValue="") String status,@RequestParam(defaultValue="") String priority,@RequestParam(defaultValue="") String deadline,@RequestParam(required=false) UUID projectId,@RequestParam(defaultValue="0") int page) { return result(risks.workspace(status,priority,deadline,projectId,page)); }
}
