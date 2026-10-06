package com.runshang.ops.project;

import com.runshang.ops.common.api.ApiResponse;
import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.common.web.RequestIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

/** 提交仅接受预览行号，不能用客户端替换已扫描的数据；逐行返回成功或可修正的错误。 */
@RestController
@RequestMapping("/api/v1/projects/{project}/imports")
public class ExcelImportController {
    public record Commit(@NotNull UUID batchId,@NotNull @Size(min=1,max=500) Set<@NotNull @Min(2) @Max(501) Integer> rows,boolean duplicatesConfirmed,@NotBlank @Size(max=1000) String reason) {}
    private final ExcelImportService service; private final HttpServletRequest request;
    public ExcelImportController(ExcelImportService service,HttpServletRequest request) { this.service=service; this.request=request; }
    @PostMapping(consumes="multipart/form-data") public ApiResponse<Object> preview(@PathVariable UUID project,@RequestParam UUID activityId,@RequestParam String kind,@RequestParam(required=false) UUID subjectId,@RequestPart MultipartFile file) { return ApiResponse.success(service.preview(project,activityId,kind,subjectId,file),RequestIdFilter.current(request)); }
    @PostMapping("/commit") public ApiResponse<Object> commit(@PathVariable UUID project,@Valid @RequestBody Commit input) {
        List<Map<String,Object>> results=new ArrayList<>();
        for (int row:input.rows().stream().sorted().toList()) {
            try { results.add(Map.of("row",row,"success",true,"id",service.apply(project,input.batchId(),row,input.duplicatesConfirmed(),input.reason()))); }
            catch (ApiException e) { if (e.status().is4xxClientError() && e.status().value()!=401 && e.status().value()!=403) results.add(Map.of("row",row,"success",false,"error",e.getMessage())); else throw e; }
            catch (org.springframework.dao.DataIntegrityViolationException e) { results.add(Map.of("row",row,"success",false,"error","记录冲突，请核对关联数据")); }
        }
        return ApiResponse.success(results,RequestIdFilter.current(request));
    }
}
