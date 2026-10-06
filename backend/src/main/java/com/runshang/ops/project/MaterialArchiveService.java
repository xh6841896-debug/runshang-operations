package com.runshang.ops.project;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.identity.management.ProjectDirectory;
import com.runshang.ops.project.files.PrivateObjectStore;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.*;
import java.util.zip.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/** 结构化验收包仅收录定稿版本，清单明确缺失项；导出同样使用项目范围及同事务审计。 */
@Service
@Transactional
@PreAuthorize("hasAuthority('project:read')")
public class MaterialArchiveService {
    private final TransactionTemplate transactions;
    private final JdbcTemplate jdbc;
    private final ProjectDirectory directory;
    private final ProjectService projects;
    private final PrivateObjectStore store;
    private final ProjectAudit audit;
    private final ObjectMapper mapper;
    public MaterialArchiveService(JdbcTemplate jdbc,ProjectDirectory directory,ProjectService projects,PrivateObjectStore store,ProjectAudit audit,ObjectMapper mapper,PlatformTransactionManager transactionManager) {
        this.jdbc=jdbc; this.directory=directory; this.projects=projects; this.store=store; this.audit=audit; this.mapper=mapper; this.transactions=new TransactionTemplate(transactionManager);
    }
    private record Snapshot(List<Map<String,Object>> files, Map<String,Object> manifest, long size) {}
    /** 文件清单在短事务内快照，网络读取在事务外；返回前重验授权并记录审计。 */
    @Transactional(propagation=Propagation.NOT_SUPPORTED)
    public byte[] export(UUID project) {
        var snapshot=Objects.requireNonNull(transactions.execute(tx -> snapshot(project)));
        var files=snapshot.files(); var manifest=snapshot.manifest(); long size=snapshot.size();
        return build(project,files,manifest,size);
    }
    private Snapshot snapshot(UUID project) {
        directory.lockForProjectWrite(); jdbc.queryForList("SELECT id FROM project_record WHERE id=? FOR UPDATE",project);
        var p=projects.require(project);
        var files=jdbc.queryForList("""
            SELECT m.id,m.name,m.directory_name,m.supplementary,f.filename,f.object_key,f.size_bytes,f.sha256
            FROM project_material m JOIN material_file_version f ON f.id=m.final_version_id AND f.material_id=m.id AND f.project_id=m.project_id
            WHERE m.project_id=? ORDER BY m.directory_name,m.id
            """,project);
        long size=files.stream().mapToLong(f -> ((Number)f.get("size_bytes")).longValue()).sum();
        if (size>100*1024*1024L || files.size()>2000) throw new ApiException("ARCHIVE_LIMIT","材料包超过 100MB 或 2000 个文件，请按材料项分别下载",HttpStatus.BAD_REQUEST);
        Map<String,Object> manifest=new LinkedHashMap<>();
        manifest.put("generatedAt",Instant.now().toString()); manifest.put("project",p);
        manifest.put("scope","当前项目全部清单及当前定稿版本；未定稿版本不计入验收文件，关闭后补充材料单独归档");
        manifest.put("materials",jdbc.queryForList("SELECT id,name,required,status,directory_name,material_date,supplement_reason,exemption_reason,final_version_id FROM project_material WHERE project_id=? ORDER BY created_at,id",project));
        manifest.put("indicators",jdbc.queryForList("SELECT name,unit,target,actual,calculation,explanation FROM project_indicator WHERE project_id=? ORDER BY created_at,id",project));
        manifest.put("work",jdbc.queryForList("SELECT id,kind,name,status,progress,result FROM project_work WHERE project_id=? ORDER BY created_at,id",project));
        return new Snapshot(files,manifest,size);
    }
    private byte[] build(UUID project,List<Map<String,Object>> files,Map<String,Object> manifest,long size) {
        try (var bytes=new ByteArrayOutputStream(); var zip=new ZipOutputStream(bytes,StandardCharsets.UTF_8)) {
            zip.putNextEntry(new ZipEntry("材料清单与统计.json")); zip.write(mapper.writerWithDefaultPrettyPrinter().writeValueAsBytes(manifest)); zip.closeEntry();
            for (var file:files) {
                byte[] content=store.read((String)file.get("object_key"),((Number)file.get("size_bytes")).longValue());
                if (!MaterialFileService.hash(content).equals(file.get("sha256"))) throw new ApiException("FILE_INTEGRITY_FAILED","材料校验失败，已中止导出，请联系管理员",HttpStatus.CONFLICT);
                String folder=Boolean.TRUE.equals(file.get("supplementary"))?"关闭后补充材料":(String)file.get("directory_name");
                // UUID 子目录防止重名覆盖；所有路径再次归一化，不能生成 ZIP 路径穿越条目。
                zip.putNextEntry(new ZipEntry(segment(folder)+"/"+file.get("id")+"/"+segment((String)file.get("filename"))));
                zip.write(content); zip.closeEntry();
            }
            zip.finish();
            transactions.executeWithoutResult(tx -> {
            directory.lockForProjectWrite(); jdbc.queryForList("SELECT id FROM project_record WHERE id=? FOR UPDATE",project); projects.require(project);
            audit.record("MATERIAL_ARCHIVE_EXPORT","project",project,project,"导出结构化验收材料包",null,Map.of("files",files.size(),"bytes",size));
            });
            return bytes.toByteArray();
        } catch (java.io.IOException e) { throw new ApiException("ARCHIVE_FAILED","材料包生成失败",HttpStatus.SERVICE_UNAVAILABLE); }
    }
    private String segment(String value) {
        String safe=value.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}\\p{Cf}]","_").replace("..","_");
        return safe.isBlank()?"材料":safe;
    }
}
