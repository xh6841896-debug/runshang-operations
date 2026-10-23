package com.runshang.ops.project;

import com.runshang.ops.common.api.ApiResponse;
import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.common.web.RequestIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.ArrayList;
import java.util.Map;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.ResponseEntity;
import org.springframework.http.ResponseEntity.BodyBuilder;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/** 企业导入维持文件扫描与权限边界，并使用员工的表格布局。 */
@RestController
@PreAuthorize("hasRole('SYSTEM_ADMIN') and hasAuthority('project:read')")
@RequestMapping("/api/v1/resources/imports")
public class EnterpriseImportController {
    private final ExcelImportService service;
    private final SpreadsheetLayoutService layouts;
    private final HttpServletRequest request;

    public EnterpriseImportController(ExcelImportService service, HttpServletRequest request, SpreadsheetLayoutService layouts) {
        this.layouts = layouts;
        this.service = service;
        this.request = request;
    }

    @PostMapping(consumes = "multipart/form-data")
    public ApiResponse<Object> preview(@RequestPart MultipartFile file) {
        return ApiResponse.success(this.service.preview(null, null, "ENTERPRISE", null, file), RequestIdFilter.current(this.request));
    }

    @PostMapping("/commit")
    public ApiResponse<Object> commit(@Valid @RequestBody ExcelImportController.Commit input) {
        ArrayList<Map<String, Object>> results = new ArrayList<>();

        for (int row : input.rows().stream().sorted().toList()) {
            try {
                results.add(Map.of("row", row, "success", true, "id", this.service.apply(null, input.batchId(), row, input.duplicatesConfirmed(), input.reason())));
            } catch (ApiException e) {
                if (e.status().value() == 401 || e.status().value() == 403 || e.status().is5xxServerError()) {
                    throw e;
                }

                results.add(Map.of("row", row, "success", false, "error", e.getMessage()));
            } catch (DataIntegrityViolationException e) {
                results.add(Map.of("row", row, "success", false, "error", "企业代码已存在，请关联或合并现有企业"));
            }
        }

        return ApiResponse.success(results, RequestIdFilter.current(this.request));
    }

    @PostMapping("/template")
    public ResponseEntity<byte[]> template() throws IOException {
        XSSFWorkbook workbook = new XSSFWorkbook();

        ResponseEntity var4;
        try (ByteArrayOutputStream bytes = new ByteArrayOutputStream()) {
            SpreadsheetLayoutService.Configuration preferences = this.layouts.get("ENTERPRISE").configuration();
            new SpreadsheetStyle(workbook, preferences.rowHeight())
                .header(
                    workbook.createSheet("企业导入模板"),
                    this.layouts.columns("ENTERPRISE", ExcelImportMapper.headers("ENTERPRISE", null), true, null),
                    preferences.headerHeight()
                );
            workbook.write(bytes);
            var4 = ((BodyBuilder)((BodyBuilder)((BodyBuilder)ResponseEntity.ok().header("Cache-Control", new String[]{"no-store"}))
                        .header("Content-Type", new String[]{"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}))
                    .header("Content-Disposition", new String[]{"attachment; filename=enterprises.xlsx"}))
                .body(bytes.toByteArray());
        } catch (Throwable var8) {
            try {
                workbook.close();
            } catch (Throwable var5) {
                var8.addSuppressed(var5);
            }

            throw var8;
        }

        workbook.close();
        return var4;
    }
}
