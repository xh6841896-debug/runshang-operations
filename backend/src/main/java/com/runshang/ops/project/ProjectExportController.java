package com.runshang.ops.project;

import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

/** 导出通过 POST 保留 CSRF 与审计边界，敏感报表禁止浏览器及代理缓存。 */
@RestController
@RequestMapping("/api/v1/projects/{project}/export")
public class ProjectExportController {
    private final ProjectExportService service;
    public ProjectExportController(ProjectExportService service) { this.service=service; }
    @PostMapping public ResponseEntity<byte[]> export(@PathVariable UUID project,@RequestParam String kind,@RequestParam(required=false) UUID activityId,@RequestParam(required=false) UUID subjectId,@RequestParam(defaultValue="false") boolean template,@RequestParam(defaultValue="") String search,@RequestParam(defaultValue="") String status) {
        return ResponseEntity.ok().header("Cache-Control","no-store").header("Content-Type","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
                .header("Content-Disposition","attachment; filename=report.xlsx").body(service.export(project,activityId,kind,subjectId,template,search,status));
    }
}
