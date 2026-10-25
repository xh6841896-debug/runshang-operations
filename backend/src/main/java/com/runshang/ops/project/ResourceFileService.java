package com.runshang.ops.project;

import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.identity.management.ProjectDirectory;
import com.runshang.ops.project.files.*;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.multipart.MultipartFile;

/** 共享资源文件只追加；项目只读者仅可访问关联发生时已有的文件，不取得全库访问权。 */
@Service
@Transactional
@PreAuthorize("hasAuthority('project:read')")
public class ResourceFileService {
    private final JdbcTemplate jdbc; private final ProjectDirectory directory; private final ProjectService projects; private final ResourceService resources;
    private final TransactionTemplate transactions;
    private final ProjectAudit audit; private final FileSafety safety; private final PrivateObjectStore store;
    public ResourceFileService(JdbcTemplate jdbc,ProjectDirectory directory,ProjectService projects,ResourceService resources,ProjectAudit audit,FileSafety safety,PrivateObjectStore store,PlatformTransactionManager transactionManager) { this.jdbc=jdbc; this.directory=directory; this.projects=projects; this.resources=resources; this.audit=audit; this.safety=safety; this.store=store; this.transactions=new TransactionTemplate(transactionManager); }
    @PreAuthorize("hasAuthority('resource:read')")
    @Transactional(readOnly=true)
    public List<Map<String,Object>> list(UUID resource) { requireResource(resource); return files(resource,null); }
    @PreAuthorize("hasAuthority('resource:read') and hasAuthority('resource:manage')")
    @Transactional(propagation=Propagation.NOT_SUPPORTED)
    public UUID upload(UUID resource,MultipartFile file,String name,String category,String reason) {
        // 扫描和对象存储不持有数据库锁；发布引用前再次验证资源和员工状态。
        transactions.executeWithoutResult(tx -> { directory.lockForWrite(); resources.require(resource); });
        var clean=safety.prepare(file); UUID id=UUID.randomUUID();
        String key="resources/"+resource+"/"+id; store.put(key,clean.bytes(),clean.type());
        return transactions.execute(tx -> {
        directory.lockForWrite(); resources.require(resource);
        jdbc.update("INSERT INTO resource_file_version(id,resource_id,name,category,object_key,filename,content_type,size_bytes,sha256,description,uploaded_by) VALUES (?,?,?,?,?,?,?,?,?,?,?)",id,resource,name.trim(),category.trim(),key,clean.name(),clean.type(),clean.bytes().length,MaterialFileService.hash(clean.bytes()),ProjectAudit.optionalReason(reason),directory.actor().employeeId());
        audit.record("RESOURCE_FILE_UPLOAD","resource_file_version",id,null,reason,null,Map.of("resourceId",resource,"filename",clean.name(),"category",category)); return id;
        });
    }
    @PreAuthorize("hasAuthority('resource:read')")
    public Map<String,Object> download(UUID resource,UUID file) {
        directory.lockForProjectWrite(); requireResource(resource); return sign(resource,file,null);
    }
    @Transactional(readOnly=true)
    public List<Map<String,Object>> projectFiles(UUID project,UUID usage) { projects.require(project); var link=usage(project,usage); return files((UUID)link.get("source_resource_id"),link.get("created_at")); }
    public Map<String,Object> projectDownload(UUID project,UUID usage,UUID file) {
        directory.lockForProjectWrite(); jdbc.queryForList("SELECT id FROM project_record WHERE id=? FOR UPDATE",project); projects.require(project); var link=usage(project,usage);
        if (jdbc.queryForList("SELECT id FROM resource_file_version WHERE id=? AND resource_id=? AND uploaded_at<=?",file,link.get("source_resource_id"),link.get("created_at")).isEmpty()) missing();
        return sign((UUID)link.get("source_resource_id"),file,project);
    }
    @Transactional(readOnly=true)
    public Map<String,Object> policy() { return safety.publicPolicy(); }
    @PreAuthorize("hasAuthority('resource:read')")
    public Map<String,Object> preview(UUID resource,UUID file) {
        directory.lockForProjectWrite(); requireResource(resource); return image(resource,file,null,null);
    }
    public Map<String,Object> projectPreview(UUID project,UUID usage,UUID file) {
        directory.lockForProjectWrite(); jdbc.queryForList("SELECT id FROM project_record WHERE id=? FOR UPDATE",project); projects.require(project); var link=usage(project,usage);
        return image((UUID)link.get("source_resource_id"),file,project,link.get("created_at"));
    }
    /** 预览复用下载授权与快照时间边界，签名短时有效且不写入审计或业务主档。 */
    private Map<String,Object> image(UUID resource,UUID file,UUID project,Object cutoff) {
        var rows=jdbc.queryForList("SELECT filename,object_key,content_type FROM resource_file_version WHERE resource_id=? AND id=? AND (?::timestamptz IS NULL OR uploaded_at<=?)",resource,file,cutoff,cutoff);
        if(rows.isEmpty()) missing(); var row=rows.getFirst();
        String url=store.preview((String)row.get("object_key"),(String)row.get("filename"),(String)row.get("content_type"));
        audit.record("RESOURCE_FILE_PREVIEW","resource_file_version",file,project,"授权图片短时预览",null,Map.of("resourceId",resource));
        return Map.of("url",url);
    }
    private Map<String,Object> sign(UUID resource,UUID file,UUID project) {
        var rows=jdbc.queryForList("SELECT filename,object_key FROM resource_file_version WHERE resource_id=? AND id=?",resource,file); if (rows.isEmpty()) missing();
        var row=rows.getFirst(); String url=store.sign((String)row.get("object_key"),(String)row.get("filename"));
        audit.record("RESOURCE_FILE_DOWNLOAD","resource_file_version",file,project,"授权资源文件短时下载",null,Map.of("resourceId",resource)); return Map.of("url",url);
    }
    private List<Map<String,Object>> files(UUID resource,Object cutoff) {
        // 同名同分类资料按上传顺序展示版本号；文件 ID 始终是不可变的关联依据。
        return jdbc.queryForList("SELECT id,name,category,filename,content_type,size_bytes,uploaded_at,description,(SELECT count(*) FROM resource_file_version v WHERE v.resource_id=f.resource_id AND v.name=f.name AND v.category=f.category AND (v.uploaded_at,v.id)<=(f.uploaded_at,f.id)) AS version FROM resource_file_version f WHERE resource_id=? AND (?::timestamptz IS NULL OR uploaded_at<=?) ORDER BY uploaded_at DESC,id LIMIT 1000",resource,cutoff,cutoff);
    }
    private Map<String,Object> usage(UUID project,UUID usage) { var rows=jdbc.queryForList("SELECT * FROM project_resource_usage WHERE project_id=? AND id=?",project,usage); if (rows.isEmpty()) missing(); return rows.getFirst(); }
    private void requireResource(UUID resource) { var r=resources.require(resource); if (!directory.canManageResources() && !"ACTIVE".equals(r.get("status"))) missing(); }
    private static void missing() { throw new ApiException("RESOURCE_FILE_NOT_FOUND","资源文件不存在或无权访问",HttpStatus.NOT_FOUND); }
}
