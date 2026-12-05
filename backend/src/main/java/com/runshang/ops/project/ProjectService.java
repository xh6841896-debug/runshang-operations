package com.runshang.ops.project;

import static com.runshang.ops.project.ProjectRequests.*;
import static com.runshang.ops.project.TemplateCatalogService.*;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.identity.management.ProjectDirectory;
import java.util.*;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 项目资料和成员应用服务；列表、直达、日志及每次修改都使用同一实时范围规则。 */
@Service
@Transactional
@PreAuthorize("hasAuthority('project:read')")
public class ProjectService {
    private final JdbcTemplate jdbc;
    private final ProjectDirectory directory;
    private final ProjectAudit audit;
    private final ObjectMapper mapper;
    // 列表和详情共用有效任务口径；已取消任务退出分母但保留记录，不冒充已完成或项目结项。
    private static final String VIEW = """
            SELECT p.id,p.code,p.name,p.type_id AS "typeId",p.department_id AS "departmentId",d.name AS "departmentName",
                p.manager_id AS "managerId",e.display_name AS "managerName",p.service_unit AS "serviceUnit",p.region,
                p.target_audience AS "targetAudience",p.objective,to_char(p.start_date,'YYYY-MM-DD"T"HH24:MI') AS "startDate",to_char(p.end_date,'YYYY-MM-DD"T"HH24:MI') AS "endDate",
                task_counts.total AS "taskTotal",task_counts.completed AS "taskCompleted",
                round(100.0 * task_counts.completed / nullif(task_counts.total,0))::integer AS progress,
                p.status,p.revision,p.confirmer_id AS "confirmerId",c.display_name AS "confirmerName",p.confirmed_by AS "confirmedBy",p.confirmed_at AS "confirmedAt",
                p.custom_modules::text AS "customModules",p.execution_initialized AS "executionInitialized",p.template_snapshot::text AS snapshot,p.created_at AS "createdAt",p.updated_at AS "updatedAt",
                coalesce(p.enabled_modules,p.template_snapshot->'definition'->'modules')::text AS "enabledModules"
            FROM %s p JOIN iam_department d ON d.id=p.department_id JOIN iam_employee e ON e.id=p.manager_id
                LEFT JOIN iam_employee c ON c.id=p.confirmer_id
                LEFT JOIN LATERAL (SELECT count(*) AS total,count(*) FILTER (WHERE w.status='COMPLETED') AS completed
                    FROM project_work w WHERE w.project_id=p.id AND w.kind='TASK' AND w.status<>'CANCELLED') task_counts ON true
            """;
    static final String ACCESS_SCOPE = ProjectScopePolicy.sql("project:read",false);
    // 回收项目在统一范围入口隐藏，工作台、报表和模块直达共用此过滤。
    static final String SCOPE = "p.deleted_at IS NULL AND "+ACCESS_SCOPE;
    public ProjectService(JdbcTemplate jdbc, ProjectDirectory directory, ProjectAudit audit, ObjectMapper mapper) {
        this.jdbc=jdbc; this.directory=directory; this.audit=audit; this.mapper=mapper;
    }

    @Transactional(readOnly=true)
    public Map<String,Object> list(String search, UUID typeId, int page) {
        if (page<0 || page>100000 || search.length()>160) fail("INVALID_PAGE","查询条件或页码超出范围");
        List<Object> args=scopeArgs();
        String where=" WHERE "+SCOPE;
        if (!search.isBlank()) {
            // 搜索按普通文本处理，百分号和下划线不能扩大为通配查询。
            where+=" AND (p.name ILIKE ? ESCAPE '!' OR p.code ILIKE ? ESCAPE '!')";
            String pattern="%"+search.trim().replace("!","!!").replace("%","!%").replace("_","!_")+"%";
            args.add(pattern); args.add(pattern);
        }
        if (typeId!=null) { where+=" AND p.type_id=?"; args.add(typeId); }
        Long total=jdbc.queryForObject("SELECT count(*) FROM project_record p"+where,Long.class,args.toArray());
        args.add(25); args.add(page*25);
        // 先按既有授权和搜索条件挑出当前页，任务进度只聚合本页，避免为未展示的项目计算进度。
        String order=" ORDER BY p.created_at DESC,p.id";
        String selected="(SELECT p.* FROM project_record p"+where+order+" LIMIT ? OFFSET ?)";
        var rows=jdbc.queryForList(VIEW.formatted(selected)+order,args.toArray());
        rows.forEach(this::decode);
        return Map.of("items",rows,"total",total==null?0:total,"page",page,"pageSize",25);
    }

