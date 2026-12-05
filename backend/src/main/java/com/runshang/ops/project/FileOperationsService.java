package com.runshang.ops.project;

import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.identity.management.ProjectDirectory;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import org.springframework.core.io.InputStreamResource;
import org.springframework.core.io.Resource;
import java.util.*;
import java.util.zip.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.*;
import org.springframework.transaction.support.TransactionTemplate;

/** 文件批量操作按独立动作授权；普通删除可恢复，永久清空保留审计版本并保护其他共享引用。 */
@Service
@PreAuthorize("isAuthenticated()")
public class FileOperationsService {
    public record Change(@jakarta.validation.constraints.PositiveOrZero long revision) {}
    public record Item(@jakarta.validation.constraints.NotNull UUID id,@jakarta.validation.constraints.PositiveOrZero long revision) {}
    public record Batch(@jakarta.validation.constraints.Pattern(regexp="TRASH|RESTORE|PURGE") @jakarta.validation.constraints.NotNull String action,
            @jakarta.validation.constraints.Size(max=300) @jakarta.validation.constraints.NotNull String folder,
            @jakarta.validation.constraints.Pattern(regexp="|PROJECT|RESOURCE") @jakarta.validation.constraints.NotNull String source,
            @jakarta.validation.constraints.Size(max=100) @jakarta.validation.constraints.NotNull String search,
            @jakarta.validation.constraints.NotNull @jakarta.validation.constraints.Size(max=2000) List<@jakarta.validation.constraints.NotNull @jakarta.validation.Valid Item> items,boolean confirmed) {}
    public record Selection(@jakarta.validation.constraints.NotNull @jakarta.validation.constraints.Size(max=300) String folder,
            @jakarta.validation.constraints.NotNull @jakarta.validation.constraints.Size(max=2000) List<UUID> ids,
            @jakarta.validation.constraints.NotNull @jakarta.validation.constraints.Pattern(regexp="|PROJECT|RESOURCE") String source,
            @jakarta.validation.constraints.Size(max=100) String search,@jakarta.validation.Valid FileCenterService.Filters filters) {
        public Selection(String folder,List<UUID> ids,String source){this(folder,ids,source,"",null);}
        public Selection {search=search==null?"":search;}
    }
    private final FileCenterService files; private final MaterialFileService materials; private final ResourceFileService resourceFiles;
    private final ResourceService resources; private final ProjectService projects; private final ProjectDirectory directory;
    private final JdbcTemplate jdbc; private final ProjectAudit audit; private final TransactionTemplate transactions;
    private final com.runshang.ops.project.files.PrivateObjectStore store;
    public FileOperationsService(FileCenterService files,MaterialFileService materials,ResourceFileService resourceFiles,ResourceService resources,
            ProjectService projects,ProjectDirectory directory,JdbcTemplate jdbc,ProjectAudit audit,PlatformTransactionManager manager,com.runshang.ops.project.files.PrivateObjectStore store) {
        this.files=files;this.materials=materials;this.resourceFiles=resourceFiles;this.resources=resources;this.projects=projects;
        this.directory=directory;this.jdbc=jdbc;this.audit=audit;this.transactions=new TransactionTemplate(manager);this.store=store;
    }
    /** 多个只读下载不能隐式取得删除权限；进入短事务后重查账号和目标管理范围。 */
    @Transactional
    public void recycle(String source,UUID id,Change input,boolean restore) {
        change(source,id,input.revision(),restore?"RESTORE":"TRASH");
    }
    private Map<String,Object> change(String source,UUID id,long revision,String action) {
        directory.lockForWrite();String table=table(source);boolean restore=action.equals("RESTORE"),purge=action.equals("PURGE");
        require(source.equals("PROJECT")?"project:read":"resource:read");
        var rows=jdbc.queryForList("SELECT * FROM "+table+" WHERE id=? FOR UPDATE",id);
        if(rows.isEmpty())missing();var row=rows.getFirst();
        String permission=(source.equals("PROJECT")?"project:file:":"resource:file:")+action.toLowerCase(Locale.ROOT);
        if(source.equals("PROJECT")){projects.require((UUID)row.get("project_id"));projects.requireAction((UUID)row.get("project_id"),permission,true);}
        else{require(permission);resources.require((UUID)row.get("resource_id"));}
        if(row.get("purged_at")!=null || ((Number)row.get("recycle_revision")).longValue()!=revision || (row.get("deleted_at")!=null)!=(restore||purge))
            throw new ApiException("FILE_CHANGED","文件状态已变化，请刷新后重试",HttpStatus.CONFLICT);
        if(purge) {
            jdbc.update("UPDATE "+table+" SET purged_at=now(),recycle_revision=recycle_revision+1 WHERE id=?",id);
            if(source.equals("PROJECT"))jdbc.update("UPDATE project_material SET archive_import_id=NULL WHERE final_version_id=? AND archive_import_id IS NOT NULL",id);
        } else {
            jdbc.update("UPDATE "+table+" SET deleted_at="+(restore?"NULL":"now()")+",deleted_by=?,recycle_revision=recycle_revision+1 WHERE id=?",restore?null:directory.actor().employeeId(),id);
            if(source.equals("PROJECT"))ProjectMaterialService.reconcileCollectedState(jdbc,(UUID)row.get("project_id"),(UUID)row.get("material_id"));
        }
        // 审计只保存发生变化的生命周期信息，不把内部对象键带到用户可见的项目日志。
        audit.record("FILE_"+action,table,id,(UUID)row.get("project_id"),purge?"永久清空文件":restore?"恢复文件":"文件移入回收站",
                Map.of("filename",row.get("filename"),"state",row.get("deleted_at")==null?"ACTIVE":"RECYCLED","revision",revision),
                Map.of("filename",row.get("filename"),"state",purge?"PURGED":restore?"ACTIVE":"RECYCLED","revision",revision+1));
        return row;
    }
    /** 选中项整体核对版本后提交；物理删除放在提交后，避免存储故障把可恢复记录变成悬空文件。 */
    @Transactional(propagation=Propagation.NOT_SUPPORTED)
    public Map<String,Object> batch(Batch input) {
        if(!input.confirmed())throw new ApiException("FILE_CONFIRM_REQUIRED","请先确认文件操作",HttpStatus.BAD_REQUEST);
        if(input.action().equals("TRASH") && input.items().isEmpty() && input.folder().isBlank())throw new ApiException("FILE_SELECTION_REQUIRED","请选择文件或目录",HttpStatus.BAD_REQUEST);
        List<String> keys=new ArrayList<>();
        int changed=Objects.requireNonNull(transactions.execute(tx->{
            directory.lockForWrite();var rows=files.operationEntries(input.folder(),input.items().stream().map(Item::id).toList(),input.source(),input.search(),input.action());
            for(var row:rows){
                UUID id=(UUID)row.get("id");long revision=((Number)row.get("recycleRevision")).longValue();
                var expected=input.items().stream().filter(item->item.id().equals(id)).findFirst();
                if(expected.isPresent() && expected.get().revision()!=revision)throw new ApiException("FILE_CHANGED","所选文件状态已变化，请刷新后重选",HttpStatus.CONFLICT);
                var original=change((String)row.get("source"),id,revision,input.action());
                if(input.action().equals("PURGE"))keys.add((String)original.get("object_key"));
            }
            return rows.size();
        }));
        int retained=0,pending=0;var removable=new ArrayList<String>();
        for(String key:new LinkedHashSet<>(keys)) {
            Long references=jdbc.queryForObject("SELECT (SELECT count(*) FROM material_file_version WHERE object_key=? AND purged_at IS NULL)+(SELECT count(*) FROM resource_file_version WHERE object_key=? AND purged_at IS NULL)",Long.class,key,key);
            if(references!=null && references>0){retained++;continue;}
            removable.add(key);
        }
        for(int index=0;index<removable.size();index++) {
            try { store.remove(removable.get(index)); }
            catch(ApiException failure) {
                // 记录已不可恢复，未释放的对象仍是私有对象；明确返回待清理数量，不伪报释放空间成功。
                // 实测现有部署未授予删除权限；首项存储失败即停止后续请求，避免整批等待相同错误。
                pending=removable.size()-index;org.slf4j.LoggerFactory.getLogger(FileOperationsService.class).warn("文件回收站已清空，私有对象释放暂未完成，需按无引用对象维护流程处理");break;
            }
        }
        return Map.of("changed",changed,"retainedShared",retained,"cleanupPending",pending);
    }
    /** 内容在事务外读取，限制总量并保留目录；响应前再次核对所有文件和账号，撤权或回收时整包失败。 */
    @Transactional(propagation=Propagation.NOT_SUPPORTED)
    public Resource archive(Selection selection) {
        var snapshot=transactions.execute(tx->{directory.lockForProjectWrite();var rows=files.exportEntries(selection.folder(),selection.ids(),selection.source(),selection.search(),selection.filters());exportAllowed(rows);return rows;});
        long size=snapshot.stream().mapToLong(row->((Number)row.get("sizeBytes")).longValue()).sum();
        if(size>250L*1024*1024)throw new ApiException("FILE_ARCHIVE_LIMIT","所选文件超过 250 MB，请按活动或分类分批下载；单个文件可直接下载",HttpStatus.BAD_REQUEST);
        Path temporary=null;
        try {
            // 完整包落在受限临时目录，授权复核后才发送；避免大文件包在堆中复制数次。
            temporary=Files.createTempFile("runshang-download-",".zip");
            try(var zip=new ZipOutputStream(Files.newOutputStream(temporary),StandardCharsets.UTF_8)) {
            zip.setLevel(Deflater.NO_COMPRESSION);
            for(var row:snapshot){
                UUID id=(UUID)row.get("id");
                var content=row.get("source").equals("PROJECT")?materials.content((UUID)row.get("projectId"),(UUID)row.get("materialId"),id):resourceFiles.content((UUID)row.get("resourceId"),id);
                if(content.bytes().length!=((Number)row.get("sizeBytes")).longValue())throw new ApiException("FILE_INTEGRITY_FAILED","文件大小与归档记录不一致，已停止下载",HttpStatus.CONFLICT);
                String path=segment(row.get("ownerName"))+"/"+(row.get("source").equals("PROJECT")?segment(row.get("activityName"))+"/":"")+segment(row.get("categoryName"))+"/"+id+"/"+segment(row.get("filename"));
                zip.putNextEntry(new ZipEntry(path));zip.write(content.bytes());zip.closeEntry();
            }
            zip.finish();
            }
            transactions.executeWithoutResult(tx->{
                directory.lockForProjectWrite();
                // 使用快照标识逐项复核，不能因目录新增文件误判，也不能返回已撤销权限的已读字节。
                for(String source:List.of("PROJECT","RESOURCE")){
                    var ids=snapshot.stream().filter(row->source.equals(row.get("source"))).map(row->(UUID)row.get("id")).toList();
                    if(!ids.isEmpty())files.exportEntries("",ids,source);
                }
                exportAllowed(snapshot);
                audit.record("FILE_BATCH_DOWNLOAD","file_directory",UUID.randomUUID(),null,"批量下载授权文件",null,Map.of("files",snapshot.size(),"bytes",size));
            });
            Path completed=temporary; long length=Files.size(completed);
            var input=new FilterInputStream(Files.newInputStream(completed)) {
                @Override public void close() throws IOException {try{super.close();}finally{Files.deleteIfExists(completed);}}
            };
            temporary=null; // 响应流接管清理；连接中断也由 MVC 关闭输入流。
            return new InputStreamResource(input) {@Override public long contentLength(){return length;}};
        }catch(IOException failure){throw new ApiException("FILE_ARCHIVE_FAILED","文件包生成失败，请按活动或分类分批下载后重试",HttpStatus.SERVICE_UNAVAILABLE);}
        finally {if(temporary!=null)try{Files.deleteIfExists(temporary);}catch(IOException failure){throw new IllegalStateException("下载临时文件清理失败",failure);}}
    }
    private void exportAllowed(List<Map<String,Object>> rows){
        rows.stream().filter(row->"PROJECT".equals(row.get("source"))).map(row->(UUID)row.get("projectId")).distinct().forEach(project->projects.requireAction(project,"project:export",false));
        if(rows.stream().anyMatch(row->"RESOURCE".equals(row.get("source"))))require("resource:file:read");
    }
    private String segment(Object value){String safe=Objects.toString(value,"文件").replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}\\p{Cf}]","_").replace("..","_");return safe.isBlank()?"文件":safe;}
    private String table(String source){return switch(source){case "PROJECT"->"material_file_version";case "RESOURCE"->"resource_file_version";default->throw new ApiException("INVALID_FILE_SOURCE","文件来源无效",HttpStatus.BAD_REQUEST);};}
    private void require(String permission){if(directory.actor().getAuthorities().stream().noneMatch(item->permission.equals(item.getAuthority())))missing();}
    private static void missing(){throw new ApiException("FILE_NOT_FOUND","文件不存在或无权操作",HttpStatus.NOT_FOUND);}
}
