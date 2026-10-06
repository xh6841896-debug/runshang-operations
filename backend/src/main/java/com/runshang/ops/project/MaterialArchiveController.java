package com.runshang.ops.project;

import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

/** 材料包直接通过已认证响应传输，不生成公开链接，也不写入共享临时目录。 */
@RestController
@RequestMapping("/api/v1/projects/{project}/material-archive")
public class MaterialArchiveController {
    private final MaterialArchiveService service;
    public MaterialArchiveController(MaterialArchiveService service) { this.service=service; }
    @PostMapping public ResponseEntity<byte[]> export(@PathVariable UUID project) {
        return ResponseEntity.ok().header("Cache-Control","no-store").header("Content-Type","application/zip")
                .header("Content-Disposition","attachment; filename=materials-"+project+".zip").body(service.export(project));
    }
}