    /** 新建入口直接列出启用类型；版本列表只为旧客户端保留，不是新项目创建的前置步骤。 */
    @Transactional(readOnly=true)
    public Map<String,Object> catalog() {
        var types=jdbc.queryForList("SELECT id,code,name,description,default_modules::text AS modules,confirmation_role AS \"confirmationRole\" FROM project_type WHERE deleted_at IS NULL AND status='ACTIVE' ORDER BY sort_order,code");
        types.forEach(row -> row.put("modules",read((String)row.get("modules"))));
        var versions=jdbc.queryForList("""
                SELECT v.id,t.type_id AS "typeId",v.version,v.snapshot::text AS snapshot
                FROM project_template_version v JOIN project_template t ON t.id=v.template_id AND v.version=t.published_version
                JOIN project_type ty ON ty.id=t.type_id WHERE t.status='ACTIVE' AND ty.status='ACTIVE' AND ty.deleted_at IS NULL ORDER BY t.code
                """);
        versions.forEach(this::decode);
        return Map.of("types",types,"versions",versions);
    }

    @PreAuthorize("hasAuthority('project:read') and (hasAuthority('project:manage') or hasAuthority('project:assigned-manage'))")
    @Transactional(readOnly=true)
    public Map<String,Object> options(UUID project) {
        if (project!=null) requireManage(require(project));
        return directory.options();
    }

    @Transactional(readOnly=true)
    public Map<String,Object> detail(UUID id) {
        var project=require(id);
        var memberRows=members(id);
        project.put("members",memberRows);
        boolean managing=canManage(project);
        project.put("canManage",managing);
        UUID actor=directory.actor().employeeId();
        var membership=memberRows.stream().filter(member->actor.equals(member.get("employeeId")) && member.get("leftAt")==null).findFirst();
        // 身份说明与操作能力分开：成员关系本身不授予管理权，独立角色范围也不会被成员标签覆盖。
        String currentRole;
        if(actor.equals(project.get("managerId"))) currentRole="OWNER";
        else if(managing) currentRole=membership.filter(member->"MANAGER".equals(member.get("responsibility"))).isPresent()?"CO_MANAGER":"AUTHORIZED_MANAGER";
        else currentRole=membership.isPresent()?"MEMBER":"VIEWER";
        project.put("currentRole",currentRole);
        project.put("canReportIssue","ACTIVE".equals(project.get("status")) && (managing || canExecuteMember(id)));
        return project;
    }

