package com.runshang.ops.project;

import static com.runshang.ops.project.TemplateCatalogService.*;
import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.identity.management.ProjectDirectory;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 材料清单沿用实时项目范围；负责人可上传本人材料，清单编辑、分类与豁免仍只由项目管理者维护。 */
@Service
@Transactional
@PreAuthorize("hasAuthority('project:read')")
public class ProjectMaterialService {
    private final JdbcTemplate jdbc;
    private final ProjectDirectory directory;
    private final ProjectService projects;
    private final ProjectAudit audit;
    /** 可用原件仍须是当前材料下的文件，回收及历史作废都不能作为收集凭证。 */
    static final String COLLECTABLE_FILE="""
        f.deleted_at IS NULL AND f.purged_at IS NULL
        AND NOT EXISTS (SELECT 1 FROM material_review_event r WHERE r.version_id=f.id AND r.action='VOID')
        """;
    static final String COLLECTED_STATE="""
        CASE WHEN EXISTS (
            SELECT 1 FROM material_file_version f WHERE f.project_id=m.project_id AND f.material_id=m.id AND %s
        ) THEN 'COMPLETED' ELSE 'MISSING' END
        """.formatted(COLLECTABLE_FILE);
    private static final String VIEW="""
        SELECT m.id,m.name,m.description,m.required,m.status,m.revision,m.category_id AS "categoryId",
            c.name AS "categoryName",m.work_id AS "workId",w.name AS "workName",m.owner_id AS "ownerId",
            e.display_name AS "ownerName",m.due_date::text AS "dueDate",m.directory_name AS "directoryName",
            m.exemption_reason AS "exemptionReason",m.exempted_at AS "exemptedAt",a.display_name AS "exemptedByName",
            m.custom_module_id AS "customModuleId",m.activity_id AS "activityId",m.service_id AS "serviceId",m.supplementary,
            (m.agenda_material_kind IS NOT DISTINCT FROM 'EVIDENCE' OR c.name IS NOT DISTINCT FROM '讲师聘请依据') AS "retiredEvidence"
        FROM project_material m LEFT JOIN material_category c ON c.id=m.category_id
            LEFT JOIN project_work w ON w.id=m.work_id AND w.project_id=m.project_id
            LEFT JOIN iam_employee e ON e.id=m.owner_id LEFT JOIN iam_employee a ON a.id=m.exempted_by
        """;
    /** 日常清单只展示有可用文件的补充归档；正式材料要求即使没有附件也继续可见。别名只由内部查询指定。 */
    static String archiveVisibility(String alias) {
        return """
             AND (NOT %1$s.supplementary OR EXISTS (
                SELECT 1 FROM material_file_version f
                WHERE f.project_id=%1$s.project_id AND f.material_id=%1$s.id AND f.deleted_at IS NULL AND f.purged_at IS NULL
             ))
            """.formatted(alias);
    }
    public ProjectMaterialService(JdbcTemplate jdbc,ProjectDirectory directory,ProjectService projects,ProjectAudit audit) {
        this.jdbc=jdbc; this.directory=directory; this.projects=projects; this.audit=audit;
    }
    @Transactional(readOnly=true)
    public List<Map<String,Object>> categories() {
        return jdbc.queryForList("SELECT id,name,description,status,revision FROM material_category ORDER BY name,id");
    }
    @PreAuthorize("hasRole('SYSTEM_ADMIN') and hasAuthority('project:read')")
    public UUID category(UUID id,MaterialRequests.Category input) {
        directory.lockForWrite();
        Map<String,Object> before=null;
        if (id!=null) {
            var rows=jdbc.queryForList("SELECT * FROM material_category WHERE id=?",id);
            if (rows.isEmpty()) missing(); before=rows.getFirst(); revision(before,input.revision());
        }
        if (id==null) {
            id=UUID.randomUUID();
            jdbc.update("INSERT INTO material_category(id,name,description,status) VALUES (?,?,?,?)",id,input.name().trim(),input.description().trim(),input.status());
        } else jdbc.update("UPDATE material_category SET name=?,description=?,status=?,revision=revision+1 WHERE id=?",input.name().trim(),input.description().trim(),input.status(),id);
        audit.record("MATERIAL_CATEGORY_SAVE","material_category",id,null,input.reason(),before,jdbc.queryForMap("SELECT * FROM material_category WHERE id=?",id));
        return id;
    }
    @Transactional(readOnly=true)
    public Map<String,Object> list(UUID project,int page) { return list(project,page,null); }
    @Transactional(readOnly=true)
    public Map<String,Object> list(UUID project,int page,UUID customModuleId) {return list(project,page,customModuleId,null);}
    @Transactional(readOnly=true)
    public Map<String,Object> list(UUID project,int page,UUID customModuleId,UUID activityId) {
        var current=projects.require(project);
        if (page<0 || page>100000) fail("INVALID_PAGE","页码超出范围");
        // 历史聘请依据保留在归档，日常清单不继续催交。
        String filter=" AND m.agenda_material_kind IS DISTINCT FROM 'EVIDENCE' AND NOT EXISTS (SELECT 1 FROM material_category c WHERE c.name='讲师聘请依据' AND c.id=m.category_id)"
            +archiveVisibility("m")+(customModuleId==null?"":" AND m.custom_module_id=CAST(? AS uuid)");
        var args=new ArrayList<Object>();args.add(project);if(customModuleId!=null)args.add(customModuleId);
        // 在同一授权项目内先按场次筛选再分页，避免客户端拉取整个项目清单。
        if(activityId!=null){filter+=" AND m.activity_id=?";args.add(activityId);}
        Long total=jdbc.queryForObject("SELECT count(*) FROM project_material m WHERE m.project_id=?"+filter,Long.class,args.toArray());
        args.add(page*25);
        var items=jdbc.queryForList(VIEW+" WHERE m.project_id=?"+filter+" ORDER BY m.created_at,m.id LIMIT 25 OFFSET ?",args.toArray());
        var uploadAllowed=projects.materialUploadAccess(current);
        items.forEach(item -> item.put("canUpload",!Boolean.TRUE.equals(item.get("supplementary"))
                && !"EXEMPT".equals(item.get("status")) && uploadAllowed.test(item.get("ownerId"))));
        return Map.of("items",items,
                "total",Objects.requireNonNull(total),"page",page);
    }
    public UUID save(UUID project,UUID id,MaterialRequests.Item input) {
        lock(project);
        Map<String,Object> before=id==null?null:require(project,id);
        if (before!=null) {
            revision(before,input.revision());
            if (Boolean.TRUE.equals(before.get("retiredEvidence"))) fail("MATERIAL_ARCHIVED","该历史材料仅供查档");
            if ("EXEMPT".equals(before.get("status"))) fail("MATERIAL_EXEMPT","请先撤销豁免再修改清单");
            if (count("SELECT count(*) FROM project_material WHERE id=? AND supplementary=true",id)>0) fail("SUPPLEMENT_IMMUTABLE","补充归档只允许追加，不得修改原材料");
        }
        // 模块编号只允许属于当前项目；未显式提交的旧客户端更新保留既有模块归属。
        UUID customModule=input.customModuleId()!=null?input.customModuleId():before==null?null:(UUID)before.get("customModuleId");
        if(customModule!=null && count("SELECT count(*) FROM project_record p CROSS JOIN LATERAL jsonb_array_elements(p.custom_modules) m WHERE p.id=? AND m->>'id'=?",project,customModule.toString())!=1)
            fail("CUSTOM_MODULE_SCOPE","资料模块不属于当前项目");
        String folder=input.directoryName().trim();
        if (Set.of(".","..").contains(folder) || folder.endsWith(".")) fail("INVALID_MATERIAL_DIRECTORY","材料目录不能使用相对路径或以点结尾");
        if (input.categoryId()!=null) {
            boolean same=before!=null && input.categoryId().equals(before.get("categoryId"));
            if (!same && count("SELECT count(*) FROM material_category WHERE id=? AND status='ACTIVE'",input.categoryId())!=1)
                fail("MATERIAL_CATEGORY_DISABLED","新关联须选择启用的材料类别");
        }
        if (input.workId()!=null && count("SELECT count(*) FROM project_work WHERE project_id=? AND id=?",project,input.workId())!=1)
            fail("MATERIAL_WORK_SCOPE","关联记录必须属于当前项目");
        if ((input.workId()==null?0:1)+(input.activityId()==null?0:1)+(input.serviceId()==null?0:1)>1) fail("MATERIAL_SCOPE","材料只能选择一个主要归属");
        if (input.activityId()!=null && count("SELECT count(*) FROM project_activity a JOIN project_record p ON p.id=a.project_id WHERE a.id=? AND a.project_id=? AND jsonb_exists(coalesce(p.enabled_modules,p.template_snapshot->'definition'->'modules'),'activities')",input.activityId(),project)!=1) fail("MATERIAL_ACTIVITY_SCOPE","活动须属于当前项目且模块已启用");
        if (input.serviceId()!=null && count("SELECT count(*) FROM enterprise_service s JOIN project_record p ON p.id=s.project_id WHERE s.id=? AND s.project_id=? AND jsonb_exists(coalesce(p.enabled_modules,p.template_snapshot->'definition'->'modules'),'enterpriseService')",input.serviceId(),project)!=1) fail("MATERIAL_SERVICE_SCOPE","服务记录须属于当前项目且模块已启用");
        if (before!=null && count("SELECT count(*) FROM project_material WHERE id=? AND agenda_id IS NOT NULL",id)>0 && !Objects.equals(before.get("activityId"),input.activityId())) fail("LECTURER_EVIDENCE_SCOPE","议程关联材料不能移到其他活动");
        if (input.ownerId()!=null) {
            directory.requireEmployee(input.ownerId(),false);
            if (count("SELECT count(*) FROM project_membership WHERE project_id=? AND employee_id=? AND left_at IS NULL",project,input.ownerId())!=1)
                fail("MATERIAL_OWNER_SCOPE","材料负责人必须是当前项目在职成员");
        }
        if (id==null) {
            if (count("SELECT count(*) FROM project_material WHERE project_id=?",project)>=2000) fail("MATERIAL_LIMIT","单项目最多维护 2000 条材料清单");
            id=UUID.randomUUID();
            jdbc.update("""
                INSERT INTO project_material(id,project_id,name,description,required,category_id,work_id,owner_id,due_date,directory_name,activity_id,service_id)
                VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
                """,id,project,input.name().trim(),input.description().trim(),input.required(),input.categoryId(),input.workId(),input.ownerId(),input.dueDate(),folder,input.activityId(),input.serviceId());
        } else jdbc.update("""
            UPDATE project_material SET name=?,description=?,required=?,category_id=?,work_id=?,owner_id=?,due_date=?,directory_name=?,
                activity_id=?,service_id=?,revision=revision+1,updated_at=now() WHERE project_id=? AND id=?
            """,input.name().trim(),input.description().trim(),input.required(),input.categoryId(),input.workId(),input.ownerId(),input.dueDate(),folder,input.activityId(),input.serviceId(),project,id);
        jdbc.update("UPDATE project_material SET custom_module_id=? WHERE project_id=? AND id=?",customModule,project,id);
        audit.record("MATERIAL_SAVE","project_material",id,project,input.reason(),before,require(project,id));
        return id;
    }
    /** 豁免优先于文件状态；撤销豁免时按实际可用文件重新计算收集结果。 */
    public void exemption(UUID project,UUID id,boolean exempt,ProjectRequests.RevisionInput input) {
        lock(project); var before=require(project,id); revision(before,input.revision());
        if (Boolean.TRUE.equals(before.get("retiredEvidence"))) fail("MATERIAL_ARCHIVED","该历史材料仅供查档");
        String expected=exempt?"MISSING":"EXEMPT";
        if (!expected.equals(before.get("status"))) fail("MATERIAL_STATE_CHANGED","仅未收集材料可豁免，仅已豁免材料可恢复");
        jdbc.update("""
            UPDATE project_material m SET status=CASE WHEN ? THEN 'EXEMPT' ELSE %s END,exemption_reason=?,exempted_by=?,exempted_at=CASE WHEN ? THEN now() ELSE NULL END,
                revision=revision+1,updated_at=now() WHERE project_id=? AND id=?
            """.formatted(COLLECTED_STATE),exempt,exempt?ProjectAudit.optionalReason(input.reason()):"",exempt?directory.actor().employeeId():null,exempt,project,id);
        audit.record(exempt?"MATERIAL_EXEMPT":"MATERIAL_RESTORE","project_material",id,project,input.reason(),before,require(project,id));
    }
    /** 和回收操作处于同一事务；只在完成状态发生变化时更新材料修订号。 */
    static void reconcileCollectedState(JdbcTemplate jdbc,UUID project,UUID material) {
        jdbc.update("""
            UPDATE project_material m SET status=next.status,revision=m.revision+1,updated_at=now()
            FROM (
                SELECT m.id,%s AS status FROM project_material m WHERE m.project_id=? AND m.id=?
                  AND NOT m.supplementary AND m.status<>'EXEMPT' AND m.agenda_material_kind IS DISTINCT FROM 'EVIDENCE'
                  AND NOT EXISTS (SELECT 1 FROM material_category c WHERE c.id=m.category_id AND c.name='讲师聘请依据')
            ) next WHERE m.id=next.id AND m.status<>next.status
            """.formatted(COLLECTED_STATE),project,material);
    }
    private void lock(UUID project) {
        directory.lockForProjectWrite(); jdbc.queryForList("SELECT id FROM project_record WHERE id=? FOR UPDATE",project);
        var p=projects.require(project); projects.requireManage(p);
        if (!Set.of("DRAFT","ACTIVE").contains(p.get("status"))) fail("PROJECT_READ_ONLY_STATE","当前项目状态不允许修改材料清单");
    }
    private Map<String,Object> require(UUID project,UUID id) {
        var rows=jdbc.queryForList(VIEW+" WHERE m.project_id=? AND m.id=?",project,id);
        if (rows.isEmpty()) missing(); return rows.getFirst();
    }
    private long count(String sql,Object... args) { return Objects.requireNonNull(jdbc.queryForObject(sql,Long.class,args)); }
    private static void missing() { throw new ApiException("MATERIAL_NOT_FOUND","材料记录不存在或无权访问",HttpStatus.NOT_FOUND); }
}

