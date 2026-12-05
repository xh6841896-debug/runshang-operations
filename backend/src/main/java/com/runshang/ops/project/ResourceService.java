package com.runshang.ops.project;

import static com.runshang.ops.project.TemplateCatalogService.*;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.identity.management.ProjectDirectory;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 回收主档不再供新业务选用，已有项目快照保持独立；共享主档按独立读写权限协作维护；使用历史始终叠加实时项目范围，资源维护不扩大项目管理范围。 */
@Service
@Transactional
@PreAuthorize("hasAuthority('resource:read')")
public class ResourceService {
    public enum Kind { ENTERPRISE, LECTURER, PARTNER, VENUE }
    public record Profile(@NotNull @Size(max=100) String contact,@NotNull @Size(max=40) String phone,
            @NotNull @Size(max=500) String address,@NotNull @Size(max=100) String industry,
            @NotNull @Size(max=1000) String businessStatus,@NotNull @Size(max=1000) String expertise,
            @NotNull @Size(max=160) String organization,@NotNull @Size(max=30) String resourceType,
            @Min(0) @Max(100000) int capacity,@NotNull @Size(max=1000) String facilities,
            @NotNull @Size(max=1000) String logistics,@NotNull @Size(max=2000) String notes,@Size(max=40) String lecturerPhone,@Size(max=100) String position) {
        // 旧主档的 phone 继续表示原联系人电话，新增本人电话不改变历史字段含义。
        public Profile {
            lecturerPhone=lecturerPhone==null?"":lecturerPhone;
            position=position==null?"":position;
        }
        public Profile(String contact,String phone,String address,String industry,String businessStatus,String expertise,String organization,String resourceType,int capacity,String facilities,String logistics,String notes,String lecturerPhone) {
            this(contact,phone,address,industry,businessStatus,expertise,organization,resourceType,capacity,facilities,logistics,notes,lecturerPhone,"");
        }
        public Profile(String contact,String phone,String address,String industry,String businessStatus,String expertise,String organization,String resourceType,int capacity,String facilities,String logistics,String notes) {
            this(contact,phone,address,industry,businessStatus,expertise,organization,resourceType,capacity,facilities,logistics,notes,"");
        }
    }
    public record Photo(@NotNull UUID fileId,@NotNull @PositiveOrZero Long revision) {}
    public record Input(@NotNull Kind kind,@NotBlank @Size(max=160) String name,@NotNull @Size(max=100) String region,
            @NotNull @Pattern(regexp="|[0-9A-Z]{18}") String creditCode,@NotNull @Valid Profile profile,
            @NotNull @Pattern(regexp="ACTIVE|DISABLED") String status,@NotNull @PositiveOrZero Long revision,
            boolean duplicateReviewed,@Size(max=1000) String reason) {}
    public record Merge(@NotNull UUID targetId,@NotNull @PositiveOrZero Long sourceRevision,@NotNull @PositiveOrZero Long targetRevision,
            @Min(0) long expectedUsageCount,@Size(max=1000) String reason,boolean confirmed) {}
    private final JdbcTemplate jdbc;
    private final ProjectDirectory directory;
    private final ProjectService projects;
    private final ProjectAudit audit;
    private final ObjectMapper mapper;
    public ResourceService(JdbcTemplate jdbc,ProjectDirectory directory,ProjectService projects,ProjectAudit audit,ObjectMapper mapper) {
        this.jdbc=jdbc; this.directory=directory; this.projects=projects; this.audit=audit; this.mapper=mapper;
    }
    // 主照片只从同一资源的未删除图片读取；未指定时仅讲师照片分类可作兼容头像，证书不会顶替。
    private static final String COVER="(SELECT f.id FROM resource_file_version f WHERE f.resource_id=business_resource.id AND f.deleted_at IS NULL AND f.purged_at IS NULL AND f.content_type IN ('image/png','image/jpeg') AND (CASE WHEN business_resource.main_photo_id IS NOT NULL THEN f.id=business_resource.main_photo_id ELSE business_resource.kind<>'LECTURER' OR f.category='讲师照片' END) ORDER BY f.uploaded_at DESC,f.id LIMIT 1) AS \"coverId\"";
    @Transactional(readOnly=true)
    public Map<String,Object> list(Kind kind,String search,int page) {return list(kind,search,page,"","","");}
    @Transactional(readOnly=true)
    public Map<String,Object> list(Kind kind,String search,int page,String region,String category,String state) {
        if(page<0 || page>100000 || search.length()>160 || region.length()>100 || category.length()>100 || !Set.of("","ACTIVE","DISABLED","REVIEW","MERGED").contains(state)) fail("INVALID_FILTER","查询条件超出范围");
        String classification="CASE WHEN kind='ENTERPRISE' THEN coalesce(nullif(profile->>'industry',''),profile->>'resourceType','') ELSE coalesce(profile->>'resourceType','') END";
        String where=" WHERE deleted_at IS NULL AND kind=? AND (? OR status='ACTIVE')";
        var args=new ArrayList<Object>(List.of(kind.name(),directory.canManageResources()));
        // 空关键词和地区原本匹配所有条目，省略后可避免默认列表逐行拼接主档及 JSON 字段。
        if(!search.trim().isEmpty()){
            where+=" AND concat_ws(' ',name,region,profile->>'organization',profile->>'expertise',profile->>'contact',profile->>'phone',profile->>'lecturerPhone') ILIKE ? ESCAPE '!'";
            args.add(pattern(search));
        }
        if(!region.trim().isEmpty()){where+=" AND region ILIKE ? ESCAPE '!'";args.add(pattern(region));}
        if(!category.isEmpty()){where+=" AND ("+classification+")=?";args.add(category);}
        if(!state.isEmpty()){where+=" AND status=?";args.add(state);}
        var paged=new ArrayList<>(args);paged.add(page*25);
        var rows=jdbc.queryForList("SELECT id,kind,name,region,"+COVER+",credit_code AS \"creditCode\",profile::text,status,revision FROM business_resource"+where+" ORDER BY updated_at DESC,id LIMIT 25 OFFSET ?",paged.toArray());
        rows.forEach(this::decode);
        return Map.of("items",rows,"total",Objects.requireNonNull(jdbc.queryForObject("SELECT count(*) FROM business_resource"+where,Long.class,args.toArray())),"page",page);
    }
    private String pattern(String value){return "%"+value.trim().replace("!","!!").replace("%","!%").replace("_","!_")+"%";}
    /** 主照片维护沿用资源读写权限与主档修订号；文件必须是该资源仍可读取的图片。 */
    @PreAuthorize("hasAuthority('resource:read') and hasAuthority('resource:manage')")
    public Map<String,Object> photo(UUID id,Photo input) {
        directory.lockForWrite();var before=require(id);revision(before,input.revision());
        if(!"LECTURER".equals(before.get("kind")) || "MERGED".equals(before.get("status"))) fail("RESOURCE_PHOTO_KIND","当前资源不能设置讲师主照片");
        if(jdbc.queryForObject("SELECT count(*) FROM resource_file_version WHERE id=? AND resource_id=? AND deleted_at IS NULL AND purged_at IS NULL AND content_type IN ('image/png','image/jpeg')",Long.class,input.fileId(),id)!=1) fail("RESOURCE_PHOTO_INVALID","请选择本讲师尚未删除的照片");
        jdbc.update("UPDATE business_resource SET main_photo_id=?,revision=revision+1,updated_at=now() WHERE id=?",input.fileId(),id);
        audit.record("RESOURCE_PHOTO","business_resource",id,null,"设置讲师主照片",Map.of("revision",input.revision()),Map.of("fileId",input.fileId()));return require(id);
    }
    /** 项目选用只公开启用资源名称和区域；总监的项目管理资格不开放全局主档、联系人或附件。 */
    @PreAuthorize("hasAuthority('project:read')")
    @Transactional(readOnly=true)
    public Map<String,Object> projectOptions(UUID project,Kind kind,String search,int page) {
        projects.requireManage(projects.require(project));
        if (page<0 || page>100000 || search.length()>160) fail("INVALID_FILTER","查询条件超出范围");
        String pattern="%"+search.trim().replace("!","!!").replace("%","!%").replace("_","!_")+"%";
        String where=" WHERE deleted_at IS NULL AND kind=? AND status='ACTIVE' AND (name ILIKE ? ESCAPE '!' OR region ILIKE ? ESCAPE '!')";
        var rows=jdbc.queryForList("SELECT id,kind,name,region,status FROM business_resource"+where+" ORDER BY updated_at DESC,id LIMIT 25 OFFSET ?",kind.name(),pattern,pattern,page*25);
        return Map.of("items",rows,"total",Objects.requireNonNull(jdbc.queryForObject("SELECT count(*) FROM business_resource"+where,Long.class,kind.name(),pattern,pattern)),"page",page);
    }
    /** 表单及批量导入预览共用资源类型与必填项规则。 */
    static void validateProfile(Input input) {
        if (input.kind()!=Kind.ENTERPRISE && !input.creditCode().isBlank()) fail("RESOURCE_CREDIT_KIND","只有企业资源使用统一社会信用代码");
        if (input.kind()==Kind.LECTURER && !Set.of("个人","机构").contains(input.profile().resourceType())) throw new ApiException("LECTURER_TYPE","讲师类型须为个人或机构",HttpStatus.BAD_REQUEST,Map.of("profile.resourceType","请选择个人或机构"));
        // 场地规则在字段旁反馈；空白字符串同样无效，不能只依赖浏览器 required。
        if (input.kind()==Kind.VENUE) {
            var fields=new LinkedHashMap<String,String>();
            if (input.profile().resourceType().isBlank()) fields.put("profile.resourceType","请填写场地类型");
            if (input.profile().address().isBlank()) fields.put("profile.address","请填写场地地址");
            if (!fields.isEmpty()) throw new ApiException("VENUE_REQUIRED","场地必须填写类型和地址",HttpStatus.BAD_REQUEST,fields);
        }
    }
    @PreAuthorize("hasAuthority('resource:read') and hasAuthority('resource:manage')")
    public UUID save(UUID id,Input input) {
        directory.lockForWrite(); Map<String,Object> before=id==null?null:require(id);
        if (before!=null) { revision(before,input.revision()); if (!input.kind().name().equals(before.get("kind")) || "MERGED".equals(before.get("status"))) fail("RESOURCE_IMMUTABLE","不能更改资源类型或编辑已合并来源"); }
        validateProfile(input);
        String state=input.status();
        // 无信用代码的相似企业进入人工复核队列，不能被新项目选用；明确复核后才启用。
        if (input.kind()==Kind.ENTERPRISE && input.creditCode().isBlank() && !input.duplicateReviewed()) {
            long similar=Objects.requireNonNull(jdbc.queryForObject("""
                SELECT count(*) FROM business_resource WHERE deleted_at IS NULL AND kind='ENTERPRISE' AND status<>'MERGED' AND (?::uuid IS NULL OR id<>?)
                    AND region=? AND (position(lower(trim(?)) in lower(name))>0 OR position(lower(name) in lower(trim(?)))>0)
                """,Long.class,id,id,input.region().trim(),input.name(),input.name()));
            if (similar>0) state="REVIEW";
        }
        if (id==null) { id=UUID.randomUUID(); jdbc.update("INSERT INTO business_resource(id,kind,name,region,credit_code,profile,status) VALUES (?,?,?,?,?,?::jsonb,?)",id,input.kind().name(),input.name().trim(),input.region().trim(),input.creditCode().isBlank()?null:input.creditCode(),json(input.profile()),state); }
        else jdbc.update("UPDATE business_resource SET name=?,region=?,credit_code=?,profile=?::jsonb,status=?,revision=revision+1,updated_at=now() WHERE id=?",input.name().trim(),input.region().trim(),input.creditCode().isBlank()?null:input.creditCode(),json(input.profile()),state,id);
        // 共享资源审计不挂项目，避免把全库联系人通过项目审计泄露给只读成员。
        audit.record("RESOURCE_SAVE","business_resource",id,null,input.reason(),before,require(id)); return id;
    }
    @PreAuthorize("hasAuthority('resource:read') and hasAuthority('project:read')")
    @Transactional(readOnly=true)
    public List<Map<String,Object>> history(UUID resource) {
        require(resource); var args=new ArrayList<Object>(List.of(directory.canManage(),directory.admin(),directory.actor().employeeId(),directory.actor().employeeId()));
        args.addAll(projects.scopeArgs()); args.add(resource);
        // 讲师记录解析到具体活动和议程；取消和授课确认独立返回，不能把关联课件自动算作已授课。
        var rows=jdbc.queryForList("""
            SELECT u.id,u.project_id AS "projectId",p.name AS "projectName",u.subject_kind AS "subjectKind",u.subject_id AS "subjectId",
                u.snapshot::text AS profile,u.internal_review AS "internalReview",u.created_at AS "createdAt",
                a.id AS "activityId",a.name AS "activityName",a.status AS "activityStatus",g.id AS "agendaId",g.name AS "agendaName",
                g.starts_at AS "startsAt",g.ends_at AS "endsAt",g.cancelled,g.confirmed_at AS "confirmedAt",
                (? AND (? OR p.manager_id=? OR EXISTS (SELECT 1 FROM project_membership m WHERE m.project_id=p.id AND m.employee_id=? AND m.responsibility='MANAGER' AND m.left_at IS NULL))
                    AND p.status='ACTIVE' AND a.status='PLANNED' AND NOT g.cancelled) AS "canLink"
            FROM project_resource_usage u JOIN project_record p ON p.id=u.project_id
                LEFT JOIN activity_agenda g ON u.subject_kind='AGENDA_LECTURER' AND g.id=u.subject_id AND g.project_id=p.id
                LEFT JOIN project_activity a ON a.id=g.activity_id AND a.project_id=p.id WHERE
            """+ProjectService.SCOPE+" AND u.resource_id=? AND (u.subject_kind<>'AGENDA_LECTURER' OR ("+CoursewareService.modules()+")) ORDER BY coalesce(g.starts_at,u.created_at) DESC,u.id LIMIT 500",args.toArray());
        rows.forEach(this::decode); return rows;
    }
    @PreAuthorize("hasRole('SYSTEM_ADMIN') and hasAuthority('resource:read') and hasAuthority('resource:manage')")
    @Transactional(readOnly=true)
    public Map<String,Object> mergePreview(UUID source,UUID target) {
        return Map.of("source",require(source),"target",require(target),"usageCount",Objects.requireNonNull(jdbc.queryForObject("SELECT count(*) FROM project_resource_usage WHERE resource_id=?",Long.class,source)),
                "projects",jdbc.queryForList("SELECT p.id,p.name,count(*) AS usages FROM project_resource_usage u JOIN project_record p ON p.id=u.project_id WHERE u.resource_id=? GROUP BY p.id,p.name ORDER BY p.name,p.id",source));
    }
    @PreAuthorize("hasRole('SYSTEM_ADMIN') and hasAuthority('resource:read') and hasAuthority('resource:manage')")
    public void merge(UUID source,Merge input) {
        directory.lockForWrite(); var from=require(source); var to=require(input.targetId());
        revision(from,input.sourceRevision()); revision(to,input.targetRevision());
        if (!input.confirmed() || source.equals(input.targetId()) || !"ENTERPRISE".equals(from.get("kind")) || !"ENTERPRISE".equals(to.get("kind")) || "MERGED".equals(from.get("status")) || !"ACTIVE".equals(to.get("status"))) fail("INVALID_ENTERPRISE_MERGE","合并须确认不同企业来源及启用的目标企业");
        if (!Objects.equals(jdbc.queryForObject("SELECT count(*) FROM project_resource_usage WHERE resource_id=?",Long.class,source),input.expectedUsageCount())) fail("MERGE_SCOPE_CHANGED","关联范围已变化，请重新预览合并影响");
        int migrated=jdbc.update("UPDATE project_resource_usage SET resource_id=? WHERE resource_id=?",input.targetId(),source);
        // 统一资源使用索引迁移，业务记录保留历史来源 ID；不改写关闭项目名单或辅导内容。
        jdbc.update("UPDATE business_resource SET status='MERGED',merged_into=?,revision=revision+1,updated_at=now() WHERE id=?",input.targetId(),source);
        jdbc.update("UPDATE business_resource SET revision=revision+1,updated_at=now() WHERE id=?",input.targetId());
        audit.record("ENTERPRISE_MERGE","business_resource",source,null,input.reason(),from,Map.of("targetId",input.targetId(),"migratedUsages",migrated,"sourceRetained",true));
    }
    /** 此内部方法由已授权的项目写服务调用；快照只在第一次使用时复制，资源更新不反写历史。 */
    @PreAuthorize("hasAuthority('project:read')")
    void use(UUID project,UUID resource,Kind expected,String subjectKind,UUID subject) {
        if (resource==null) return;
        projects.requireManage(projects.require(project));
        var existing=jdbc.queryForList("SELECT id FROM project_resource_usage WHERE project_id=? AND source_resource_id=? AND subject_kind=? AND subject_id=?",project,resource,subjectKind,subject);
        if (!existing.isEmpty()) return;
        var row=require(resource);
        if (!expected.name().equals(row.get("kind")) || !"ACTIVE".equals(row.get("status"))) fail("RESOURCE_UNAVAILABLE","所选资源类型不符或已停用，请重新选择");
        jdbc.update("INSERT INTO project_resource_usage(project_id,resource_id,source_resource_id,subject_kind,subject_id,snapshot) VALUES (?,?,?,?,?,?::jsonb)",project,resource,resource,subjectKind,subject,json(row));
    }
    /** 项目写入校验先复核项目管理范围，不能凭 assigned-manage 枚举任意主档内容。 */
    @PreAuthorize("hasAuthority('project:read')")
    Map<String,Object> requireForProject(UUID project,UUID resource) { projects.requireManage(projects.require(project)); return require(resource); }
    Map<String,Object> require(UUID id) { var rows=jdbc.queryForList("SELECT id,kind,name,region,"+COVER+",credit_code AS \"creditCode\",profile::text,status,revision FROM business_resource WHERE deleted_at IS NULL AND id=?",id); if (rows.isEmpty()) throw new ApiException("RESOURCE_NOT_FOUND","资源不存在",HttpStatus.NOT_FOUND); var row=rows.getFirst(); decode(row); return row; }
    private void decode(Map<String,Object> row) { try { row.put("profile",mapper.readTree((String)row.get("profile"))); } catch (JsonProcessingException e) { throw new IllegalStateException("资源快照格式异常",e); } }
    private String json(Object value) { try { return mapper.writeValueAsString(value); } catch (JsonProcessingException e) { throw new IllegalStateException("资源序列化失败",e); } }
}
