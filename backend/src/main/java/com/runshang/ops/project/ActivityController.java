package com.runshang.ops.project;

import com.runshang.ops.common.api.ApiResponse;
import com.runshang.ops.common.web.RequestIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.web.bind.annotation.*;

/** 专用模块接口不依赖前端菜单显隐，每条调用均由服务执行模块与项目授权。 */
@RestController
@RequestMapping("/api/v1/projects/{project}")
public class ActivityController {
    private final ActivityService activities; private final RosterService roster; private final EnterpriseService enterprises; private final HttpServletRequest request;
    public ActivityController(ActivityService activities,RosterService roster,EnterpriseService enterprises,HttpServletRequest request) { this.activities=activities; this.roster=roster; this.enterprises=enterprises; this.request=request; }
    private ApiResponse<Object> result(Object value) { return ApiResponse.success(value,RequestIdFilter.current(request)); }
    @GetMapping("/activities") public ApiResponse<Object> activities(@PathVariable UUID project) { return result(activities.list(project)); }
    @GetMapping("/activities/{activity}") public ApiResponse<Object> activity(@PathVariable UUID project,@PathVariable UUID activity) { return result(activities.detail(project,activity)); }
    @PostMapping("/activities") public ApiResponse<Object> create(@PathVariable UUID project,@Valid @RequestBody ActivityRequests.Activity input) { return result(activities.save(project,null,input)); }
    /** 可选的请求标识供断线重试使用；保留讲师时仍检查排期冲突。 */
    @PostMapping("/activities/{activity}/copy")
    public ApiResponse<Object> copy(@PathVariable UUID project,@PathVariable UUID activity,@Valid @RequestBody ActivityRequests.Activity input,
            @RequestParam(defaultValue="true") boolean keepLecturers,@RequestParam(required=false) UUID copyRequestId) {
        return result(activities.copy(project,activity,input,keepLecturers,copyRequestId));
    }
    @PutMapping("/activities/{activity}") public ApiResponse<Object> save(@PathVariable UUID project,@PathVariable UUID activity,@Valid @RequestBody ActivityRequests.Activity input) { return result(activities.save(project,activity,input)); }
    @PostMapping("/activities/{activity}/state") public ApiResponse<Object> state(@PathVariable UUID project,@PathVariable UUID activity,@Valid @RequestBody ActivityRequests.State input) { activities.state(project,activity,input); return result(null); }
    @PostMapping("/activities/{activity}/agenda") public ApiResponse<Object> agenda(@PathVariable UUID project,@PathVariable UUID activity,@Valid @RequestBody ActivityRequests.Agenda input) { return result(activities.agenda(project,activity,null,input)); }
    @PutMapping("/activities/{activity}/agenda/{id}") public ApiResponse<Object> agenda(@PathVariable UUID project,@PathVariable UUID activity,@PathVariable UUID id,@Valid @RequestBody ActivityRequests.Agenda input) { return result(activities.agenda(project,activity,id,input)); }
    @PutMapping("/activities/{activity}/agenda") public ApiResponse<Object> agendaBatch(@PathVariable UUID project,@PathVariable UUID activity,@Valid @RequestBody ActivityRequests.AgendaBatch input) { return result(activities.agendaBatch(project,activity,input)); }
    @PostMapping("/activities/{activity}/agenda/{id}/confirm") public ApiResponse<Object> confirm(@PathVariable UUID project,@PathVariable UUID activity,@PathVariable UUID id,@Valid @RequestBody ProjectRequests.RevisionInput input) { activities.confirmLecturer(project,activity,id,input); return result(null); }
    /** 取消只变更计划状态，不删除文件和评价历史。 */
    @PostMapping("/activities/{activity}/agenda/{id}/cancel") public ApiResponse<Object> cancelAgenda(@PathVariable UUID project,@PathVariable UUID activity,@PathVariable UUID id,@Valid @RequestBody ProjectRequests.RevisionInput input) { activities.cancelAgenda(project,activity,id,input); return result(null); }
    @GetMapping("/activities/{activity}/roster") public ApiResponse<Object> roster(@PathVariable UUID project,@PathVariable UUID activity,@RequestParam(defaultValue="") String search,@RequestParam(defaultValue="") String status,@RequestParam(defaultValue="0") int page) { return result(roster.list(project,activity,search,status,page)); }
    @PostMapping("/activities/{activity}/roster") public ApiResponse<Object> person(@PathVariable UUID project,@PathVariable UUID activity,@Valid @RequestBody ActivityRequests.Roster input) { return result(roster.save(project,activity,null,input)); }
    @PutMapping("/activities/{activity}/roster/{id}") public ApiResponse<Object> person(@PathVariable UUID project,@PathVariable UUID activity,@PathVariable UUID id,@Valid @RequestBody ActivityRequests.Roster input) { return result(roster.save(project,activity,id,input)); }
    @PostMapping("/activities/{activity}/roster/{id}/state") public ApiResponse<Object> personState(@PathVariable UUID project,@PathVariable UUID activity,@PathVariable UUID id,@Valid @RequestBody ActivityRequests.State input) { roster.state(project,activity,id,input); return result(null); }
    @GetMapping("/activities/{activity}/attendance") public ApiResponse<Object> attendance(@PathVariable UUID project,@PathVariable UUID activity) { return result(roster.attendance(project,activity)); }
    @GetMapping("/activities/{activity}/attendance/{node}/records") public ApiResponse<Object> attendanceRecords(@PathVariable UUID project,@PathVariable UUID activity,@PathVariable UUID node,@RequestParam(defaultValue="") String search,@RequestParam(defaultValue="") String status,@RequestParam(defaultValue="0") int page) { return result(roster.attendanceRecords(project,activity,node,search,status,page)); }
    @PostMapping("/activities/{activity}/attendance") public ApiResponse<Object> node(@PathVariable UUID project,@PathVariable UUID activity,@Valid @RequestBody ActivityRequests.Node input) { return result(roster.node(project,activity,input)); }
    @PostMapping("/activities/{activity}/attendance/{node}") public ApiResponse<Object> mark(@PathVariable UUID project,@PathVariable UUID activity,@PathVariable UUID node,@Valid @RequestBody ActivityRequests.Attendance input) { roster.mark(project,activity,node,input); return result(null); }
    @GetMapping("/enterprise-services") public ApiResponse<Object> services(@PathVariable UUID project) { return result(enterprises.list(project)); }
    @PostMapping("/enterprise-services") public ApiResponse<Object> service(@PathVariable UUID project,@Valid @RequestBody EnterpriseService.Input input) { return result(enterprises.save(project,null,input)); }
    @PutMapping("/enterprise-services/{id}") public ApiResponse<Object> service(@PathVariable UUID project,@PathVariable UUID id,@Valid @RequestBody EnterpriseService.Input input) { return result(enterprises.save(project,id,input)); }
    @PostMapping("/enterprise-services/{id}/task") public ApiResponse<Object> task(@PathVariable UUID project,@PathVariable UUID id,@Valid @RequestBody ProjectRequests.RevisionInput input) { return result(enterprises.task(project,id,input)); }
}
