package com.runshang.ops.project;

import com.runshang.ops.common.api.ApiResponse;
import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.common.web.RequestIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.io.*;
import java.util.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

/** 共享主档导入单独限制管理员，普通名单导入不能隐式创建或修改共享资源。 */
@RestController
@PreAuthorize("hasRole('SYSTEM_ADMIN') and hasAuthority('project:read') and hasAuthority('resource:read') and hasAuthority('resource:manage')")
@RequestMapping("/api/v1/resources/imports")
public class EnterpriseImportController {
    private final ExcelImportService service; private final SpreadsheetLayoutService layouts; private final HttpServletRequest request;
    public EnterpriseImportController(ExcelImportService service,HttpServletRequest request,SpreadsheetLayoutService layouts) { this.layouts=layouts;this.service=service; this.request=request; }
    @PostMapping(consumes="multipart/form-data") public ApiResponse<Object> preview(@RequestPart MultipartFile file,@RequestParam(defaultValue="ENTERPRISE") String kind) { requireKind(kind); return ApiResponse.success(service.preview(null,null,kind,null,file),RequestIdFilter.current(request)); }
    @PostMapping("/commit") public ApiResponse<Object> commit(@Valid @RequestBody ExcelImportController.Commit input) {
        var results=new ArrayList<Map<String,Object>>();
        for (int row:input.rows().stream().sorted().toList()) {
            try { results.add(Map.of("row",row,"success",true,"id",service.apply(null,input.batchId(),row,input.duplicatesConfirmed(),input.reason()))); }
            catch (ApiException e) { if (e.status().value()==401 || e.status().value()==403 || e.status().is5xxServerError()) throw e; results.add(Map.of("row",row,"success",false,"error",e.getMessage())); }
            catch (org.springframework.dao.DataIntegrityViolationException e) { results.add(Map.of("row",row,"success",false,"error","记录与现有共享资源冲突，请核对后重试")); }
        }
        return ApiResponse.success(results,RequestIdFilter.current(request));
    }
    private void requireKind(String kind) {
        if (!ExcelImportMapper.sharedResource(kind))
            throw new ApiException("IMPORT_KIND","共享资源导入类型无效",org.springframework.http.HttpStatus.BAD_REQUEST);
    }
    @PostMapping("/template") public ResponseEntity<byte[]> template(@RequestParam(defaultValue="ENTERPRISE") String kind) throws IOException {
        requireKind(kind);
        try (var workbook=new XSSFWorkbook(); var bytes=new ByteArrayOutputStream()) {
            var preferences=layouts.get(kind).configuration();
            new SpreadsheetStyle(workbook,preferences.rowHeight()).header(workbook.createSheet("共享资源导入模板"),layouts.columns(kind,ExcelImportMapper.headers(kind,null),true,null),preferences.headerHeight());
            workbook.write(bytes);
            return ResponseEntity.ok().header("Cache-Control","no-store").header("Content-Type","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet").header("Content-Disposition","attachment; filename="+kind.toLowerCase(Locale.ROOT)+".xlsx").body(bytes.toByteArray());
        }
    }
}