    @PreAuthorize("hasAuthority('project:read') and (hasAuthority('project:manage') or hasAuthority('project:assigned-manage'))")
    public UUID create(CreateInput input) {
        directory.lockForProjectWrite();
        var d=normalize(input.details(),directory.actor().departmentId(),directory.actor().employeeId());
        validateDetails(d);
        // 新建项目负责人必须属于所选部门；成员跨部门协作与后续正式交接不在此边界扩大或收紧。
        var manager=directory.requireEmployee(d.managerId(),true);
        if(!d.departmentId().equals(manager.get("departmentId"))) throw new ApiException("PROJECT_MANAGER_DEPARTMENT","新建项目的负责人必须属于所选部门",HttpStatus.BAD_REQUEST,Map.of("details.managerId","请选择所属部门内的负责人"));
        String code=creationCode(input.code());
        if(jdbc.queryForObject("SELECT count(*) FROM (VALUES (CAST(NULL AS uuid),CAST(? AS uuid),CAST(? AS uuid))) p(id,department_id,manager_id) WHERE "+ProjectScopePolicy.sql("MANAGE",true),Long.class,d.departmentId(),d.managerId(),directory.actor().employeeId())==0)
            throw new ApiException("PROJECT_CREATE_SCOPE","当前角色的维护范围不允许创建此项目",HttpStatus.FORBIDDEN);
        if (!directory.admin() && (!directory.actor().employeeId().equals(d.managerId()) || !directory.actor().departmentId().equals(d.departmentId())))
            throw new ApiException("PROJECT_CREATE_SCOPE","项目主管和部门总监只能以本人为负责人、在本人部门创建项目",HttpStatus.FORBIDDEN);
        String snapshot;
        if (input.templateVersionId()==null) {
            var types=jdbc.queryForList("SELECT id,code,name,description,default_modules::text AS modules,confirmation_role AS role FROM project_type WHERE id=? AND deleted_at IS NULL AND status='ACTIVE'",input.typeId());
            if (types.isEmpty()) throw new ApiException("PROJECT_TYPE_UNAVAILABLE","项目类型已停用或不存在，请重新选择",HttpStatus.CONFLICT);
            var type=types.getFirst();
            var modules=mapper.convertValue(read((String)type.get("modules")),new com.fasterxml.jackson.core.type.TypeReference<Set<TemplateDefinition.Module>>(){});
            var definition=TemplateDefinition.forType(modules,TemplateDefinition.ConfirmationRole.valueOf((String)type.get("role")));
            // 配置冻结在项目自身记录中；之后修改类型只影响新项目，不创建隐藏模板或虚构发布版本。
            snapshot=json(Map.of("source","TYPE","typeId",input.typeId(),"typeCode",type.get("code"),"typeName",type.get("name"),"description",type.get("description"),"definition",definition));
        } else {
            var versions=jdbc.queryForList("""
                SELECT v.snapshot::text FROM project_template_version v JOIN project_template t ON t.id=v.template_id
                JOIN project_type ty ON ty.id=t.type_id WHERE v.id=? AND t.type_id=? AND v.version=t.published_version
                    AND t.status='ACTIVE' AND ty.status='ACTIVE' AND ty.deleted_at IS NULL
                """,input.templateVersionId(),input.typeId());
            if (versions.isEmpty()) throw new ApiException("TEMPLATE_UNAVAILABLE","所选模板已更新、停用或与类型不匹配，请重新选择",HttpStatus.CONFLICT);
            snapshot=(String)versions.getFirst().get("snapshot");
        }
        UUID id=UUID.randomUUID();
        try { jdbc.update("""
                INSERT INTO project_record(id,code,type_id,template_version_id,template_snapshot,name,department_id,manager_id,
                    service_unit,region,target_audience,objective,start_date,end_date,created_by)
                VALUES (?,coalesce(?,next_project_code()),?,?,?::jsonb,?,?,?,?,?,?,?,?,?,?)
                """,id,code,input.typeId(),input.templateVersionId(),snapshot,d.name().trim(),d.departmentId(),d.managerId(),
                d.serviceUnit().trim(),d.region().trim(),d.targetAudience().trim(),d.objective().trim(),d.startDate(),d.endDate(),directory.actor().employeeId());
        } catch (DuplicateKeyException conflict) {
            throw new ApiException("PROJECT_CODE_EXISTS","项目编号已存在，请修改编号或留空自动生成",HttpStatus.CONFLICT);
        }
        // 复制类型默认资料模块，后续修改类型不会影响已创建项目的独立配置。
        jdbc.update("UPDATE project_record SET custom_modules=(SELECT custom_modules FROM project_type WHERE id=?) WHERE id=?",input.typeId(),id);
        jdbc.update("INSERT INTO project_membership(project_id,employee_id,responsibility,duties) VALUES (?,?,'MANAGER','项目负责人')",id,d.managerId());
        // 创建即生成独立清单，旧快照未配置分类时保留待分类，不猜测正式材料规则。
        jdbc.update("""
                INSERT INTO project_material(project_id,name,description,required,template_index,category_id,directory_name)
                SELECT p.id,item->>'name',coalesce(item->>'description',''),coalesce((item->>'required')::boolean,false),ordinality::integer,
                    (item->>'categoryId')::uuid,coalesce(item->>'directoryName','项目材料')
                FROM project_record p CROSS JOIN LATERAL jsonb_array_elements(p.template_snapshot->'definition'->'materials')
                    WITH ORDINALITY AS preset(item,ordinality) WHERE p.id=?
                """,id);
        audit.record("PROJECT_CREATE","project",id,id,input.reason(),null,require(id));
        return id;
    }

