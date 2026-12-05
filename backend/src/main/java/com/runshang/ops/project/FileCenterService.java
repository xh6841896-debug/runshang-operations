package com.runshang.ops.project;

import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.identity.management.ProjectDirectory;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 文件中心只汇总员工已可访问的业务文件元数据，项目范围复用原查询，不暴露对象键或长期地址。 */
@Service
@Transactional(readOnly=true)
@PreAuthorize("hasAuthority('project:read') or hasAuthority('resource:read')")
public class FileCenterService {
    private final JdbcTemplate jdbc;
    private final ProjectService projects;
    private final ProjectDirectory directory;
    public FileCenterService(JdbcTemplate jdbc, ProjectService projects, ProjectDirectory directory) {
        this.jdbc=jdbc;this.projects=projects;this.directory=directory;
    }
    public record Filters(@jakarta.validation.constraints.Pattern(regexp="[a-zA-Z0-9]{0,12}") String extension,
            @org.springframework.format.annotation.DateTimeFormat(iso=org.springframework.format.annotation.DateTimeFormat.ISO.DATE) java.time.LocalDate uploadedAfter,
            @org.springframework.format.annotation.DateTimeFormat(iso=org.springframework.format.annotation.DateTimeFormat.ISO.DATE) java.time.LocalDate uploadedBefore) {
        public Filters {extension=extension==null?"":extension.toLowerCase(Locale.ROOT);}
    }
    /** 收藏只保存当前员工可见目录；读取重新套用当前授权，不返回已撤权项目的名称。 */
    public List<Map<String,Object>> favorites() {
        var branches=new ArrayList<String>();var args=new ArrayList<Object>();
        if(directory.actor().getAuthorities().stream().anyMatch(a->a.getAuthority().equals("project:read"))){
            branches.add("SELECT f.folder,f.label FROM file_folder_favorite f JOIN project_record p ON p.id::text=split_part(f.folder,'/',2) WHERE f.employee_id=? AND split_part(f.folder,'/',1)='PROJECT' AND "+ProjectService.SCOPE);
            args.add(directory.actor().employeeId());args.addAll(projects.scopeArgs());
        }
        if(directory.actor().getAuthorities().stream().anyMatch(a->a.getAuthority().equals("resource:read"))){
            branches.add("SELECT f.folder,f.label FROM file_folder_favorite f JOIN business_resource r ON r.id::text=split_part(f.folder,'/',2) WHERE f.employee_id=? AND split_part(f.folder,'/',1)='RESOURCE' AND r.deleted_at IS NULL AND (? OR r.status='ACTIVE')");
            args.add(directory.actor().employeeId());args.add(directory.canManageResources());
        }
        if(branches.isEmpty())return List.of();
        args.add(directory.actor().employeeId());
        return jdbc.queryForList("SELECT f.folder,CASE WHEN visible.folder IS NULL THEN '已失效收藏' ELSE f.label END AS label,(visible.folder IS NOT NULL) AS \"canOpen\" FROM file_folder_favorite f LEFT JOIN ("+String.join(" UNION ALL ",branches)+") visible ON visible.folder=f.folder WHERE f.employee_id=? ORDER BY label,f.folder",args.toArray());
    }
    public record Favorite(@jakarta.validation.constraints.NotBlank @jakarta.validation.constraints.Size(max=300) String folder) {}
    @Transactional
    public void favorite(Favorite input,boolean remove) {
        directory.lockForProjectWrite();UUID employee=directory.actor().employeeId();
        if(remove){jdbc.update("DELETE FROM file_folder_favorite WHERE employee_id=? AND folder=?",employee,input.folder());return;}
        var result=browse(input.folder(),"","",0,1,false);
        @SuppressWarnings("unchecked") var trail=(List<Map<String,String>>)result.get("breadcrumbs");
        if(trail.size()<2)throw new ApiException("FILE_FOLDER_NOT_FOUND","目录不存在或无权收藏",HttpStatus.NOT_FOUND);
        if(jdbc.queryForObject("SELECT count(*) FROM file_folder_favorite WHERE employee_id=?",Long.class,employee)>=50)
            throw new ApiException("FAVORITE_LIMIT","最多收藏 50 个目录，请先移除不用的收藏",HttpStatus.BAD_REQUEST);
        String label=trail.stream().skip(1).map(row->row.get("name")).collect(java.util.stream.Collectors.joining(" / "));
        jdbc.update("INSERT INTO file_folder_favorite(employee_id,folder,label) VALUES (?,?,?) ON CONFLICT DO NOTHING",employee,input.folder(),label);
    }
    private record Query(String sql,List<Object> args) {}
    /** 日期按业务时区包含起止当天，格式只接受扩展名白名单字符，不拼接用户 SQL。 */
    private Query filtered(Query query,Filters filters) {
        if(filters==null)return query;
        if(filters.uploadedAfter()!=null&&filters.uploadedBefore()!=null&&filters.uploadedAfter().isAfter(filters.uploadedBefore()))
            throw new ApiException("INVALID_FILE_FILTER","开始日期不能晚于结束日期",HttpStatus.BAD_REQUEST);
        String sql=query.sql(),join=sql.endsWith(") files")?" WHERE ":" AND ";var args=new ArrayList<>(query.args());
        if(!filters.extension().isEmpty()){sql+=join+"lower(filename) LIKE ?";args.add("%."+filters.extension());join=" AND ";}
        if(filters.uploadedAfter()!=null){sql+=join+"\"uploadedAt\">=(CAST(? AS date)::timestamp AT TIME ZONE 'Asia/Shanghai')";args.add(filters.uploadedAfter());join=" AND ";}
        if(filters.uploadedBefore()!=null){sql+=join+"\"uploadedAt\"<((CAST(? AS date)+1)::timestamp AT TIME ZONE 'Asia/Shanghai')";args.add(filters.uploadedBefore());}
        return new Query(sql,args);
    }
    public Map<String,Object> list(String search,String source,int page,int pageSize) {
        validate(search,source,page,pageSize);
        var query=query(search,source,false,null);
        return page(query,"*","\"uploadedAt\" DESC,id",page,pageSize);
    }
    private void validate(String search,String source,int page,int pageSize) {
        if (search.length()>100 || page<0 || page>100000 || pageSize<1 || pageSize>100 || !Set.of("","PROJECT","RESOURCE").contains(source))
            throw new ApiException("INVALID_FILE_FILTER","文件筛选条件无效",HttpStatus.BAD_REQUEST);
    }
    private Query query(String search,String source,boolean recycled,FileFolder folder) {
        List<String> branches=new ArrayList<>();List<Object> args=new ArrayList<>();
        String pattern="%"+search.trim().toLowerCase(Locale.ROOT).replace("\\","\\\\").replace("%","\\%").replace("_","\\_")+"%";
        var authorities=SecurityContextHolder.getContext().getAuthentication().getAuthorities();
        boolean project=authorities.stream().anyMatch(a->a.getAuthority().equals("project:read"));
        boolean resource=authorities.stream().anyMatch(a->a.getAuthority().equals("resource:read"));
        if(project && !source.equals("RESOURCE")) {
            UUID projectFolder=folder!=null && folder.source().equals("PROJECT")?folder.owner():null;
            // 授权策略仍按当前员工及动作计算。每个项目计算一次，再供该项目的文件和目录汇总复用。
            // 已进入项目目录时在权限查询内限定该项目，避免浏览面包屑也检查其他项目。
            branches.add("""
                WITH visible_file_projects AS MATERIALIZED (
                    SELECT p.id,p.name,p.code,%s AS "canManage",%s AS "canDownload",%s AS "canExport",
                           %s AS "canTrash",%s AS "canRestore",%s AS "canPurge"
                    FROM project_record p WHERE %s%s
                )
                SELECT f.id,'PROJECT'::text AS "source",f.filename,f.content_type AS "contentType",f.size_bytes AS "sizeBytes",
                    f.uploaded_at AS "uploadedAt",e.display_name AS "uploadedBy",p.name AS "ownerName",p.id AS "projectId",
                    f.material_id AS "materialId",NULL::uuid AS "resourceId",NULL::text AS "resourceKind",
                    m.activity_id AS "activityId",coalesce(a.name,'项目级材料') AS "activityName",m.category_id AS "categoryId",coalesce(c.name,'未分类') AS "categoryName",
                    p.code AS "ownerCode",f.recycle_revision AS "recycleRevision",f.deleted_at AS "deletedAt",
                    p."canManage",p."canDownload",p."canExport",p."canTrash",p."canRestore",p."canPurge",
                    (m.supplementary AND m.archive_import_id IS NOT NULL AND m.final_version_id=f.id AND m.status='COMPLETED') AS historical
                FROM material_file_version f JOIN visible_file_projects p ON p.id=f.project_id
                JOIN project_material m ON m.id=f.material_id AND m.project_id=p.id
                JOIN iam_employee e ON e.id=f.uploaded_by
                LEFT JOIN project_activity a ON a.id=m.activity_id AND a.project_id=p.id
                LEFT JOIN material_category c ON c.id=m.category_id WHERE f.purged_at IS NULL
                """.formatted(ProjectScopePolicy.sql("MANAGE",true),ProjectScopePolicy.sql("project:file:read",false),ProjectScopePolicy.sql("project:export",false),
                    ProjectScopePolicy.sql("project:file:trash",true),ProjectScopePolicy.sql("project:file:restore",true),ProjectScopePolicy.sql("project:file:purge",true),
                    ProjectService.SCOPE,projectFolder==null?"":" AND p.id=?"));
            for(int index=0;index<6;index++)args.add(directory.actor().employeeId());
            args.addAll(projects.scopeArgs());
            if(projectFolder!=null)args.add(projectFolder);
            int projectBranch=branches.size()-1;
            branches.set(projectBranch,branches.get(projectBranch)+(recycled?" AND f.deleted_at IS NOT NULL":" AND f.deleted_at IS NULL"));
            // 全部来源视图优先显示当前有权读取的共享课件引用；显式筛选项目时仍保留项目原始归档。
            if(resource && source.isEmpty() && !recycled && folder==null) {
                int last=branches.size()-1;
                String sharedFilter=" AND NOT EXISTS (SELECT 1 FROM resource_file_version shared JOIN business_resource r ON r.id=shared.resource_id WHERE shared.source_material_version_id=f.id AND shared.deleted_at IS NULL AND r.deleted_at IS NULL AND (? OR r.status='ACTIVE')";
                args.add(directory.canManageResources());
                // 搜索项目名称时仍保留匹配的原归档；只有共享条目也满足本次关键词时才用它替代。
                if(!search.isBlank()){sharedFilter+=" AND (lower(shared.filename) LIKE ? OR lower(r.name) LIKE ?)";args.add(pattern);args.add(pattern);}
                branches.set(last,branches.get(last)+sharedFilter+")");
            }
        }
        if(resource && !source.equals("PROJECT")) {
            branches.add("""
                SELECT f.id,'RESOURCE'::text AS "source",f.filename,f.content_type AS "contentType",f.size_bytes AS "sizeBytes",
                    f.uploaded_at AS "uploadedAt",e.display_name AS "uploadedBy",r.name AS "ownerName",NULL::uuid AS "projectId",
                    NULL::uuid AS "materialId",r.id AS "resourceId",r.kind AS "resourceKind",
                    NULL::uuid AS "activityId",''::text AS "activityName",NULL::uuid AS "categoryId",f.category AS "categoryName",
                    ''::text AS "ownerCode",f.recycle_revision AS "recycleRevision",f.deleted_at AS "deletedAt",?::boolean AS "canManage",?::boolean AS "canDownload",?::boolean AS "canExport",?::boolean AS "canTrash",?::boolean AS "canRestore",?::boolean AS "canPurge",false AS historical
                FROM resource_file_version f JOIN business_resource r ON r.id=f.resource_id
                JOIN iam_employee e ON e.id=f.uploaded_by WHERE r.deleted_at IS NULL AND (? OR r.status='ACTIVE')
                """);
            args.add(directory.canManageResources());args.add(authorities.stream().anyMatch(a->a.getAuthority().equals("resource:file:read")));args.add(authorities.stream().anyMatch(a->a.getAuthority().equals("resource:file:read")));args.add(authorities.stream().anyMatch(a->a.getAuthority().equals("resource:file:trash")));args.add(authorities.stream().anyMatch(a->a.getAuthority().equals("resource:file:restore")));args.add(authorities.stream().anyMatch(a->a.getAuthority().equals("resource:file:purge")));args.add(directory.canManageResources());
            int resourceBranch=branches.size()-1;
            branches.set(resourceBranch,branches.get(resourceBranch)+" AND f.purged_at IS NULL"+(recycled?" AND f.deleted_at IS NOT NULL":" AND f.deleted_at IS NULL"));
        }
        if(branches.isEmpty())throw new ApiException("FILE_DIRECTORY_FORBIDDEN","无权访问文件目录",HttpStatus.FORBIDDEN);
        String query=" FROM ("+String.join(" UNION ALL ",branches)+") files";
        if(!search.isBlank()) {
            // 关键词按文字处理，不能利用通配符扩大搜索或拼接 SQL。
            query+=" WHERE (lower(filename) LIKE ? OR lower(\"ownerName\") LIKE ? OR lower(\"activityName\") LIKE ? OR lower(\"categoryName\") LIKE ?)";
            args.add(pattern);args.add(pattern);args.add(pattern);args.add(pattern);
        }
        return new Query(query,args);
    }
    private Map<String,Object> page(Query query,String select,String order,int page,int pageSize) {
        long offset=(long)page*pageSize;
        var args=new ArrayList<>(query.args());
        args.add(pageSize);args.add(offset);
        var items=jdbc.queryForList("SELECT "+select+query.sql()+" ORDER BY "+order+" LIMIT ? OFFSET ?",args.toArray());
        // 第一页不足一页或后续页有数据但未满时，当前授权结果已足以得到总数。
        // 越界的空页无法反推总数，继续执行相同权限条件下的精确计数。
        long total=items.size()<pageSize&&(page==0||!items.isEmpty())
                ?offset+items.size()
                :Objects.requireNonNull(jdbc.queryForObject("SELECT count(*)"+query.sql(),Long.class,query.args().toArray()));
        return Map.of("items",items,"total",total,"page",page,"pageSize",pageSize);
    }

