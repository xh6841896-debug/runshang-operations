package com.runshang.ops.project;

import static com.runshang.ops.project.TemplateCatalogService.fail;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.runshang.ops.identity.management.ProjectDirectory;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 跨项目入口直接查询既有业务表；项目范围、模块开关和分页在数据库中执行，不复制业务记录。 */
@Service
@Transactional(readOnly=true)
@PreAuthorize("hasAuthority('project:read')")
public class WorkflowCenterService {
    private static final String TODAY="(now() AT TIME ZONE 'Asia/Shanghai')::date";
    private static final String MODULES="coalesce(p.enabled_modules,p.template_snapshot->'definition'->'modules','[]'::jsonb)";
    private final JdbcTemplate jdbc;
    private final ProjectService projects;
    private final ProjectDirectory directory;
    private final ObjectMapper mapper;
    public WorkflowCenterService(JdbcTemplate jdbc,ProjectService projects,ProjectDirectory directory,ObjectMapper mapper) {
        this.jdbc=jdbc; this.projects=projects; this.directory=directory; this.mapper=mapper;
    }

    public Map<String,Object> list(String kind,String search,String status,String period,boolean mine,UUID projectId,int page,int pageSize) {
        return list(kind,search,status,period,mine,projectId,page,pageSize,null);
    }
    /** 材料目录与原清单共用同一授权、模块和状态筛选；目录聚合先于分页。 */
    public Map<String,Object> list(String kind,String search,String status,String period,boolean mine,UUID projectId,int page,int pageSize,String path) {
        FileFolder folder=path==null?null:FileFolder.parse(path);
        if(folder!=null && (!kind.equals("materials") || !Set.of("","PROJECT").contains(folder.source())))fail("INVALID_MATERIAL_FOLDER","材料目录无效");
        if (!Set.of("activities","tasks","materials").contains(kind)) fail("WORKFLOW_KIND","事项类型无效");
        if (page<0 || page>100000 || pageSize<1 || pageSize>(kind.equals("materials")?100:50) || search.length()>160) fail("INVALID_PAGE","查询条件或页码超出范围");
        if (!Set.of("","TODAY","UPCOMING","OVERDUE").contains(period)) fail("INVALID_FILTER","时间筛选无效");
        Set<String> statuses=switch(kind) {
            case "activities" -> Set.of("","PLANNED","COMPLETED","CANCELLED");
            case "tasks" -> Set.of("","OPEN","NOT_STARTED","IN_PROGRESS","BLOCKED","COMPLETED","CANCELLED");
            default -> Set.of("","OPEN","MISSING","UPLOADED","PENDING","COMPLETED","EXEMPT");
        };
        if (!statuses.contains(status)) fail("INVALID_FILTER","状态筛选无效");
        var actor=directory.actor();
        // 能看到项目不代表可以操作；可执行标记与原服务一致，实际写操作仍由原接口再次校验。
        String cte="""
            WITH visible_projects AS (
                SELECT p.*,?::uuid AS workspace_actor,?::boolean AS workspace_execute,
                    (? AND (? OR p.manager_id=? OR EXISTS (SELECT 1 FROM project_membership m
                        WHERE m.project_id=p.id AND m.employee_id=? AND m.responsibility='MANAGER' AND m.left_at IS NULL))) AS workspace_manage,
                    EXISTS (SELECT 1 FROM project_membership m WHERE m.project_id=p.id AND m.employee_id=? AND m.left_at IS NULL) AS workspace_member
                FROM project_record p WHERE %s
            )
            """.formatted(ProjectService.SCOPE);
        List<Object> args=new ArrayList<>(List.of(actor.employeeId(),actor.getAuthorities().stream().anyMatch(a->a.getAuthority().equals("project:execute")),
                directory.canManage(),directory.admin(),actor.employeeId(),actor.employeeId(),actor.employeeId()));
        args.addAll(projects.scopeArgs());
        String from,select,where,date,order;
        if (kind.equals("activities")) {
            from=" FROM project_activity r JOIN visible_projects p ON p.id=r.project_id";
            select="r.id,r.name,r.status,r.starts_at AS \"startsAt\",r.ends_at AS \"endsAt\",r.region,r.venue_details AS \"venueDetails\",r.capacity,"+MODULES+"::text AS \"enabledModules\"";
            where=" WHERE jsonb_exists("+MODULES+",'activities')";
            date="(r.starts_at AT TIME ZONE 'Asia/Shanghai')::date";
            order="CASE WHEN r.status='PLANNED' AND r.ends_at>=now() THEN 0 WHEN r.status='PLANNED' THEN 1 ELSE 2 END,r.starts_at,r.id";
            if (mine) where+=" AND (p.workspace_manage OR p.workspace_member)";
        } else if (kind.equals("tasks")) {
            from=" FROM project_work r JOIN visible_projects p ON p.id=r.project_id LEFT JOIN iam_employee e ON e.id=r.owner_id";
            select="r.id,r.name,r.kind,r.status,r.priority,r.due_date::text AS \"dueDate\",r.progress,r.result,r.revision,e.display_name AS \"ownerName\",r.owner_id AS \"ownerId\","
                +"(p.status='ACTIVE' AND (p.workspace_manage OR (p.workspace_execute AND p.workspace_member AND (r.owner_id=p.workspace_actor OR p.workspace_actor=ANY(r.collaborators))))) AS \"canExecute\"";
            where=" WHERE r.kind='TASK'"+moduleConditions("r"); date="r.due_date";
            order="CASE WHEN r.status IN ('COMPLETED','CANCELLED') THEN 1 ELSE 0 END,r.due_date NULLS LAST,CASE WHEN r.priority='HIGH' THEN 0 ELSE 1 END,r.id";
            if (mine) where+=" AND p.workspace_member AND (r.owner_id=p.workspace_actor OR p.workspace_actor=ANY(r.collaborators))";
        } else {
            from=" FROM project_material r JOIN visible_projects p ON p.id=r.project_id LEFT JOIN iam_employee e ON e.id=r.owner_id LEFT JOIN project_activity a ON a.id=r.activity_id AND a.project_id=p.id LEFT JOIN material_category c ON c.id=r.category_id";
            select="r.id,r.name,r.status,r.required,r.revision,r.supplementary,r.description,r.due_date::text AS \"dueDate\",r.owner_id AS \"ownerId\",e.display_name AS \"ownerName\",r.directory_name AS \"directoryName\",r.activity_id AS \"activityId\",a.name AS \"activityName\",coalesce(c.name,'未分类') AS \"categoryName\","
                +"(p.status IN ('DRAFT','ACTIVE') AND NOT r.supplementary AND r.status<>'EXEMPT' AND (p.workspace_manage OR (p.workspace_member AND r.owner_id=p.workspace_actor))) AS \"canUpload\"";
            // 退役的授课依据通过归档查阅；目录统计和末级条目共用项目材料的归档可见条件。
            where=" WHERE r.agenda_material_kind IS DISTINCT FROM 'EVIDENCE' AND c.name IS DISTINCT FROM '讲师聘请依据'"
                +moduleConditions("r")+ProjectMaterialService.archiveVisibility("r");
            date="r.due_date";
            order="CASE WHEN r.status IN ('COMPLETED','EXEMPT') THEN 1 ELSE 0 END,r.required DESC,r.due_date NULLS LAST,r.id";
            if (mine) where+=" AND ((p.workspace_member AND r.owner_id=p.workspace_actor) OR (r.owner_id IS NULL AND p.workspace_manage))";
        }
        if (!search.isBlank()) {
            String pattern="%"+search.trim().replace("!","!!").replace("%","!%").replace("_","!_")+"%";
            where+=" AND (r.name ILIKE ? ESCAPE '!' OR p.name ILIKE ? ESCAPE '!'";args.add(pattern);args.add(pattern);
            if(kind.equals("materials")){where+=" OR a.name ILIKE ? ESCAPE '!' OR c.name ILIKE ? ESCAPE '!'";args.add(pattern);args.add(pattern);}where+=")";
        }
        if (status.equals("OPEN")) where+=kind.equals("tasks")?" AND r.status NOT IN ('COMPLETED','CANCELLED')":" AND r.status NOT IN ('COMPLETED','EXEMPT')";
        else if (!status.isEmpty()) { where+=" AND r.status=?"; args.add(status); }
        if (period.equals("TODAY")) where+=kind.equals("activities")
                ?" AND (r.starts_at AT TIME ZONE 'Asia/Shanghai')::date<="+TODAY+" AND (r.ends_at AT TIME ZONE 'Asia/Shanghai')::date>="+TODAY
                :" AND "+date+"="+TODAY;
        if (period.equals("UPCOMING")) where+=kind.equals("activities")?" AND r.ends_at>=now()":" AND "+date+" BETWEEN "+TODAY+" AND "+TODAY+"+7";
        if (period.equals("OVERDUE")) where+=" AND "+date+"<"+TODAY;
        if (projectId!=null) { where+=" AND p.id=?"; args.add(projectId); }
        long offset=(long)page*pageSize;
        if(folder!=null){
            if(folder.owner()!=null){where+=" AND p.id=?";args.add(folder.owner());}
            if(!folder.activity().isEmpty()){where+=folder.activity().equals("project")?" AND r.activity_id IS NULL":" AND r.activity_id=?";if(!folder.activity().equals("project"))args.add(UUID.fromString(folder.activity()));}
            if(!folder.category().isEmpty()){where+=folder.category().equals("uncategorized")?" AND r.category_id IS NULL":" AND r.category_id=?";if(!folder.category().equals("uncategorized"))args.add(UUID.fromString(folder.category()));}
            if(!folder.leaf()){
                String key,label,group;
                if(folder.owner()==null){key="'PROJECT/'||p.id";label="p.name";group="p.id,p.name";}
                else if(folder.activity().isEmpty()){key="'PROJECT/'||p.id||'/'||coalesce(r.activity_id::text,'project')";label="coalesce(a.name,'项目级材料')";group="p.id,r.activity_id,a.name";}
                else{key="'PROJECT/'||p.id||'/'||coalesce(r.activity_id::text,'project')||'/'||coalesce(r.category_id::text,'uncategorized')";label="coalesce(c.name,'未分类')";group="p.id,r.activity_id,r.category_id,c.name";}
                String aggregate=" SELECT "+key+" AS id,"+label+" AS name,count(*) AS count,count(*) FILTER(WHERE r.status IN ('COMPLETED','EXEMPT')) AS completed,count(*) FILTER(WHERE r.status NOT IN ('COMPLETED','EXEMPT')) AS pending"+from+where+" GROUP BY "+group;
                var groups=jdbc.queryForList(cte+aggregate+" ORDER BY name,id LIMIT ? OFFSET ?",pageArgs(args,pageSize,offset));
                long total=pageTotal(groups.size(),pageSize,offset,cte+" SELECT count(*) FROM ("+aggregate+") folders",args);
                return Map.of("items",groups,"total",total,"page",page,"pageSize",pageSize,"folders",true,"breadcrumbs",materialTrail(folder));
            }
        }
        var rows=jdbc.queryForList(cte+" SELECT "+select+",p.id AS \"projectId\",p.name AS \"projectName\",p.status AS \"projectStatus\",p.workspace_manage AS \"canManage\""+from+where+" ORDER BY "+order+" LIMIT ? OFFSET ?",pageArgs(args,pageSize,offset));
        long total=pageTotal(rows.size(),pageSize,offset,cte+" SELECT count(*)"+from+where,args);
        if (kind.equals("activities")) rows.forEach(row->{
            try { row.put("enabledModules",mapper.readTree((String)row.get("enabledModules"))); }
            catch (JsonProcessingException e) { throw new IllegalStateException("项目模块配置异常",e); }
        });
        var result=new LinkedHashMap<String,Object>(Map.of("items",rows,"total",total,"page",page,"pageSize",pageSize));
        if(folder!=null){result.put("folders",false);result.put("breadcrumbs",materialTrail(folder));}return result;
    }