    @PreAuthorize("hasAuthority('project:read') and (hasAuthority('project:manage') or hasAuthority('project:assigned-manage'))")
    public void update(UUID id, UpdateInput input) {
        var before=lockProject(id,input.revision());
        var d=normalize(input.details(),(UUID)before.get("departmentId"),(UUID)before.get("managerId")); validateDetails(d);
        if (!directory.admin() && !before.get("departmentId").equals(d.departmentId()))
            throw new ApiException("PROJECT_DEPARTMENT_SCOPE","只有系统管理员可调整项目所属部门",HttpStatus.FORBIDDEN);
        validatePeriodChanges(id,before,d);
        if (!before.get("managerId").equals(d.managerId())) {
            var pending=pendingAssignments(id,(UUID)before.get("managerId"));
            if (hasPending(pending) && !input.transferAssignments()) throw new ApiException("MEMBER_HANDOVER_REQUIRED","请确认将原负责人的未完成工作和待交材料移交给新负责人",HttpStatus.CONFLICT,Map.of("transferAssignments","请核对并确认负责人交接"));
            // 转交负责人后，原负责人保留普通成员关系，不隐式保留管理权限。
            replaceMembership(id,(UUID)before.get("managerId"),"MEMBER","原项目负责人");
            replaceMembership(id,d.managerId(),"MANAGER","项目负责人");
            if (hasPending(pending)) transferAssignments(id,(UUID)before.get("managerId"),d.managerId(),pending,input.reason());
        }
        jdbc.update("""
                UPDATE project_record SET name=?,department_id=?,manager_id=?,service_unit=?,region=?,target_audience=?,
                    objective=?,start_date=?,end_date=?,revision=revision+1,updated_at=now() WHERE id=?
                """,d.name().trim(),d.departmentId(),d.managerId(),d.serviceUnit().trim(),d.region().trim(),d.targetAudience().trim(),d.objective().trim(),d.startDate(),d.endDate(),id);
        audit.record("PROJECT_UPDATE","project",id,id,input.reason(),before,require(id));
    }

    @PreAuthorize("hasAuthority('project:read') and (hasAuthority('project:manage') or hasAuthority('project:assigned-manage'))")
    public void saveMember(UUID id, MemberInput input) {
        var project=lockProject(id,input.revision());
        directory.requireEmployee(input.employeeId(),"MANAGER".equals(input.responsibility()));
        if (project.get("managerId").equals(input.employeeId()) && !"MANAGER".equals(input.responsibility())) fail("PROJECT_OWNER_REQUIRED","请先转交项目负责人，再调整其成员职责");
        var before=members(id);
        long active=before.stream().filter(m -> m.get("leftAt")==null).count();
        boolean existing=before.stream().anyMatch(m -> m.get("leftAt")==null && input.employeeId().equals(m.get("employeeId")));
        if (!existing && active>=200) fail("PROJECT_TEAM_LIMIT","一个项目最多配置 200 名有效成员");
        replaceMembership(id,input.employeeId(),input.responsibility(),input.duties()==null?"":input.duties().trim());
        touch(id);
        audit.record("PROJECT_MEMBER_SAVE","project",id,id,input.reason(),before,members(id));
    }

    /** 批量授权在单一项目行锁与版本内完成；已有成员保持原职责，避免一次勾选意外降权。 */
    @PreAuthorize("hasAuthority('project:read') and (hasAuthority('project:manage') or hasAuthority('project:assigned-manage'))")
    public void saveMembers(UUID id, MembersInput input) {
        lockProject(id,input.revision());
        var employeeIds=new LinkedHashSet<>(input.employeeIds());
        employeeIds.forEach(employee -> directory.requireEmployee(employee,"MANAGER".equals(input.responsibility())));
        var before=members(id);
        var active=before.stream().filter(member -> member.get("leftAt")==null).map(member -> (UUID)member.get("employeeId")).collect(java.util.stream.Collectors.toSet());
        employeeIds.removeAll(active);
        if (active.size()+employeeIds.size()>200) fail("PROJECT_TEAM_LIMIT","一个项目最多配置 200 名有效成员");
        if (employeeIds.isEmpty()) return;
        employeeIds.forEach(employee -> replaceMembership(id,employee,input.responsibility(),optional(input.duties())));
        touch(id);
        audit.record("PROJECT_MEMBER_BATCH_ADD","project",id,id,input.reason(),before,members(id));
    }