    /** 先在授权后的完整集合聚合再分页，不能把某一页文件误当成完整项目目录。 */
    public Map<String,Object> browse(String path,String search,String source,int page,int pageSize,boolean recycled) {return browse(path,search,source,page,pageSize,recycled,null);}
    public Map<String,Object> browse(String path,String search,String source,int page,int pageSize,boolean recycled,Filters filters) {
        validate(search,source,page,pageSize);var folder=FileFolder.parse(path);
        var query=filtered(within(query(search,folder.source().isEmpty()?source:folder.source(),recycled,folder),folder),filters);
        if(folder.leaf() || recycled) {
            var result=new LinkedHashMap<>(page(query,"*","\"uploadedAt\" DESC,id",page,pageSize));
            result.put("folders",false);result.put("breadcrumbs",breadcrumbs(folder,recycled));return result;
        }
        String id,label,group;
        if(folder.owner()==null){id="source||'/'||coalesce(\"projectId\",\"resourceId\")";label="\"ownerName\"";group="source,\"projectId\",\"resourceId\",\"ownerName\"";}
        else if(folder.activity().isEmpty()){id="?||'/'||coalesce(\"activityId\"::text,'project')";label="\"activityName\"";group="\"activityId\",\"activityName\"";}
        else{id="?||'/'||coalesce(\"categoryId\"::text,'uncategorized')";label="\"categoryName\"";group="\"categoryId\",\"categoryName\"";}
        var args=new ArrayList<Object>();if(folder.owner()!=null)args.add(folder.path());args.addAll(query.args());
        String sql=" FROM (SELECT "+id+" AS id,"+label+" AS name,count(*) AS count,sum(\"sizeBytes\") AS \"sizeBytes\",max(\"uploadedAt\") AS \"uploadedAt\",bool_and(\"canDownload\" AND \"canExport\") AS \"canDownload\",bool_and(\"canTrash\") AS \"canTrash\""+query.sql()+" GROUP BY "+group+") folders";
        var result=new LinkedHashMap<>(page(new Query(sql,args),"*","name,id",page,pageSize));
        result.put("folders",true);result.put("breadcrumbs",breadcrumbs(folder,recycled));return result;
    }
    private Query within(Query query,FileFolder folder) {
        var args=new ArrayList<>(query.args());String sql=query.sql();
        String join=sql.endsWith(") files")?" WHERE ":" AND ";
        if(folder.owner()!=null && folder.source().equals("RESOURCE")){sql+=join+"\"resourceId\"=?";args.add(folder.owner());join=" AND ";}
        if(!folder.activity().isEmpty()){sql+=join+(folder.activity().equals("project")?"\"activityId\" IS NULL":"\"activityId\"=?");if(!folder.activity().equals("project"))args.add(UUID.fromString(folder.activity()));join=" AND ";}
        if(!folder.category().isEmpty()){sql+=join+(folder.category().equals("uncategorized")?"\"categoryId\" IS NULL":"\"categoryId\"=?");if(!folder.category().equals("uncategorized"))args.add(UUID.fromString(folder.category()));}
        return new Query(sql,args);
    }
    private List<Map<String,String>> breadcrumbs(FileFolder folder,boolean recycled) {
        var trail=new ArrayList<Map<String,String>>();trail.add(Map.of("id","","name",recycled?"文件回收站":"全部文件"));
        if(folder.owner()==null)return trail;
        var query=within(query("",folder.source(),recycled,folder),folder);
        var labels=jdbc.queryForMap("SELECT min(\"ownerName\") AS owner,min(\"activityName\") AS activity,min(\"categoryName\") AS category"+query.sql(),query.args().toArray());
        // 空目录或已撤权目录不返回旧名称，也不阻碍用户返回上级。
        if(labels.get("owner")==null)return trail;
        String owner=folder.source()+"/"+folder.owner();trail.add(Map.of("id",owner,"name",labels.get("owner").toString()));
        if(!folder.activity().isEmpty())trail.add(Map.of("id",owner+"/"+folder.activity(),"name",labels.get("activity").toString()));
        if(!folder.category().isEmpty())trail.add(Map.of("id",folder.path(),"name",labels.get("category").toString()));return trail;
    }
    /** 批量导出显式限制文件数；每个标识仍须命中当前员工的授权目录。 */
    public List<Map<String,Object>> exportEntries(String path,List<UUID> ids,String source) {return exportEntries(path,ids,source,"",null);}
    public List<Map<String,Object>> exportEntries(String path,List<UUID> ids,String source,String search,Filters filters) {
        validate(search,source,0,25);
        if(ids.size()>2000 || new HashSet<>(ids).size()!=ids.size())throw new ApiException("FILE_SELECTION_LIMIT","单次最多选择 2000 个不同文件",HttpStatus.BAD_REQUEST);
        var folder=FileFolder.parse(path);var query=filtered(within(query(search,folder.source().isEmpty()?source:folder.source(),false,folder),folder),filters);
        String sql=query.sql();var args=new ArrayList<>(query.args());
        if(!ids.isEmpty()){sql+=(sql.endsWith(") files")?" WHERE ":" AND ")+"id IN ("+String.join(",",Collections.nCopies(ids.size(),"?"))+")";args.addAll(ids);}
        var files=jdbc.queryForList("SELECT *"+sql+" ORDER BY id LIMIT 2001",args.toArray());
        if(files.isEmpty() || !ids.isEmpty() && files.size()!=ids.size())throw new ApiException("FILE_SELECTION_CHANGED","文件已变化或无权访问，请刷新后重试",HttpStatus.CONFLICT);
        if(files.size()>2000)throw new ApiException("FILE_SELECTION_LIMIT","单次最多下载 2000 个文件，请按活动或分类分批下载",HttpStatus.BAD_REQUEST);
        return files;
    }
    /** 写操作按自己的动作范围选文件，不要求下载或导出权限；清空只覆盖当前可永久删除的集合。 */
    public List<Map<String,Object>> operationEntries(String path,List<UUID> ids,String source,String search,String action) {
        validate(search,source,0,25);
        if(ids.size()>2000 || new HashSet<>(ids).size()!=ids.size())throw new ApiException("FILE_SELECTION_LIMIT","单次最多操作 2000 个不同文件",HttpStatus.BAD_REQUEST);
        var folder=FileFolder.parse(path);var query=within(query(search,folder.source().isEmpty()?source:folder.source(),!action.equals("TRASH"),folder),folder);
        String permission=switch(action){case "TRASH"->"canTrash";case "RESTORE"->"canRestore";case "PURGE"->"canPurge";default->throw new IllegalArgumentException("Unknown file action");};
        String sql=query.sql();var args=new ArrayList<>(query.args());
        sql+=(sql.endsWith(") files")?" WHERE ":" AND ")+"\""+permission+"\"=true";
        if(!ids.isEmpty()){sql+=" AND id IN ("+String.join(",",Collections.nCopies(ids.size(),"?"))+")";args.addAll(ids);}
        var rows=jdbc.queryForList("SELECT *"+sql+" ORDER BY source,id LIMIT 2001",args.toArray());
        if(!ids.isEmpty() && rows.size()!=ids.size())throw new ApiException("FILE_SELECTION_CHANGED","部分文件已变化或无权操作，请刷新后重选",HttpStatus.CONFLICT);
        if(rows.size()>2000)throw new ApiException("FILE_SELECTION_LIMIT","文件超过 2000 个，请按项目或分类分批操作",HttpStatus.BAD_REQUEST);
        return rows;
    }
}
