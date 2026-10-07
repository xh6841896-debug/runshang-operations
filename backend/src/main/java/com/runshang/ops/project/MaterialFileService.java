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
    private final JdbcTemplate jdbc;
    private final ProjectDirectory directory;
    private final ProjectService projects;
    private final ProjectAudit audit;
    private final FileSafety safety;
    private final PrivateObjectStore store;
    private final TransactionTemplate transactions;
    public MaterialFileService(JdbcTemplate jdbc,ProjectDirectory directory,ProjectService projects,ProjectAudit audit,FileSafety safety,PrivateObjectStore store,PlatformTransactionManager transactionManager) {
        this.jdbc=jdbc; this.directory=directory; this.projects=projects; this.audit=audit; this.safety=safety; this.store=store; this.transactions=new TransactionTemplate(transactionManager);
    }
    @Transactional(readOnly=true)
    public Map<String,Object> versions(UUID project,UUID material) {
        projects.require(project); var item=material(project,material);
        return Map.of("uploadEnabled",safety.available(),"material",item,
                "versions",jdbc.queryForList("""
                    SELECT f.id,f.version,f.filename,f.content_type AS "contentType",f.size_bytes AS "sizeBytes",f.sha256,
                        f.uploaded_at AS "uploadedAt",e.display_name AS "uploadedBy",f.description
                    FROM material_file_version f JOIN iam_employee e ON e.id=f.uploaded_by
                    WHERE f.project_id=? AND f.material_id=? ORDER BY f.version DESC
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
        lock(project,false); var before=material(project,material); revision(before,expected);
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
        String url=store.sign((String)file.get("object_key"),(String)file.get("filename"));
        audit.record("MATERIAL_DOWNLOAD","material_file_version",version,project,"授权短时下载",null,Map.of("materialId",material,"filename",file.get("filename")));
        return Map.of("url",url);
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
        var rows=jdbc.queryForList("SELECT * FROM material_file_version WHERE project_id=? AND material_id=? AND id=?",project,material,version);
        if (rows.isEmpty()) missing(); return rows.getFirst();
    }
    static String hash(byte[] bytes) { try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes)); } catch (NoSuchAlgorithmException e) { throw new IllegalStateException(e); } }
    private static void missing() { throw new ApiException("FILE_NOT_FOUND","文件或材料不存在或无权访问",HttpStatus.NOT_FOUND); }
}