    @PreAuthorize("hasAuthority('project:read') and (hasAuthority('project:manage') or hasAuthority('project:assigned-manage'))")
    public void removeMember(UUID id, UUID employeeId, MemberRemovalInput input) {
        var project=lockProject(id,input.revision());
        if (project.get("managerId").equals(employeeId)) fail("PROJECT_OWNER_REQUIRED","请先转交项目负责人，再移出该员工");
        var before=members(id);
        var pending=pendingAssignments(id,employeeId);
        if(hasPending(pending)) {
            if(input.handoverTo()==null) throw new ApiException("MEMBER_HANDOVER_REQUIRED","该成员仍有未完成工作或待交材料，请先选择交接人或处理相关记录",HttpStatus.CONFLICT,Map.of("handoverTo","请选择交接人"));
            transferAssignments(id,employeeId,input.handoverTo(),pending,input.reason());
        }
        if (jdbc.update("UPDATE project_membership SET left_at=now() WHERE project_id=? AND employee_id=? AND left_at IS NULL",id,employeeId)!=1)
            fail("PROJECT_MEMBER_NOT_FOUND","该员工已不在当前项目成员中，请刷新列表");
        touch(id);
        audit.record("PROJECT_MEMBER_REMOVE","project",id,id,input.reason(),before,members(id));
    }

