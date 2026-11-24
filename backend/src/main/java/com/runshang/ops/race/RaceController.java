package com.runshang.ops.race;

import com.runshang.ops.common.api.ApiResponse;
import com.runshang.ops.common.web.RequestIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

/** 内部员工控制与显示使用同一场次接口；全部响应禁止缓存，短时文件地址不进入公共页面或浏览器存储。 */
@Validated
@RestController
@RequestMapping("/api/v1/races")
public class RaceController {
    private final RaceService races;
    private final RaceFileService files;
    private final HttpServletRequest request;
    public RaceController(RaceService races,RaceFileService files,HttpServletRequest request) { this.races=races; this.files=files; this.request=request; }
    private ResponseEntity<ApiResponse<Object>> result(Object data) { return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(ApiResponse.success(data,RequestIdFilter.current(request))); }
    // 旧调用保留默认 25 条；条数上限与授权范围在服务边界复核，不能由页面绕过。
    @GetMapping public ResponseEntity<ApiResponse<Object>> list(@RequestParam(defaultValue="") String search,@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="25") int pageSize) { return result(races.list(search,page,pageSize)); }
    @PostMapping public ResponseEntity<ApiResponse<Object>> create(@Valid @RequestBody RaceService.Input input) { return result(races.create(input)); }
    @GetMapping("/file-policy") public ResponseEntity<ApiResponse<Object>> policy() { return result(files.policy()); }
    @GetMapping("/{id}") public ResponseEntity<ApiResponse<Object>> detail(@PathVariable UUID id) { return result(races.detail(id)); }
    @GetMapping("/{id}/history") public ResponseEntity<ApiResponse<Object>> history(@PathVariable UUID id) { return result(races.history(id)); }
    // 布局写入复用场次管理权限与并发版本检查，播放地址只负责选择哪一块屏。
    @PutMapping("/{id}/layouts") public ResponseEntity<ApiResponse<Object>> layouts(@PathVariable UUID id,@Valid @RequestBody RaceService.LayoutInput input) { return result(races.layouts(id,input)); }
    // 播放端通过已有场次读取接口得到模式，只允许管理者发起切换。
    @PutMapping("/{id}/presentation") public ResponseEntity<ApiResponse<Object>> presentation(@PathVariable UUID id,@Valid @RequestBody RaceService.PresentationInput input) { return result(races.presentation(id,input)); }
    @PutMapping("/{id}") public ResponseEntity<ApiResponse<Object>> update(@PathVariable UUID id,@Valid @RequestBody RaceService.Input input) { return result(races.update(id,input)); }
    // 点名授权与删除分别复核管理员/管理者权限及修订号，复用场次事务与统一禁止缓存响应。
    @GetMapping("/{id}/viewers") public ResponseEntity<ApiResponse<Object>> viewers(@PathVariable UUID id) { return result(races.viewers(id)); }
    @PutMapping("/{id}/viewers") public ResponseEntity<ApiResponse<Object>> viewers(@PathVariable UUID id,@Valid @RequestBody RaceService.ViewersInput input) { return result(races.saveViewers(id,input)); }
    @DeleteMapping("/{id}") public ResponseEntity<ApiResponse<Object>> delete(@PathVariable UUID id,@Valid @RequestBody RaceService.DeleteInput input) { races.delete(id,input); return result(null); }
    @PostMapping("/{id}/commands") public ResponseEntity<ApiResponse<Object>> command(@PathVariable UUID id,@Valid @RequestBody RaceService.Command input) { return result(races.command(id,input)); }
    @PostMapping("/{id}/backgrounds/{screen}") public ResponseEntity<ApiResponse<Object>> upload(@PathVariable UUID id,@PathVariable String screen,@RequestParam @Min(0) long revision,@RequestParam MultipartFile file) { return result(files.upload(id,screen,revision,file)); }
    @DeleteMapping("/{id}/backgrounds/{screen}") public ResponseEntity<ApiResponse<Object>> clear(@PathVariable UUID id,@PathVariable String screen,@RequestParam @Min(0) long revision) { return result(races.background(id,screen,null,revision)); }
    @PostMapping("/{id}/backgrounds/{file}/preview") public ResponseEntity<ApiResponse<Object>> preview(@PathVariable UUID id,@PathVariable UUID file) { return result(files.preview(id,file)); }
}
