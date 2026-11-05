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
    public record SharedArchiveInput(@jakarta.validation.constraints.NotNull UUID resourceId,boolean confirmed) {}
    public record PreviewContent(String filename,byte[] bytes) {}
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
    @PreAuthorize("hasAuthority('resource:read') and hasAuthority('resource:file:read')")
    public Map<String,Object> download(UUID resource,UUID file) {
        directory.lockForProjectWrite(); requireResource(resource); return sign(resource,file,null);
    }
    @Transactional(readOnly=true)
    public List<Map<String,Object>> projectFiles(UUID project,UUID usage) { projects.require(project); var link=usage(project,usage); return files((UUID)link.get("source_resource_id"),link.get("created_at")); }
    public Map<String,Object> projectDownload(UUID project,UUID usage,UUID file) {
        directory.lockForProjectWrite(); jdbc.queryForList("SELECT id FROM project_record WHERE id=? FOR UPDATE",project); projects.require(project);projects.requireAction(project,"project:file:read",false); var link=usage(project,usage);
        if (jdbc.queryForList("SELECT id FROM resource_file_version WHERE purged_at IS NULL AND id=? AND resource_id=? AND uploaded_at<=?",file,link.get("source_resource_id"),link.get("created_at")).isEmpty()) missing();
        return sign((UUID)link.get("source_resource_id"),file,project);
    }
    @Transactional(readOnly=true)
    public Map<String,Object> policy() { return safety.publicPolicy(); }
    /** 分享已定稿历史材料须同时具备项目管理和资源维护权限；只追加同一私有对象的引用，不确认授课。 */
    @PreAuthorize("hasAuthority('project:read') and hasAuthority('resource:read') and hasAuthority('resource:manage')")
    public Map<String,Object> shareHistorical(UUID project,UUID material,SharedArchiveInput input) {
        projects.requireAction(project,"project:file:read",false);
        if(!input.confirmed()) throw new ApiException("ARCHIVE_SHARE_CONFIRM","请确认将该历史资料加入共享资源",HttpStatus.BAD_REQUEST);
        directory.lockForProjectWrite();jdbc.queryForList("SELECT id FROM project_record WHERE id=? FOR UPDATE",project);
        projects.requireManage(projects.require(project));
        jdbc.queryForList("SELECT id FROM business_resource WHERE id=? FOR UPDATE",input.resourceId());
        var resource=resources.require(input.resourceId());
        if(!Set.of("LECTURER","VENUE").contains(resource.get("kind")) || !"ACTIVE".equals(resource.get("status")))
            throw new ApiException("ARCHIVE_RESOURCE","请选择启用的讲师或场地资源",HttpStatus.CONFLICT);
        var sources=jdbc.queryForList("""
            SELECT f.* FROM project_material m JOIN material_file_version f ON f.id=m.final_version_id AND f.project_id=m.project_id
            WHERE m.project_id=? AND m.id=? AND m.supplementary AND m.archive_import_id IS NOT NULL AND m.status='COMPLETED' AND f.deleted_at IS NULL
            """,project,material);
        if(sources.isEmpty()) throw new ApiException("ARCHIVE_SOURCE","请选择本项目已定稿的历史归档材料",HttpStatus.CONFLICT);
        var source=sources.getFirst();String category="LECTURER".equals(resource.get("kind"))?"课件":"文字资料";
        var existing=jdbc.queryForList("SELECT id,deleted_at FROM resource_file_version WHERE resource_id=? AND category=? AND (source_material_version_id=? OR sha256=?)",input.resourceId(),category,source.get("id"),source.get("sha256"));
        if(!existing.isEmpty()){
            if(existing.getFirst().get("deleted_at")!=null)throw new ApiException("FILE_IN_RECYCLE_BIN","相同课件已在文件回收站，请先恢复后再关联",HttpStatus.CONFLICT);
            return Map.of("fileId",existing.getFirst().get("id"),"duplicate",true);
        }
        UUID id=UUID.randomUUID();
        jdbc.update("""
            INSERT INTO resource_file_version(id,resource_id,name,category,object_key,filename,content_type,size_bytes,sha256,description,uploaded_by,source_material_version_id)
            VALUES (?,?,?,?,?,?,?,?,?,'历史归档资料共享',?,?)
            """,id,input.resourceId(),source.get("filename"),category,source.get("object_key"),source.get("filename"),source.get("content_type"),source.get("size_bytes"),source.get("sha256"),directory.actor().employeeId(),source.get("id"));
        audit.record("RESOURCE_HISTORICAL_SHARE","resource_file_version",id,null,"确认共享历史资料",null,Map.of("resourceId",input.resourceId(),"sourceVersionId",source.get("id"),"category",category));
        return Map.of("fileId",id,"duplicate",false);
    }
    /** 内容预览读取慢存储前后重验资源授权；返回原件字节给本机渲染器，不生成公开地址或执行文档代码。 */
    @PreAuthorize("hasAuthority('resource:read') and hasAuthority('resource:file:read')")
    @Transactional(propagation=Propagation.NOT_SUPPORTED)
    public PreviewContent content(UUID resource,UUID file) {
        var metadata=transactions.execute(tx->{directory.lockForProjectWrite();requireResource(resource);return previewFile(resource,file);});
        byte[] bytes=store.read((String)metadata.get("object_key"),FileSafety.readLimit((String)metadata.get("filename")));
        transactions.executeWithoutResult(tx->{directory.lockForProjectWrite();requireResource(resource);previewFile(resource,file);audit.record("RESOURCE_FILE_CONTENT_PREVIEW","resource_file_version",file,null,"授权内容预览",null,Map.of("resourceId",resource));});
        return new PreviewContent((String)metadata.get("filename"),bytes);
    }
    private Map<String,Object> previewFile(UUID resource,UUID file) {
        var rows=jdbc.queryForList("SELECT filename,object_key FROM resource_file_version WHERE resource_id=? AND id=? AND deleted_at IS NULL",resource,file);
        if(rows.isEmpty())missing();return rows.getFirst();
    }
    @PreAuthorize("hasAuthority('resource:read') and hasAuthority('resource:file:read')")
    public Map<String,Object> preview(UUID resource,UUID file) {
        directory.lockForProjectWrite(); requireResource(resource); return image(resource,file,null,null);
    }
    public Map<String,Object> projectPreview(UUID project,UUID usage,UUID file) {
        directory.lockForProjectWrite(); jdbc.queryForList("SELECT id FROM project_record WHERE id=? FOR UPDATE",project); projects.require(project);projects.requireAction(project,"project:file:read",false); var link=usage(project,usage);
        return image((UUID)link.get("source_resource_id"),file,project,link.get("created_at"));
    }
    /** 预览复用下载授权与快照时间边界，签名短时有效且不写入审计或业务主档。 */
    private Map<String,Object> image(UUID resource,UUID file,UUID project,Object cutoff) {
        var rows=jdbc.queryForList("SELECT filename,object_key,content_type FROM resource_file_version WHERE purged_at IS NULL AND resource_id=? AND id=? AND (deleted_at IS NULL OR ?::timestamptz IS NOT NULL) AND (?::timestamptz IS NULL OR uploaded_at<=?)",resource,file,cutoff,cutoff,cutoff);
        if(rows.isEmpty()) missing(); var row=rows.getFirst();
        String url=store.preview((String)row.get("object_key"),(String)row.get("filename"),(String)row.get("content_type"));
        audit.record("RESOURCE_FILE_PREVIEW","resource_file_version",file,project,"授权图片短时预览",null,Map.of("resourceId",resource));
        return Map.of("url",url);
    }
    private Map<String,Object> sign(UUID resource,UUID file,UUID project) {
        var rows=jdbc.queryForList("SELECT filename,object_key FROM resource_file_version WHERE purged_at IS NULL AND resource_id=? AND id=? AND (deleted_at IS NULL OR ?::uuid IS NOT NULL)",resource,file,project); if (rows.isEmpty()) missing();
        var row=rows.getFirst(); String url=store.sign((String)row.get("object_key"),(String)row.get("filename"));
        audit.record("RESOURCE_FILE_DOWNLOAD","resource_file_version",file,project,"授权资源文件短时下载",null,Map.of("resourceId",resource)); return Map.of("url",url);
    }
    // 永久清空的文件不再通过旧项目快照签名或列出；正常回收仍保留原有快照规则。
    private List<Map<String,Object>> files(UUID resource,Object cutoff) {
        // 同名同分类资料按上传顺序展示版本号；文件 ID 始终是不可变的关联依据。
        return jdbc.queryForList("SELECT id,name,category,filename,content_type,size_bytes,uploaded_at,description,(SELECT count(*) FROM resource_file_version v WHERE v.resource_id=f.resource_id AND v.name=f.name AND v.category=f.category AND (v.uploaded_at,v.id)<=(f.uploaded_at,f.id)) AS version FROM resource_file_version f WHERE f.purged_at IS NULL AND resource_id=? AND (f.deleted_at IS NULL OR ?::timestamptz IS NOT NULL) AND (?::timestamptz IS NULL OR uploaded_at<=?) ORDER BY uploaded_at DESC,id LIMIT 1000",resource,cutoff,cutoff,cutoff);
    }
    private Map<String,Object> usage(UUID project,UUID usage) { var rows=jdbc.queryForList("SELECT * FROM project_resource_usage WHERE project_id=? AND id=?",project,usage); if (rows.isEmpty()) missing(); return rows.getFirst(); }
    private void requireResource(UUID resource) { var r=resources.require(resource); if (!directory.canManageResources() && !"ACTIVE".equals(r.get("status"))) missing(); }
    private static void missing() { throw new ApiException("RESOURCE_FILE_NOT_FOUND","资源文件不存在或无权访问",HttpStatus.NOT_FOUND); }
}