    /** 反馈能力要求有效项目成员及执行权限，不因看得到项目而取得写入能力。 */
    boolean canExecuteMember(UUID project) {
        if(directory.actor().getAuthorities().stream().noneMatch(authority->authority.getAuthority().equals("project:execute")))return false;
        return jdbc.queryForObject("SELECT count(*) FROM project_membership WHERE project_id=? AND employee_id=? AND left_at IS NULL",Long.class,project,directory.actor().employeeId())>0;
    }
    @Transactional(readOnly=true)
    public Map<String,Object> handoverPreview(UUID id,UUID employee) {
        requireManage(require(id));
        return pendingAssignments(id,employee);
    }
    /** 仅汇总尚未完成的责任，已完成结果和历史署名不会随交接改写。 */
    private Map<String,Object> pendingAssignments(UUID project,UUID employee) {
        return Map.of("work",jdbc.queryForList("SELECT id,name,kind,owner_id AS \"ownerId\",to_json(collaborators)::text AS collaborators FROM project_work WHERE project_id=? AND status NOT IN ('COMPLETED','CANCELLED') AND (owner_id=? OR ?=ANY(collaborators)) ORDER BY created_at,id",project,employee,employee),
                "materials",jdbc.queryForList("SELECT id,name,status,owner_id AS \"ownerId\" FROM project_material WHERE project_id=? AND owner_id=? AND status NOT IN ('COMPLETED','EXEMPT') ORDER BY created_at,id",project,employee));
    }
    private boolean hasPending(Map<String,Object> pending) {return !((List<?>)pending.get("work")).isEmpty() || !((List<?>)pending.get("materials")).isEmpty();}
    /** 调用方已经取得组织与项目写锁；交接、成员变更和审计必须在同一事务提交。 */
    private void transferAssignments(UUID project,UUID from,UUID to,Map<String,Object> pending,String reason) {
        if(from.equals(to)) throw new ApiException("HANDOVER_TARGET_INVALID","交接人不能是原责任人",HttpStatus.BAD_REQUEST,Map.of("handoverTo","请选择其他项目成员"));
        directory.requireEmployee(to,false);
        if(jdbc.queryForObject("SELECT count(*) FROM project_membership WHERE project_id=? AND employee_id=? AND left_at IS NULL",Long.class,project,to)==0)
            throw new ApiException("HANDOVER_TARGET_INVALID","交接人必须是当前项目有效成员",HttpStatus.BAD_REQUEST,Map.of("handoverTo","请选择当前项目成员"));
        boolean manages=jdbc.queryForObject("SELECT count(*) FROM project_record p WHERE p.id=? AND "+ProjectScopePolicy.sql("MANAGE",true),Long.class,project,to)>0;
        boolean hasWork=!((List<?>)pending.get("work")).isEmpty();
        boolean executes=!hasWork || manages || jdbc.queryForObject("SELECT count(*) FROM iam_employee_role er JOIN iam_role r ON r.id=er.role_id AND r.status='ACTIVE' JOIN iam_role_permission rp ON rp.role_id=r.id JOIN iam_permission permission ON permission.id=rp.permission_id WHERE er.employee_id=? AND permission.code='project:execute'",Long.class,to)>0;
        boolean includesStages=((List<?>)pending.get("work")).stream().anyMatch(value->Set.of("STAGE","MILESTONE").contains(((Map<?,?>)value).get("kind")));
        if(!manages && (includesStages || !executes)) throw new ApiException("HANDOVER_TARGET_INVALID",includesStages?"交接包含项目阶段，请选择具备本项目管理权限的成员":"交接人没有执行权限，请选择可处理工作的项目成员",HttpStatus.BAD_REQUEST,Map.of("handoverTo","交接人权限不足"));
        jdbc.update("UPDATE project_work SET owner_id=CASE WHEN owner_id=? THEN ? ELSE owner_id END,collaborators=ARRAY(SELECT DISTINCT value FROM unnest(array_replace(collaborators,?,?)) value),revision=revision+1,updated_at=now() WHERE project_id=? AND status NOT IN ('COMPLETED','CANCELLED') AND (owner_id=? OR ?=ANY(collaborators))",from,to,from,to,project,from,from);
        jdbc.update("UPDATE project_material SET owner_id=?,revision=revision+1,updated_at=now() WHERE project_id=? AND owner_id=? AND status NOT IN ('COMPLETED','EXEMPT')",to,project,from);
        audit.record("PROJECT_MEMBER_HANDOVER","project",project,project,reason,Map.of("employeeId",from,"assignments",pending),Map.of("employeeId",to));
    }
    /** 只在项目周期被修改时核对已有工作、活动和材料，避免静默把已安排内容排除在新周期之外。 */
    private void validatePeriodChanges(UUID id,Map<String,Object> before,Details details) {
        for(boolean start:new boolean[]{true,false}) {
            String field=start?"startDate":"endDate";
            var value=start?details.startDate():details.endDate();
            if(value==null || value.toString().equals(String.valueOf(before.get(field))))continue;
            String comparison=start?"<":">",activityField=start?"starts_at":"ends_at";
            var conflicts=jdbc.queryForList("SELECT name FROM project_work WHERE project_id=? AND status<>'CANCELLED' AND (start_date "+comparison+" ?::date OR due_date "+comparison+" ?::date) UNION ALL SELECT name FROM project_activity WHERE project_id=? AND status<>'CANCELLED' AND ("+activityField+" AT TIME ZONE 'Asia/Shanghai') "+comparison+" ?::timestamp UNION ALL SELECT name FROM project_material WHERE project_id=? AND status<>'EXEMPT' AND due_date "+comparison+" ?::date LIMIT 1",id,value.toLocalDate(),value.toLocalDate(),id,value,id,value.toLocalDate());
            if(!conflicts.isEmpty()) throw new ApiException("PROJECT_PERIOD_CONFLICT","新项目周期不能排除已经安排的工作、活动或材料",HttpStatus.CONFLICT,Map.of("details."+field,"请先调整关联安排："+conflicts.getFirst().get("name")));
        }
    }

    @Transactional(readOnly=true)
    public Map<String,Object> logs(UUID id,int page) {
        require(id);
        if (page<0 || page>100000) fail("INVALID_PAGE","页码超出范围");
        // 匿名报名来自外部企业，不虚构员工操作者；其余历史记录沿用原有员工名称。
        var rows=jdbc.queryForList("""
                SELECT a.id,a.action,a.reason,a.occurred_at AS "occurredAt",CASE WHEN a.action='PUBLIC_REGISTRATION' THEN '企业报名' WHEN a.action IN ('WECHAT_BIND','WECHAT_CHECKIN') THEN '参会人微信' ELSE e.display_name END AS "actorName",
                    a.before_data::text AS "beforeData",a.after_data::text AS "afterData",a.request_id AS "requestId"
                FROM business_audit_log a LEFT JOIN iam_employee e ON e.id=a.actor_employee_id
                WHERE a.project_id=? ORDER BY a.occurred_at DESC,a.id LIMIT 25 OFFSET ?
                """,id,page*25);
        rows.forEach(row -> { row.put("beforeData",read((String)row.get("beforeData"))); row.put("afterData",read((String)row.get("afterData"))); });
        return Map.of("items",rows,"page",page,"total",Objects.requireNonNull(jdbc.queryForObject("SELECT count(*) FROM business_audit_log WHERE project_id=?",Long.class,id)));
    }

