package com.runshang.ops.race;

import com.runshang.ops.common.api.ApiResponse;
import com.runshang.ops.common.web.RequestIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.http.ResponseEntity.BodyBuilder;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/** 赛事操作入口，计分、展示与授权规则在业务服务统一执行。 */
@Validated
@RestController
@RequestMapping("/api/v1/races")
public class RaceController {
    private final RaceService races;
    private final RaceFileService files;
    private final HttpServletRequest request;

    public RaceController(RaceService races, RaceFileService files, HttpServletRequest request) {
        this.races = races;
        this.files = files;
        this.request = request;
    }

    private ResponseEntity<ApiResponse<Object>> result(Object data) {
        return ((BodyBuilder)ResponseEntity.ok().cacheControl(CacheControl.noStore())).body(ApiResponse.success(data, RequestIdFilter.current(this.request)));
    }

    @GetMapping
    public ResponseEntity<ApiResponse<Object>> list(@RequestParam(defaultValue = "") String search, @RequestParam(defaultValue = "0") int page) {
        return this.result(this.races.list(search, page));
    }

    @PostMapping
    public ResponseEntity<ApiResponse<Object>> create(@Valid @RequestBody RaceService.Input input) {
        return this.result(this.races.create(input));
    }

    @GetMapping("/file-policy")
    public ResponseEntity<ApiResponse<Object>> policy() {
        return this.result(this.files.policy());
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<Object>> detail(@PathVariable UUID id) {
        return this.result(this.races.detail(id));
    }

    @GetMapping("/{id}/history")
    public ResponseEntity<ApiResponse<Object>> history(@PathVariable UUID id) {
        return this.result(this.races.history(id));
    }

    @PutMapping("/{id}/layouts")
    public ResponseEntity<ApiResponse<Object>> layouts(@PathVariable UUID id, @Valid @RequestBody RaceService.LayoutInput input) {
        return this.result(this.races.layouts(id, input));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<Object>> update(@PathVariable UUID id, @Valid @RequestBody RaceService.Input input) {
        return this.result(this.races.update(id, input));
    }

    @GetMapping("/{id}/viewers")
    public ResponseEntity<ApiResponse<Object>> viewers(@PathVariable UUID id) {
        return this.result(this.races.viewers(id));
    }

    @PutMapping("/{id}/viewers")
    public ResponseEntity<ApiResponse<Object>> viewers(@PathVariable UUID id, @Valid @RequestBody RaceService.ViewersInput input) {
        return this.result(this.races.saveViewers(id, input));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<ApiResponse<Object>> delete(@PathVariable UUID id, @Valid @RequestBody RaceService.DeleteInput input) {
        this.races.delete(id, input);
        return this.result(null);
    }

    @PostMapping("/{id}/commands")
    public ResponseEntity<ApiResponse<Object>> command(@PathVariable UUID id, @Valid @RequestBody RaceService.Command input) {
        return this.result(this.races.command(id, input));
    }

    @PostMapping("/{id}/backgrounds/{screen}")
    public ResponseEntity<ApiResponse<Object>> upload(
        @PathVariable UUID id, @PathVariable String screen, @RequestParam @Min(0L) long revision, @RequestParam MultipartFile file
    ) {
        return this.result(this.files.upload(id, screen, revision, file));
    }

    @DeleteMapping("/{id}/backgrounds/{screen}")
    public ResponseEntity<ApiResponse<Object>> clear(@PathVariable UUID id, @PathVariable String screen, @RequestParam @Min(0L) long revision) {
        return this.result(this.races.background(id, screen, null, revision));
    }

    @PostMapping("/{id}/backgrounds/{file}/preview")
    public ResponseEntity<ApiResponse<Object>> preview(@PathVariable UUID id, @PathVariable UUID file) {
        return this.result(this.files.preview(id, file));
    }
}
