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

/** 企业主档导入单独限制管理员，不能通过普通名单导入隐式创建或修改共享资源。 */
@RestController
@PreAuthorize("hasRole('SYSTEM_ADMIN') and hasAuthority('project:read')")
@RequestMapping("/api/v1/resources/imports")
public class EnterpriseImportController {
    private final ExcelImportService service; private final SpreadsheetLayoutService layouts; private final HttpServletRequest request;
    public EnterpriseImportController(ExcelImportService service,HttpServletRequest request,SpreadsheetLayoutService layouts) { this.layouts=layouts;this.service=service; this.request=request; }
    @PostMapping(consumes="multipart/form-data") public ApiResponse<Object> preview(@RequestPart MultipartFile file) { return ApiResponse.success(service.preview(null,null,"ENTERPRISE",null,file),RequestIdFilter.current(request)); }
    @PostMapping("/commit") public ApiResponse<Object> commit(@Valid @RequestBody ExcelImportController.Commit input) {
        var results=new ArrayList<Map<String,Object>>();
        for (int row:input.rows().stream().sorted().toList()) {
            try { results.add(Map.of("row",row,"success",true,"id",service.apply(null,input.batchId(),row,input.duplicatesConfirmed(),input.reason()))); }
            catch (ApiException e) { if (e.status().value()==401 || e.status().value()==403 || e.status().is5xxServerError()) throw e; results.add(Map.of("row",row,"success",false,"error",e.getMessage())); }
            catch (org.springframework.dao.DataIntegrityViolationException e) { results.add(Map.of("row",row,"success",false,"error","企业代码已存在，请关联或合并现有企业")); }
        }
        return ApiResponse.success(results,RequestIdFilter.current(request));
    }
    @PostMapping("/template") public ResponseEntity<byte[]> template() throws IOException {
        try (var workbook=new XSSFWorkbook(); var bytes=new ByteArrayOutputStream()) {
            var preferences=layouts.get("ENTERPRISE").configuration();
            new SpreadsheetStyle(workbook,preferences.rowHeight()).header(workbook.createSheet("企业导入模板"),layouts.columns("ENTERPRISE",ExcelImportMapper.headers("ENTERPRISE",null),true,null),preferences.headerHeight());
            workbook.write(bytes);
            return ResponseEntity.ok().header("Cache-Control","no-store").header("Content-Type","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet").header("Content-Disposition","attachment; filename=enterprises.xlsx").body(bytes.toByteArray());
        }
    }
}