    List<Object> scopeArgs() {
        var actor=directory.actor();
        return new ArrayList<>(List.of(actor.employeeId()));
    }
    Map<String,Object> require(UUID id) {
        var args=scopeArgs(); args.add(id);
        var rows=jdbc.queryForList(VIEW.formatted("project_record")+" WHERE "+SCOPE+" AND p.id=?",args.toArray());
        if (rows.isEmpty()) throw new ApiException("PROJECT_NOT_FOUND","项目不存在或无权访问",HttpStatus.NOT_FOUND);
        var row=rows.getFirst(); decode(row); return row;
    }
    boolean canManage(Map<String,Object> project) {
        return canAction((UUID)project.get("id"),"MANAGE",true);
    }
    public boolean canAction(UUID project,String action,boolean write) {
        return jdbc.queryForObject("SELECT count(*) FROM project_record p WHERE p.id=? AND p.deleted_at IS NULL AND "+ProjectScopePolicy.sql(action,write),Long.class,project,directory.actor().employeeId())>0;
    }
    public void requireAction(UUID project,String action,boolean write) {
        if(!canAction(project,action,write))throw new ApiException("PROJECT_ACTION_FORBIDDEN","当前角色未获准在此项目执行该操作",HttpStatus.FORBIDDEN);
    }

