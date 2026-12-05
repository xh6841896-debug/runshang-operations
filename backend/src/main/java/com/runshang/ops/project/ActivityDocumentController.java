package com.runshang.ops.project;

import jakarta.validation.Valid;
import java.util.Locale;
import java.util.UUID;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

/** 会话、CSRF 与项目导出权限沿用现有二进制下载边界。 */
@RestController
@RequestMapping("/api/v1/projects/{project}/activities/{activity}/documents")
public class ActivityDocumentController {
    private final ActivityDocumentService documents;

    public ActivityDocumentController(ActivityDocumentService documents) { this.documents = documents; }

    @PostMapping("/{kind}")
    public ResponseEntity<byte[]> download(@PathVariable UUID project, @PathVariable UUID activity,
            @PathVariable ActivityDocumentService.Kind kind,
            @Valid @RequestBody(required=false) ActivityDocumentService.Options options) {
        return ResponseEntity.ok().header("Cache-Control","no-store").header("Content-Disposition",
                "attachment; filename="+kind.name().toLowerCase(Locale.ROOT)+".docx")
            .contentType(MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.wordprocessingml.document"))
            .body(documents.download(project, activity, kind, options));
    }
}
