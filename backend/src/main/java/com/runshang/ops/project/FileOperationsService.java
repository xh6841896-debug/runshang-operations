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

/** 文件批量操作复用原私有内容接口；删除仅回收当前版本，不销毁原件或改写历史引用。 */
@Service
@PreAuthorize("isAuthenticated()")
public class FileOperationsService {
    public record Change(@jakarta.validation.constraints.PositiveOrZero long revision) {}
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
    public FileOperationsService(FileCenterService files,MaterialFileService materials,ResourceFileService resourceFiles,ResourceService resources,
            ProjectService projects,ProjectDirectory directory,JdbcTemplate jdbc,ProjectAudit audit,PlatformTransactionManager manager) {
        this.files=files;this.materials=materials;this.resourceFiles=resourceFiles;this.resources=resources;this.projects=projects;
        this.directory=directory;this.jdbc=jdbc;this.audit=audit;this.transactions=new TransactionTemplate(manager);
    }
    /** 多个只读下载不能隐式取得删除权限；进入短事务后重查账号和目标管理范围。 */
    @Transactional
    public void recycle(String source,UUID id,Change input,boolean restore) {
        directory.lockForWrite();String table=table(source);
        if(source.equals("PROJECT")){require("project:read");if(!directory.canManage())missing();}
        else{require("resource:read");require("resource:manage");}
        var rows=jdbc.queryForList("SELECT * FROM "+table+" WHERE id=? FOR UPDATE",id);
        if(rows.isEmpty())missing();var row=rows.getFirst();
        if(source.equals("PROJECT")){require("project:read");projects.requireManage(projects.require((UUID)row.get("project_id")));projects.requireAction((UUID)row.get("project_id"),restore?"project:file:restore":"project:file:trash",true);}
        else{require("resource:read");require("resource:manage");require(restore?"resource:file:restore":"resource:file:trash");resources.require((UUID)row.get("resource_id"));}
        if(((Number)row.get("recycle_revision")).longValue()!=input.revision() || (row.get("deleted_at")!=null)!=restore)
            throw new ApiException("FILE_CHANGED","文件状态已变化，请刷新后重试",HttpStatus.CONFLICT);
        jdbc.update("UPDATE "+table+" SET deleted_at="+(restore?"NULL":"now()")+",deleted_by=?,recycle_revision=recycle_revision+1 WHERE id=?",restore?null:directory.actor().employeeId(),id);
        audit.record(restore?"FILE_RESTORE":"FILE_TRASH",table,id,(UUID)row.get("project_id"),restore?"恢复文件":"文件移入回收站",null,Map.of("filename",row.get("filename"),"revision",input.revision()+1));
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