    /** 材料负责人只可给本人负责的材料追加文件；实时成员授权失效后立即失去上传能力。 */
    boolean canUploadMaterial(Map<String,Object> project,Object ownerId) {return materialUploadAccess(project).test(ownerId);}
    /** 供同一次材料列表批量计算能力，避免每一行重复查角色及成员关系；写入和慢操作后重新计算。 */
    java.util.function.Predicate<Object> materialUploadAccess(Map<String,Object> project) {
        if(!Set.of("DRAFT","ACTIVE").contains(project.get("status")))return owner->false;
        if(canManage(project))return owner->true;
        UUID employee=directory.actor().employeeId();boolean member=jdbc.queryForObject("SELECT count(*) FROM project_membership WHERE project_id=? AND employee_id=? AND left_at IS NULL",Long.class,project.get("id"),employee)>0;
        return owner->member&&employee.equals(owner);
    }
    void requireManage(Map<String,Object> project) {
        if (!canManage(project)) throw new ApiException("PROJECT_READ_ONLY","当前账号只有项目查看权限",HttpStatus.FORBIDDEN);
    }
    private Map<String,Object> lockProject(UUID id, Long revision) {
        directory.lockForProjectWrite();
        // 写锁取得后再查成员和角色，避免等待中的请求沿用已撤销的项目管理授权。
        jdbc.queryForList("SELECT id FROM project_record WHERE id=? FOR UPDATE",id);
        var project=require(id); requireManage(project); revision(project,revision);
        // 执行中仍可维护成员；终态及待确认状态保持冻结，撤回后可更换失效确认人。
        if (!Set.of("DRAFT","ACTIVE").contains(project.get("status"))) fail("PROJECT_READ_ONLY_STATE","当前状态不允许维护项目资料或成员");
        return project;
    }
    /** 编号只在创建时写入；同年度事务串行分配，手工重复不会泄漏已有项目内容。 */
    private String creationCode(String requested) {
        String code=optional(requested);
        if (!code.isEmpty() && !code.matches("[A-Za-z0-9][A-Za-z0-9_-]{0,63}"))
            throw new ApiException("PROJECT_CODE_INVALID","项目编号限 1 至 64 位字母、数字、短横线或下划线，首位须为字母或数字",HttpStatus.BAD_REQUEST,Map.of("code","项目编号限 1 至 64 位字母、数字、短横线或下划线，首位须为字母或数字"));
        jdbc.execute("SELECT pg_advisory_xact_lock(712091028,extract(year FROM timezone('Asia/Shanghai',now()))::integer)");
        if (!code.isEmpty() && Boolean.TRUE.equals(jdbc.queryForObject("SELECT EXISTS (SELECT 1 FROM project_record WHERE code=?)",Boolean.class,code)))
            throw new ApiException("PROJECT_CODE_EXISTS","项目编号已存在，请修改编号或留空自动生成",HttpStatus.CONFLICT);
        return code.isEmpty()?null:code;
    }
    private void validateDetails(Details d) {
        directory.requireEmployee(d.managerId(),true);
        if (Objects.requireNonNull(jdbc.queryForObject("SELECT count(*) FROM iam_department WHERE id=? AND status='ACTIVE'",Long.class,d.departmentId()))!=1)
            fail("PROJECT_DEPARTMENT_DISABLED","请选择启用的项目所属部门");
        if (d.startDate()!=null && d.endDate()!=null && d.endDate().isBefore(d.startDate())) throw new ApiException("PROJECT_DATE_RANGE","结束日期不能早于开始日期",HttpStatus.BAD_REQUEST,Map.of("details.endDate","结束日期不能早于开始日期"));
    }
    /** 选填字段允许旧客户端传空串或新客户端省略；组织默认值来自认证上下文或项目原值。 */
    private Details normalize(Details d,UUID department,UUID manager) {
        return new Details(d.name(),d.departmentId()==null?department:d.departmentId(),d.managerId()==null?manager:d.managerId(),
                optional(d.serviceUnit()),optional(d.region()),optional(d.targetAudience()),optional(d.objective()),d.startDate(),d.endDate());
    }
    private String optional(String value) { return value==null?"":value.trim(); }
    private String json(Object value) { try { return mapper.writeValueAsString(value); } catch(JsonProcessingException e) { throw new IllegalStateException("项目配置序列化失败",e); } }
    private List<Map<String,Object>> members(UUID id) {
        // 确认职责随当前成员记录返回并写入成员变更审计，历史退出记录不能参与确认授权。
        return jdbc.queryForList("""
                SELECT m.id,m.employee_id AS "employeeId",e.display_name AS "displayName",d.name AS "departmentName",
                    e.status AS "employeeStatus",m.responsibility,m.duties,m.confirmation_allowed AS "confirmationAllowed",m.joined_at AS "joinedAt",m.left_at AS "leftAt"
                FROM project_membership m JOIN iam_employee e ON e.id=m.employee_id JOIN iam_department d ON d.id=e.department_id
                WHERE m.project_id=? ORDER BY (m.left_at IS NULL) DESC,m.joined_at,m.id
                """,id);
    }
    private void replaceMembership(UUID id,UUID employee,String role,String duties) {
        // 编辑当前成员保留已明确授予的确认职责；退出后重加只读取有效记录，因此不会继承历史授权。
        Boolean confirmation=jdbc.queryForObject("SELECT coalesce(bool_or(confirmation_allowed),false) FROM project_membership WHERE project_id=? AND employee_id=? AND left_at IS NULL",Boolean.class,id,employee);
        jdbc.update("UPDATE project_membership SET left_at=now() WHERE project_id=? AND employee_id=? AND left_at IS NULL",id,employee);
        jdbc.update("INSERT INTO project_membership(project_id,employee_id,responsibility,duties,confirmation_allowed) VALUES (?,?,?,?,?)",id,employee,role,duties,confirmation);
    }
    private void touch(UUID id) { jdbc.update("UPDATE project_record SET revision=revision+1,updated_at=now() WHERE id=?",id); }
    private void decode(Map<String,Object> row) { if(row.containsKey("customModules")) row.put("customModules",read((String)row.get("customModules"))); row.put("snapshot",read((String)row.get("snapshot"))); if (row.containsKey("enabledModules")) row.put("enabledModules",read((String)row.get("enabledModules"))); }
    private Object read(String json) { try { return json==null?null:mapper.readTree(json); } catch(JsonProcessingException e) { throw new IllegalStateException("项目快照格式异常",e); } }
}
