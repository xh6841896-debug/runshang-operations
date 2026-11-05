package com.runshang.ops.project;

import static com.runshang.ops.project.TemplateCatalogService.*;
import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.identity.management.ProjectDirectory;
import com.runshang.ops.project.files.*;
import jakarta.validation.constraints.*;
import java.time.LocalDate;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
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

/** 私有文件版本业务；每次签发也复核会话安全版本，审计绝不写入对象键或签名 URL。 */
@Service
@Transactional
@PreAuthorize("hasAuthority('project:read')")
public class MaterialFileService {
    public record FinalInput(@NotNull @PositiveOrZero Long revision,UUID versionId,@Size(max=1000) String reason) {}
    public record Review(@NotNull UUID versionId,@NotNull @Pattern(regexp="SUBMITTED|FEEDBACK|VOID") String action,
            @NotNull @Size(max=200) String recipient,@NotNull @Size(max=3000) String feedback,
            @NotNull @Size(max=3000) String resolution,@NotNull LocalDate occurredOn,@Size(max=1000) String reason) {}
    /** 系统报表只能归档名单或当前节点签到表；筛选由原导出服务再次验证，不能上传客户端字节。 */
    public record GeneratedInput(@NotNull @Pattern(regexp="ROSTER|ATTENDANCE") String kind,@NotNull UUID activityId,
            UUID subjectId,@Size(max=100) String search,@Size(max=20) String status,@NotBlank @Size(max=160) String name,
            UUID materialId,@PositiveOrZero Long revision) {
        public GeneratedInput { search=search==null?"":search; status=status==null?"":status; }
    }
    private final JdbcTemplate jdbc;
    private final ProjectDirectory directory;
    private final ProjectService projects;
    private final ProjectAudit audit;
    private final FileSafety safety;
    private final PrivateObjectStore store;
    private final ModuleAccess access;
    private final ProjectExportService exports;
    private final TransactionTemplate transactions;
    public MaterialFileService(JdbcTemplate jdbc,ProjectDirectory directory,ProjectService projects,ProjectAudit audit,FileSafety safety,PrivateObjectStore store,PlatformTransactionManager transactionManager,ModuleAccess access,ProjectExportService exports) {
        this.jdbc=jdbc; this.directory=directory; this.projects=projects; this.audit=audit; this.safety=safety; this.store=store; this.transactions=new TransactionTemplate(transactionManager); this.access=access; this.exports=exports;
    }
    /** 生成、扫描与入库之间重验权限；活动完成后仍可归档，但已关闭项目不能改写原材料。 */
    @Transactional(propagation=Propagation.NOT_SUPPORTED)
    public Map<String,Object> archiveGenerated(UUID project,GeneratedInput input) {
        byte[] report=transactions.execute(tx -> {
            generatedAllowed(project,input);
            return exports.export(project,input.activityId(),input.kind(),input.subjectId(),false,input.search(),input.status());
        });
        String filename=input.kind().equals("ROSTER")?"活动名单.xlsx":"签到表.xlsx";
        var clean=safety.prepare(new GeneratedReportFile(filename,report)); UUID version=UUID.randomUUID();
        // 扫描后先排除已发生的撤权再写对象；提交仍重验，竞态回滚遵循现有不可下载孤立对象策略。
        transactions.executeWithoutResult(tx -> generatedAllowed(project,input));
        store.put("materials/"+project+"/"+version,clean.bytes(),clean.type());
        return transactions.execute(tx -> {
            generatedAllowed(project,input); UUID material=input.materialId(); Map<String,Object> before=null;
            if (material==null) {
                if (Objects.requireNonNull(jdbc.queryForObject("SELECT count(*) FROM project_material WHERE project_id=?",Long.class,project))>=2000) fail("MATERIAL_LIMIT","单项目最多维护 2000 条材料清单");
                var categories=jdbc.queryForList("SELECT id FROM material_category WHERE status='ACTIVE' AND name='过程记录' LIMIT 1");
                if (categories.isEmpty()) fail("MATERIAL_CATEGORY_DISABLED","请启用过程记录类别，或选择已分类的材料归档");
                material=UUID.randomUUID();
                jdbc.update("INSERT INTO project_material(id,project_id,name,category_id,directory_name,activity_id) VALUES (?,?,?,?,'活动材料',?)",material,project,input.name().trim(),categories.getFirst().get("id"),input.activityId());
            } else {
                before=uploadable(project,material,input.revision());
                if (before.get("category_id")==null) fail("MATERIAL_INCOMPLETE","请先为目标材料选择类别");
            }
            append(project,material,version,clean,"系统生成报表直接归档",before);
            jdbc.update("UPDATE project_material SET final_version_id=?,finalized_by=?,finalized_at=now(),status='COMPLETED',revision=revision+1,updated_at=now() WHERE id=?",version,directory.actor().employeeId(),material);
            audit.record("MATERIAL_GENERATED_ARCHIVE","project_material",material,project,"系统生成报表直接归档",before,Map.of("activityId",input.activityId(),"kind",input.kind(),"versionId",version,"search",input.search(),"status",input.status(),"subjectId",Objects.toString(input.subjectId(),"")));
            return Map.of("materialId",material,"versionId",version);
        });
    }
    private void generatedAllowed(UUID project,GeneratedInput input) {
        access.write(project,ExcelImportService.module(input.kind())); access.activity(project,input.activityId());
        if (input.materialId()!=null) {
            if (input.revision()==null) fail("MATERIAL_REVISION_REQUIRED","请选择当前材料版本后归档");
            var target=uploadable(project,input.materialId(),input.revision());
            if (target.get("category_id")==null) fail("MATERIAL_INCOMPLETE","请先为目标材料选择类别");
            if (target.get("activity_id")!=null && !input.activityId().equals(target.get("activity_id"))) fail("MATERIAL_ACTIVITY_SCOPE","目标材料须属于当前活动或项目级材料");
        }
        // 签到节点绑定当前活动，避免扫描期间节点范围被替换或跨活动归档。
        if (input.kind().equals("ATTENDANCE") && Objects.requireNonNull(jdbc.queryForObject("SELECT count(*) FROM attendance_node WHERE project_id=? AND activity_id=? AND id=?",Long.class,project,input.activityId(),input.subjectId()))!=1) fail("EXPORT_NODE","请选择当前活动的签到节点");
    }
    /** 仅服务端生成的固定文件名和 Excel 字节进入既有扫描边界，不提供额外上传通道。 */
    private record GeneratedReportFile(String filename,byte[] bytes) implements MultipartFile {
        public String getName() { return "file"; }
        public String getOriginalFilename() { return filename; }
        public String getContentType() { return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"; }
        public boolean isEmpty() { return bytes.length==0; }
        public long getSize() { return bytes.length; }
        public byte[] getBytes() { return bytes; }
        public java.io.InputStream getInputStream() { return new java.io.ByteArrayInputStream(bytes); }
        public void transferTo(java.io.File destination) throws java.io.IOException { java.nio.file.Files.write(destination.toPath(),bytes); }
    }
    @Transactional(readOnly=true)
    public Map<String,Object> versions(UUID project,UUID material) {
        var current=projects.require(project); var item=material(project,material);
        return Map.of("uploadEnabled",safety.available(),"canUpload",projects.canUploadMaterial(current,item.get("owner_id"))
                && item.get("final_version_id")==null && !"EXEMPT".equals(item.get("status")) && !Boolean.TRUE.equals(item.get("supplementary")),"material",item,
                "versions",jdbc.queryForList("""
                    SELECT f.id,f.version,f.filename,f.content_type AS "contentType",f.size_bytes AS "sizeBytes",f.sha256,
                        f.uploaded_at AS "uploadedAt",e.display_name AS "uploadedBy",f.description,
                        f.source_resource_file_id AS "sourceResourceFileId",f.source_material_version_id AS "sourceMaterialVersionId"
                    FROM material_file_version f JOIN iam_employee e ON e.id=f.uploaded_by
                    WHERE f.project_id=? AND f.material_id=? AND f.deleted_at IS NULL ORDER BY f.version DESC
                    """,project,material),"reviews",jdbc.queryForList("""
                    SELECT r.id,r.version_id AS "versionId",r.action,r.recipient,r.feedback,r.resolution,r.occurred_on::text AS "occurredOn",e.display_name AS "actorName"
                    FROM material_review_event r JOIN iam_employee e ON e.id=r.actor_id WHERE r.project_id=? AND r.material_id=? ORDER BY r.occurred_at DESC,r.id
                    """,project,material));
    }
    /** 两次授权夹住慢速扫描和上传，提交时重查版本；撤权或并发修改后不发布文件引用。 */
    @Transactional(propagation=Propagation.NOT_SUPPORTED)
    public UUID upload(UUID project,UUID material,MultipartFile file,long expected,String reason) {
        transactions.executeWithoutResult(tx -> uploadable(project,material,expected));
        var clean=safety.prepare(file); UUID version=UUID.randomUUID();
        store.put("materials/"+project+"/"+version,clean.bytes(),clean.type());
        return transactions.execute(tx -> {
            var before=uploadable(project,material,expected);
            return append(project,material,version,clean,reason,before);
        });
    }
    private Map<String,Object> uploadable(UUID project,UUID material,long expected) {
        // 上传前和扫描后的提交事务均复核身份、项目行锁及本人材料职责，不授予清单、定稿或送审权限。
        directory.lockForProjectWrite(); jdbc.queryForList("SELECT id FROM project_record WHERE id=? FOR UPDATE",project);
        var current=projects.require(project); var before=material(project,material);
        if (!Set.of("DRAFT","ACTIVE").contains(current.get("status"))) fail("PROJECT_READ_ONLY_STATE","当前项目状态不允许此文件操作");
        if (!projects.canUploadMaterial(current,before.get("owner_id"))) throw new ApiException("MATERIAL_UPLOAD_FORBIDDEN","只能上传本人负责的材料",HttpStatus.FORBIDDEN);
        revision(before,expected);
        if (before.get("final_version_id")!=null || "EXEMPT".equals(before.get("status"))) fail("MATERIAL_LOCKED","请先取消定稿或撤销豁免后上传新版本");
        if (Boolean.TRUE.equals(before.get("supplementary"))) fail("SUPPLEMENT_IMMUTABLE","补充归档只能追加新材料，不可修改已有归档");
        return before;
    }
    /** 关闭后另建补充材料及独立版本，任何原材料定稿指针和文件都不改变。 */
    @Transactional(propagation=Propagation.NOT_SUPPORTED)
    public UUID supplement(UUID project,MultipartFile file,String name,UUID category,LocalDate date,String reason) {
        transactions.executeWithoutResult(tx -> supplementable(project,category));
        var clean=safety.prepare(file); UUID version=UUID.randomUUID();
        store.put("materials/"+project+"/"+version,clean.bytes(),clean.type());
        return transactions.execute(tx -> {
        supplementable(project,category); UUID id=UUID.randomUUID();
        jdbc.update("""
            INSERT INTO project_material(id,project_id,name,category_id,directory_name,supplementary,material_date,supplement_reason)
            VALUES (?,?,?,?,'关闭后补充材料',true,?,?)
            """,id,project,name.trim(),category,date,ProjectAudit.optionalReason(reason));
        append(project,id,version,clean,reason,null);
        jdbc.update("UPDATE project_material SET final_version_id=?,finalized_by=?,finalized_at=now(),status='COMPLETED' WHERE id=?",version,directory.actor().employeeId(),id);
        audit.record("MATERIAL_SUPPLEMENT","project_material",id,project,reason,null,material(project,id));
        return id;
        });
    }
    private void supplementable(UUID project,UUID category) {
        lock(project,true);
        if (Objects.requireNonNull(jdbc.queryForObject("SELECT count(*) FROM material_category WHERE id=? AND status='ACTIVE'",Long.class,category))!=1) fail("MATERIAL_CATEGORY_DISABLED","请选择启用的材料类别");
    }
    /** 历史文件独立追加并立即定稿，不重开项目、触发审批或分配待办；慢扫描前后都重查授权。 */
    @Transactional(propagation=Propagation.NOT_SUPPORTED)
    public Map<String,Object> historical(UUID project,MultipartFile file,String name,UUID category,LocalDate date,UUID activity,String path,UUID importId) {
        validateOriginalPath(path);
        transactions.executeWithoutResult(tx -> historicalAccess(project,category,activity));
        var clean=safety.prepare(file); String sha=hash(clean.bytes());
        var duplicate=transactions.execute(tx -> { historicalAccess(project,category,activity); return historicalDuplicate(project,activity,sha,importId); });
        if(duplicate!=null) return Map.of("materialId",duplicate,"duplicate",true);
        UUID version=UUID.randomUUID(); store.put("materials/"+project+"/"+version,clean.bytes(),clean.type());
        return transactions.execute(tx -> {
            historicalAccess(project,category,activity);
            var existing=historicalDuplicate(project,activity,sha,importId);
            if(existing!=null) return Map.of("materialId",existing,"duplicate",true);
            UUID id=UUID.randomUUID();
            jdbc.update("""
                INSERT INTO project_material(id,project_id,name,category_id,directory_name,supplementary,material_date,activity_id,original_path,archive_import_id)
                VALUES (?,?,?,?,'历史材料',true,?,?,?,?)
                """,id,project,name.trim(),category,date,activity,path,importId);
            append(project,id,version,clean,"历史批量归档",null);
            jdbc.update("UPDATE project_material SET final_version_id=?,finalized_by=?,finalized_at=now(),status='COMPLETED' WHERE id=?",version,directory.actor().employeeId(),id);
            audit.record("MATERIAL_HISTORICAL_IMPORT","project_material",id,project,"历史材料独立归档",null,material(project,id));
            return Map.of("materialId",id,"duplicate",false);
        });
    }
    /** 预览只返回当前项目内已授权的重复标识，不泄露其他部门的文件存在性。 */
    @Transactional(readOnly=true)
    public List<Map<String,Object>> historicalCheck(UUID project,List<HistoricalCheck> entries) {
        projects.requireManage(projects.require(project));
        return entries.stream().map(entry -> {
            UUID id=historicalDuplicate(project,entry.activityId(),entry.sha256(),entry.importId());
            // 恢复只信任本次服务端核验出的材料编号，不接受恢复 JSON 自报的已保存状态。
            Map<String,Object> result=new LinkedHashMap<>();result.put("importId",entry.importId());result.put("duplicate",id!=null);
            if(id!=null)result.put("materialId",id);return result;
        }).toList();
    }
    public record HistoricalCheck(@jakarta.validation.constraints.NotNull UUID importId,@jakarta.validation.constraints.Pattern(regexp="[0-9a-f]{64}") @jakarta.validation.constraints.NotNull String sha256,UUID activityId) {}
    private void historicalAccess(UUID project,UUID category,UUID activity) {
        directory.lockForProjectWrite(); jdbc.queryForList("SELECT id FROM project_record WHERE id=? FOR UPDATE",project);
        var current=projects.require(project); projects.requireManage(current);
        if(!Set.of("DRAFT","ACTIVE","CLOSED").contains(current.get("status"))) fail("PROJECT_READ_ONLY_STATE","当前项目状态不可补充历史归档");
        if(jdbc.queryForList("SELECT id FROM material_category WHERE id=? AND status='ACTIVE'",category).isEmpty()) fail("MATERIAL_CATEGORY_DISABLED","请选择启用的材料类别");
        // 活动必须属于目标项目，且项目显式启用活动；归档不能成为跨项目关联的旁路。
        if(activity!=null) {
            if(java.util.stream.StreamSupport.stream(((com.fasterxml.jackson.databind.JsonNode)current.get("enabledModules")).spliterator(),false).anyMatch(node -> "activities".equals(node.asText()))) {
                if(!jdbc.queryForList("SELECT id FROM project_activity WHERE id=? AND project_id=?",activity,project).isEmpty()) return;
            }
            fail("ACTIVITY_NOT_FOUND","活动不属于目标项目或项目未启用活动模块");
        }
    }
    private UUID historicalDuplicate(UUID project,UUID activity,String sha,UUID importId) {
        var rows=jdbc.queryForList("""
            SELECT m.id,EXISTS(SELECT 1 FROM material_file_version removed WHERE removed.id=m.final_version_id AND removed.deleted_at IS NOT NULL) AS recycled
            FROM project_material m WHERE m.project_id=? AND (m.archive_import_id=? OR
                (m.activity_id IS NOT DISTINCT FROM CAST(? AS uuid) AND EXISTS(SELECT 1 FROM material_file_version f WHERE f.material_id=m.id AND f.sha256=? AND f.purged_at IS NULL))) LIMIT 1
            """,project,importId,activity,sha);
        if(!rows.isEmpty() && Boolean.TRUE.equals(rows.getFirst().get("recycled")))throw new ApiException("FILE_IN_RECYCLE_BIN","相同归档文件已在回收站，请先恢复，避免重复上传",HttpStatus.CONFLICT);
        return rows.isEmpty()?null:(UUID)rows.getFirst().get("id");
    }
    private static void validateOriginalPath(String path) {
        if(path==null || path.isBlank() || path.length()>1000 || path.matches(".*[\\\\\\p{Cntrl}].*") || path.startsWith("/") || path.matches("^[a-zA-Z]:.*")
                || Arrays.stream(path.split("/",-1)).anyMatch(part -> part.isBlank() || part.equals(".") || part.equals(".."))) fail("ARCHIVE_PATH_INVALID","请使用不含上级目录或控制字符的相对路径");
    }
    private UUID append(UUID project,UUID material,UUID id,FileSafety.CleanFile file,String reason,Map<String,Object> before) {
        Integer count=jdbc.queryForObject("SELECT count(*) FROM material_file_version WHERE material_id=?",Integer.class,material);
        if (count==null || count>=200) fail("FILE_VERSION_LIMIT","单项材料最多保存 200 个版本");
        String key="materials/"+project+"/"+id;
        // 私有对象先保存，事务失败最多留下不可下载的孤立对象；运维按数据库引用清理，禁止公开桶。
        jdbc.update("""
            INSERT INTO material_file_version(id,project_id,material_id,version,object_key,filename,content_type,size_bytes,sha256,uploaded_by,description)
            VALUES (?,?,?,?,?,?,?,?,?,?,?)
            """,id,project,material,count+1,key,file.name(),file.type(),file.bytes().length,hash(file.bytes()),directory.actor().employeeId(),ProjectAudit.optionalReason(reason));
        jdbc.update("UPDATE project_material SET status='UPLOADED',revision=revision+1,updated_at=now() WHERE id=?",material);
        audit.record("MATERIAL_FILE_UPLOAD","material_file_version",id,project,reason,before,Map.of("materialId",material,"version",count+1,"filename",file.name(),"sizeBytes",file.bytes().length));
        return id;
    }
    public Map<String,Object> download(UUID project,UUID material,UUID version) {
        directory.lockForProjectWrite(); jdbc.queryForList("SELECT id FROM project_record WHERE id=? FOR UPDATE",project); projects.require(project); var file=version(project,material,version);
        projects.requireAction(project,"project:file:read",false);
        String url=store.sign((String)file.get("object_key"),(String)file.get("filename"));
        audit.record("MATERIAL_DOWNLOAD","material_file_version",version,project,"授权短时下载",null,Map.of("materialId",material,"filename",file.get("filename")));
        return Map.of("url",url);
    }
    /** 内容预览沿用原版本范围；读取私有对象后再次复核会话和项目权限，不缓存可越权复用的地址。 */
    @Transactional(propagation=Propagation.NOT_SUPPORTED)
    public ResourceFileService.PreviewContent content(UUID project,UUID material,UUID file) {
        var source=transactions.execute(tx->{directory.lockForProjectWrite();projects.require(project);projects.requireAction(project,"project:file:read",false);return version(project,material,file);});
        byte[] bytes=store.read((String)source.get("object_key"),FileSafety.readLimit((String)source.get("filename")));
        transactions.executeWithoutResult(tx->{directory.lockForProjectWrite();projects.require(project);projects.requireAction(project,"project:file:read",false);version(project,material,file);audit.record("MATERIAL_CONTENT_PREVIEW","material_file_version",file,project,"授权内容预览",null,Map.of("materialId",material));});
        return new ResourceFileService.PreviewContent((String)source.get("filename"),bytes);
    }
    public void finalizeVersion(UUID project,UUID material,FinalInput input) {
        lock(project,false); var before=material(project,material); revision(before,input.revision());
        if (Boolean.TRUE.equals(before.get("supplementary"))) fail("SUPPLEMENT_IMMUTABLE","补充归档文件不可取消定稿或替换");
        if (input.versionId()!=null) {
            version(project,material,input.versionId());
            if (Objects.requireNonNull(jdbc.queryForObject("SELECT count(*) FROM material_review_event WHERE version_id=? AND action='VOID'",Long.class,input.versionId()))>0) fail("VERSION_VOID","已作废版本不能定稿");
            if (before.get("category_id")==null || "EXEMPT".equals(before.get("status"))) fail("MATERIAL_INCOMPLETE","材料须完成分类且未豁免后才能定稿");
            if (before.get("final_version_id")!=null) fail("MATERIAL_FINAL","请先取消原定稿后再选择新版本");
        } else if (before.get("final_version_id")==null) fail("MATERIAL_NOT_FINAL","当前材料尚未定稿");
        jdbc.update("""
            UPDATE project_material SET final_version_id=?,finalized_by=?,finalized_at=CASE WHEN ? THEN now() ELSE NULL END,
                status=?,revision=revision+1,updated_at=now() WHERE id=?
            """,input.versionId(),input.versionId()==null?null:directory.actor().employeeId(),input.versionId()!=null,input.versionId()==null?"UPLOADED":"COMPLETED",material);
        audit.record(input.versionId()==null?"MATERIAL_UNFINALIZE":"MATERIAL_FINALIZE","project_material",material,project,input.reason(),before,material(project,material));
    }
    public void review(UUID project,UUID material,Review input) {
        lock(project,false); var item=material(project,material); version(project,material,input.versionId());
        if (item.get("final_version_id")!=null || Boolean.TRUE.equals(item.get("supplementary"))) fail("MATERIAL_FINAL","定稿或补充归档不可修改送审状态");
        if (input.occurredOn().isAfter(LocalDate.now(java.time.ZoneId.of("Asia/Shanghai")))) fail("REVIEW_DATE","送审及反馈日期不能晚于今天");
        if (input.action().equals("SUBMITTED") && input.recipient().isBlank()) fail("REVIEW_RECIPIENT","送审必须填写接收单位");
        if (input.action().equals("FEEDBACK") && (input.feedback().isBlank() || input.resolution().isBlank())) fail("REVIEW_FEEDBACK","反馈必须填写意见和处理结果");
        if (Objects.requireNonNull(jdbc.queryForObject("SELECT count(*) FROM material_review_event WHERE version_id=? AND action='VOID'",Long.class,input.versionId()))>0) fail("VERSION_VOID","版本已作废，不能继续送审");
        UUID id=UUID.randomUUID();
        jdbc.update("INSERT INTO material_review_event(id,project_id,material_id,version_id,action,recipient,feedback,resolution,occurred_on,actor_id) VALUES (?,?,?,?,?,?,?,?,?,?)",id,project,material,input.versionId(),input.action(),input.recipient().trim(),input.feedback().trim(),input.resolution().trim(),input.occurredOn(),directory.actor().employeeId());
        jdbc.update("UPDATE project_material SET status=?,revision=revision+1,updated_at=now() WHERE id=?",input.action().equals("SUBMITTED")?"PENDING":"UPLOADED",material);
        audit.record("MATERIAL_REVIEW_"+input.action(),"material_review_event",id,project,input.reason(),null,input);
    }
    private void lock(UUID project,boolean closed) {
        directory.lockForProjectWrite(); jdbc.queryForList("SELECT id FROM project_record WHERE id=? FOR UPDATE",project);
        var p=projects.require(project); projects.requireManage(p);
        if (closed?!"CLOSED".equals(p.get("status")):!Set.of("DRAFT","ACTIVE").contains(p.get("status"))) fail("PROJECT_READ_ONLY_STATE","当前项目状态不允许此文件操作");
    }
    private Map<String,Object> material(UUID project,UUID material) {
        var rows=jdbc.queryForList("SELECT * FROM project_material WHERE project_id=? AND id=?",project,material);
        if (rows.isEmpty()) missing(); return rows.getFirst();
    }
    private Map<String,Object> version(UUID project,UUID material,UUID version) {
        var rows=jdbc.queryForList("SELECT * FROM material_file_version WHERE project_id=? AND material_id=? AND id=? AND deleted_at IS NULL",project,material,version);
        if (rows.isEmpty()) missing(); return rows.getFirst();
    }
    static String hash(byte[] bytes) { try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes)); } catch (NoSuchAlgorithmException e) { throw new IllegalStateException(e); } }
    private static void missing() { throw new ApiException("FILE_NOT_FOUND","文件或材料不存在或无权访问",HttpStatus.NOT_FOUND); }
}
