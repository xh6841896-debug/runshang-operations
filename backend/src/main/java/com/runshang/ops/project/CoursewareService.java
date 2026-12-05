package com.runshang.ops.project;

import static com.runshang.ops.project.TemplateCatalogService.*;
import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.identity.management.ProjectDirectory;
import com.runshang.ops.project.files.*;
import jakarta.validation.constraints.*;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.multipart.MultipartFile;

/** 讲师课件用不可变版本关联议程；共享资料授权、项目权限和实际授课状态分别处理。 */
@Service
@Transactional
@PreAuthorize("hasAuthority('project:read')")
public class CoursewareService {
    public record Link(UUID resourceFileId,UUID materialVersionId,@NotNull @PositiveOrZero Long revision) {}
    private final JdbcTemplate jdbc; private final ProjectDirectory directory; private final ProjectService projects;
    private final ModuleAccess access; private final ProjectAudit audit; private final MaterialFileService materials;
    private final FileSafety safety; private final PrivateObjectStore store; private final TransactionTemplate transactions;
    public CoursewareService(JdbcTemplate jdbc,ProjectDirectory directory,ProjectService projects,ModuleAccess access,ProjectAudit audit,
            MaterialFileService materials,FileSafety safety,PrivateObjectStore store,PlatformTransactionManager manager) {
        this.jdbc=jdbc; this.directory=directory; this.projects=projects; this.access=access; this.audit=audit;
        this.materials=materials; this.safety=safety; this.store=store; this.transactions=new TransactionTemplate(manager);
    }
    @Transactional(readOnly=true)
    public Map<String,Object> agenda(UUID project,UUID activity,UUID agenda) {
        var row=readAgenda(project,activity,agenda); var material=material(project,agenda);
        var result=new LinkedHashMap<>(materials.versions(project,(UUID)material.get("id")));
        result.put("canLink",projects.canManage(projects.require(project)) && "ACTIVE".equals(projects.require(project).get("status"))
            && "PLANNED".equals(access.activity(project,activity).get("status")) && !Boolean.TRUE.equals(row.get("cancelled"))
            && !"EXEMPT".equals(material.get("status")));
        result.put("sharedFiles",sharedFiles(project,agenda,(UUID)row.get("lecturer_id")));
        result.put("lecturerId",row.get("lecturer_id"));
        return result;
    }
    /** 共享文件全库读权限与历史快照读取分开；项目成员不能借选择课件枚举新上传附件。 */
    private List<Map<String,Object>> sharedFiles(UUID project,UUID agenda,UUID lecturer) {
        return jdbc.queryForList("""
            SELECT f.id,f.name,f.filename,f.uploaded_at AS "uploadedAt",f.size_bytes AS "sizeBytes",
                (SELECT count(*) FROM resource_file_version v WHERE v.resource_id=f.resource_id AND v.name=f.name AND v.category=f.category
                    AND (v.uploaded_at,v.id)<=(f.uploaded_at,f.id)) AS version
            FROM resource_file_version f WHERE f.resource_id=? AND f.category='课件' AND f.deleted_at IS NULL AND (? OR EXISTS (
                SELECT 1 FROM project_resource_usage u WHERE u.project_id=? AND u.subject_id=? AND u.subject_kind='AGENDA_LECTURER'
                    AND u.source_resource_id=f.resource_id AND f.uploaded_at<=u.created_at))
            ORDER BY f.uploaded_at DESC,f.id LIMIT 500
            """,lecturer,canReadResources(),project,agenda);
    }
    public UUID link(UUID project,UUID activity,UUID agenda,Link input) {
        var row=writable(project,activity,agenda,input.revision()); UUID lecturer=(UUID)row.get("lecturer_id");
        if ((input.resourceFileId()==null)==(input.materialVersionId()==null)) fail("COURSEWARE_SOURCE","请选择一个课件版本");
        Map<String,Object> source; UUID resourceSource=input.resourceFileId(), materialSource=null;
        if (resourceSource!=null) {
            if(!canReadResources())projects.requireAction(project,"project:file:read",false);
            if (sharedFiles(project,agenda,lecturer).stream().noneMatch(f -> input.resourceFileId().equals(f.get("id")))) missing();
            source=jdbc.queryForMap("SELECT * FROM resource_file_version WHERE id=? AND deleted_at IS NULL",resourceSource);
        } else {
            source=sourceMaterial(input.materialVersionId(),lecturer);
            // 历史使用记录可保留，新的关联必须使用当前可读、未回收的来源版本。
            if(source.get("deleted_at")!=null || source.get("purged_at")!=null) missing();
            // 复制原件引用同样属于读取来源资料，不能用目标项目权限绕过来源授权。
            projects.requireAction((UUID)source.get("project_id"),"project:file:read",false);
            resourceSource=(UUID)source.get("source_resource_file_id");
            materialSource=resourceSource==null?(UUID)source.getOrDefault("source_material_version_id",source.get("id")):null;
            if (materialSource==null && resourceSource==null) materialSource=(UUID)source.get("id");
        }
        UUID material=(UUID)row.get("materialId");
        var existing=jdbc.queryForList("SELECT id,deleted_at,purged_at FROM material_file_version WHERE material_id=? AND ((?::uuid IS NOT NULL AND source_resource_file_id=?) OR (?::uuid IS NOT NULL AND (source_material_version_id=? OR id=?))) ORDER BY deleted_at NULLS FIRST,id",material,resourceSource,resourceSource,materialSource,materialSource,materialSource);
        if (!existing.isEmpty()) {
            // 归档来源仍存在也不能把已删除的目标版本当作本次关联成功。
            var linked=existing.getFirst();
            if(linked.get("purged_at")!=null)
                throw new ApiException("COURSEWARE_LINK_PURGED","这份课件关联已永久删除，可重新上传课件",HttpStatus.CONFLICT);
            if(linked.get("deleted_at")!=null)
                throw new ApiException("FILE_IN_RECYCLE_BIN","同一课件已在当前议程的文件回收站，请先恢复后再关联",HttpStatus.CONFLICT);
            return (UUID)linked.get("id");
        }
        return append(project,material,source,resourceSource,materialSource,"关联讲师课件版本");
    }
    /** 项目课件上传只写本项目材料；扫描前后重验模块、议程和修订号，不额外授予共享库维护权。 */
    @Transactional(propagation=Propagation.NOT_SUPPORTED)
    public UUID upload(UUID project,UUID activity,UUID agenda,long revision,MultipartFile file) {
        transactions.executeWithoutResult(tx -> writable(project,activity,agenda,revision));
        var clean=safety.prepare(file); String key="materials/"+project+"/"+UUID.randomUUID();
        transactions.executeWithoutResult(tx -> writable(project,activity,agenda,revision));
        store.put(key,clean.bytes(),clean.type());
        return transactions.execute(tx -> {
            var row=writable(project,activity,agenda,revision);
            return append(project,(UUID)row.get("materialId"),Map.of("object_key",key,"filename",clean.name(),"content_type",clean.type(),
                "size_bytes",clean.bytes().length,"sha256",MaterialFileService.hash(clean.bytes())),null,null,"议程上传课件");
        });
    }
    private UUID append(UUID project,UUID material,Map<String,Object> file,UUID resourceSource,UUID materialSource,String reason) {
        int count=Objects.requireNonNull(jdbc.queryForObject("SELECT count(*) FROM material_file_version WHERE material_id=?",Integer.class,material));
        if (count>=200) fail("FILE_VERSION_LIMIT","单项材料最多保存 200 个版本");
        UUID id=UUID.randomUUID();
        jdbc.update("""
            INSERT INTO material_file_version(id,project_id,material_id,version,object_key,filename,content_type,size_bytes,sha256,uploaded_by,description,source_resource_file_id,source_material_version_id)
            VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)
            """,id,project,material,count+1,file.get("object_key"),file.get("filename"),file.get("content_type"),file.get("size_bytes"),file.get("sha256"),directory.actor().employeeId(),reason,resourceSource,materialSource);
        // 议程课件也按实际文件完成收集，后续仍可关联或上传补充课件。
        jdbc.update("UPDATE project_material SET status='COMPLETED',revision=revision+1,updated_at=now() WHERE id=?",material);
        audit.record("COURSEWARE_LINK","material_file_version",id,project,reason,null,Map.of("materialId",material,"filename",file.get("filename"),"version",count+1));
        return id;
    }
    /** 全库讲师详情中的项目课件也严格叠加项目范围与模块开关，不能通过资源读权限绕过项目授权。 */
    @PreAuthorize("hasAuthority('resource:read') and hasAuthority('project:read')")
    @Transactional(readOnly=true)
    public List<Map<String,Object>> projectFiles(UUID lecturer) {
        var args=projects.scopeArgs(); args.add(lecturer);
        return jdbc.queryForList("""
            SELECT f.id,f.filename AS name,f.filename,f.version,f.uploaded_at AS "uploadedAt",f.size_bytes AS "sizeBytes",
                p.id AS "projectId",p.name AS "projectName",m.id AS "materialId",a.id AS "activityId",a.name AS "activityName",g.name AS "agendaName"
            FROM material_file_version f JOIN project_material m ON m.id=f.material_id JOIN activity_agenda g ON g.id=m.agenda_id
                JOIN project_activity a ON a.id=g.activity_id JOIN project_record p ON p.id=m.project_id
            WHERE
            """+ProjectService.SCOPE+" AND g.lecturer_id=? AND m.agenda_material_kind='COURSEWARE' AND f.source_resource_file_id IS NULL AND f.source_material_version_id IS NULL AND f.deleted_at IS NULL AND f.purged_at IS NULL AND "+modules()+" ORDER BY f.uploaded_at DESC,f.id LIMIT 500",args.toArray());
    }
    @PreAuthorize("hasAuthority('resource:read') and hasAuthority('project:read')")
    @Transactional(readOnly=true)
    public List<Map<String,Object>> usages(UUID lecturer,UUID resourceFile,UUID materialVersion) {
        if ((resourceFile==null)==(materialVersion==null)) fail("COURSEWARE_SOURCE","请选择一个课件版本");
        if (resourceFile!=null && jdbc.queryForList("SELECT id FROM resource_file_version WHERE id=? AND resource_id=? AND category='课件'",resourceFile,lecturer).isEmpty()) missing();
        if (materialVersion!=null) sourceMaterial(materialVersion,lecturer);
        var args=projects.scopeArgs(); Collections.addAll(args,lecturer,resourceFile,materialVersion,materialVersion);
        return jdbc.queryForList("""
            SELECT f.id,p.id AS "projectId",p.name AS "projectName",a.id AS "activityId",a.name AS "activityName",
                g.id AS "agendaId",g.name AS "agendaName",g.starts_at AS "startsAt",a.status AS "activityStatus",g.cancelled,
                g.confirmed_at AS "confirmedAt",f.uploaded_at AS "linkedAt",f.version,m.id AS "materialId"
            FROM material_file_version f JOIN project_material m ON m.id=f.material_id JOIN activity_agenda g ON g.id=m.agenda_id
                JOIN project_activity a ON a.id=g.activity_id JOIN project_record p ON p.id=m.project_id
            WHERE
            """+ProjectService.SCOPE+" AND g.lecturer_id=? AND (f.source_resource_file_id=? OR f.source_material_version_id=? OR f.id=?) AND "+modules()+" ORDER BY g.starts_at DESC,f.id LIMIT 500",args.toArray());
    }
    /** 一次汇总当前可见活动中每个不可变来源版本的使用次数，避免前端按同名文件猜测或逐行枚举全库。 */
    @PreAuthorize("hasAuthority('resource:read') and hasAuthority('project:read')")
    @Transactional(readOnly=true)
    public List<Map<String,Object>> summary(UUID lecturer) {
        var args=projects.scopeArgs();args.add(lecturer);
        return jdbc.queryForList("""
            SELECT coalesce(f.source_resource_file_id,f.source_material_version_id,f.id) AS "sourceId",
                count(DISTINCT a.id) AS "usageCount",max(g.starts_at) AS "lastUsedAt",
                (array_agg(a.name ORDER BY g.starts_at DESC,f.id))[1] AS "lastActivityName"
            FROM material_file_version f JOIN project_material m ON m.id=f.material_id JOIN activity_agenda g ON g.id=m.agenda_id
                JOIN project_activity a ON a.id=g.activity_id JOIN project_record p ON p.id=m.project_id WHERE
            """+ProjectService.SCOPE+" AND g.lecturer_id=? AND m.agenda_material_kind='COURSEWARE' AND "+modules()+
                " GROUP BY coalesce(f.source_resource_file_id,f.source_material_version_id,f.id)",args.toArray());
    }
    private Map<String,Object> sourceMaterial(UUID id,UUID lecturer) {
        var rows=jdbc.queryForList("SELECT f.*,m.agenda_id,m.agenda_material_kind,g.lecturer_id,g.activity_id FROM material_file_version f JOIN project_material m ON m.id=f.material_id LEFT JOIN activity_agenda g ON g.id=m.agenda_id WHERE f.id=?",id);
        if (rows.isEmpty()) missing(); var row=rows.getFirst();
        if (!"COURSEWARE".equals(row.get("agenda_material_kind")) || !lecturer.equals(row.get("lecturer_id"))) missing();
        readAgenda((UUID)row.get("project_id"),(UUID)row.get("activity_id"),(UUID)row.get("agenda_id"));
        if (!jdbc.queryForList("SELECT id FROM material_review_event WHERE version_id=? AND action='VOID'",id).isEmpty()) fail("VERSION_VOID","已作废课件不能再次关联");
        return row;
    }
    private Map<String,Object> readAgenda(UUID project,UUID activity,UUID agenda) {
        access.read(project,"activities"); access.read(project,"lecturers");
        var rows=jdbc.queryForList("SELECT * FROM activity_agenda WHERE project_id=? AND activity_id=? AND id=? AND lecturer_id IS NOT NULL",project,activity,agenda);
        if (rows.isEmpty()) missing(); return rows.getFirst();
    }
    private Map<String,Object> writable(UUID project,UUID activity,UUID agenda,long expected) {
        access.write(project,"activities"); access.write(project,"lecturers"); access.activeActivity(project,activity);
        var row=readAgenda(project,activity,agenda); if (Boolean.TRUE.equals(row.get("cancelled"))) fail("AGENDA_CANCELLED","已取消议程不能关联课件");
        var material=material(project,agenda); revision(material,expected);
        if ("EXEMPT".equals(material.get("status"))) fail("MATERIAL_LOCKED","请先撤销豁免后关联课件");
        row.put("materialId",material.get("id")); return row;
    }
    private Map<String,Object> material(UUID project,UUID agenda) {
        var rows=jdbc.queryForList("SELECT * FROM project_material WHERE project_id=? AND agenda_id=? AND agenda_material_kind='COURSEWARE'",project,agenda);
        if (rows.isEmpty()) missing(); return rows.getFirst();
    }
    static String modules() { return "coalesce(p.enabled_modules,p.template_snapshot->'definition'->'modules') @> '[\"activities\",\"lecturers\"]'::jsonb"; }
    private boolean canReadResources() { return directory.actor().getAuthorities().stream().anyMatch(a -> "resource:read".equals(a.getAuthority())) && directory.actor().getAuthorities().stream().anyMatch(a -> "resource:file:read".equals(a.getAuthority())); }
    private static void missing() { throw new ApiException("COURSEWARE_NOT_FOUND","课件或议程不存在，或当前账号无权访问",HttpStatus.NOT_FOUND); }
}