    private Object[] pageArgs(List<Object> filters,int pageSize,long offset) {
        var args=new ArrayList<>(filters);
        args.add(pageSize);
        args.add(offset);
        return args.toArray();
    }

    /** 短首页和有条目的最后一页可由同一次查询得到准确总数；越界空页仍查询实际总数。 */
    private long pageTotal(int returned,int pageSize,long offset,String countSql,List<Object> filters) {
        if (returned<pageSize && (offset==0 || returned>0)) return offset+returned;
        return Objects.requireNonNull(jdbc.queryForObject(countSql,Long.class,filters.toArray()));
    }

    private List<Map<String,String>> materialTrail(FileFolder folder){
        var trail=new ArrayList<Map<String,String>>();trail.add(Map.of("id","","name","全部项目"));if(folder.owner()==null)return trail;
        var project=projects.require(folder.owner());String path="PROJECT/"+folder.owner();trail.add(Map.of("id",path,"name",project.get("name").toString()));
        if(!folder.activity().isEmpty()){
            String name="项目级材料";
            if(!folder.activity().equals("project")){var rows=jdbc.queryForList("SELECT name FROM project_activity WHERE project_id=? AND id=?",folder.owner(),UUID.fromString(folder.activity()));if(rows.isEmpty())fail("ACTIVITY_NOT_FOUND","活动不存在或无权访问");name=rows.getFirst().get("name").toString();}
            path+="/"+folder.activity();trail.add(Map.of("id",path,"name",name));
        }
        if(!folder.category().isEmpty()){
            String name="未分类";if(!folder.category().equals("uncategorized")){var rows=jdbc.queryForList("SELECT name FROM material_category WHERE id=?",UUID.fromString(folder.category()));if(rows.isEmpty())fail("MATERIAL_CATEGORY_NOT_FOUND","材料分类不存在");name=rows.getFirst().get("name").toString();}
            trail.add(Map.of("id",folder.path(),"name",name));
        }return trail;
    }

    /** 被关闭的可选模块不从跨项目入口重新露出；基础任务和项目材料始终保留。 */
    private String moduleConditions(String alias) {
        return " AND ("+alias+".activity_id IS NULL OR jsonb_exists("+MODULES+",'activities'))"
            +" AND ("+alias+".service_id IS NULL OR jsonb_exists("+MODULES+",'enterpriseService'))";
    }
}
