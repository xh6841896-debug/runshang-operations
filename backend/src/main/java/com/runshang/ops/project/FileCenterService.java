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
    public Map<String,Object> list(String search,String source,int page,int pageSize) {
        if (search.length()>100 || page<0 || page>100000 || pageSize<1 || pageSize>100 || !Set.of("","PROJECT","RESOURCE").contains(source))
            throw new ApiException("INVALID_FILE_FILTER","文件筛选条件无效",HttpStatus.BAD_REQUEST);
        List<String> branches=new ArrayList<>();List<Object> args=new ArrayList<>();
        var authorities=SecurityContextHolder.getContext().getAuthentication().getAuthorities();
        boolean project=authorities.stream().anyMatch(a->a.getAuthority().equals("project:read"));
        boolean resource=authorities.stream().anyMatch(a->a.getAuthority().equals("resource:read"));
        if(project && !source.equals("RESOURCE")) {
            branches.add("""
                SELECT f.id,'PROJECT'::text AS "source",f.filename,f.content_type AS "contentType",f.size_bytes AS "sizeBytes",
                    f.uploaded_at AS "uploadedAt",e.display_name AS "uploadedBy",p.name AS "ownerName",p.id AS "projectId",
                    f.material_id AS "materialId",NULL::uuid AS "resourceId",NULL::text AS "resourceKind"
                FROM material_file_version f JOIN project_record p ON p.id=f.project_id
                JOIN iam_employee e ON e.id=f.uploaded_by WHERE
                """+ProjectService.SCOPE);
            args.addAll(projects.scopeArgs());
        }
        if(resource && !source.equals("PROJECT")) {
            branches.add("""
                SELECT f.id,'RESOURCE'::text AS "source",f.filename,f.content_type AS "contentType",f.size_bytes AS "sizeBytes",
                    f.uploaded_at AS "uploadedAt",e.display_name AS "uploadedBy",r.name AS "ownerName",NULL::uuid AS "projectId",
                    NULL::uuid AS "materialId",r.id AS "resourceId",r.kind AS "resourceKind"
                FROM resource_file_version f JOIN business_resource r ON r.id=f.resource_id
                JOIN iam_employee e ON e.id=f.uploaded_by WHERE r.deleted_at IS NULL AND (? OR r.status='ACTIVE')
                """);
            args.add(directory.canManageResources());
        }
        if(branches.isEmpty())return Map.of("items",List.of(),"total",0,"page",page,"pageSize",pageSize);
        String query=" FROM ("+String.join(" UNION ALL ",branches)+") files";
        if(!search.isBlank()) {
            // 关键词按文字处理，不能利用通配符扩大搜索或拼接 SQL。
            String pattern="%"+search.trim().toLowerCase(Locale.ROOT).replace("\\","\\\\").replace("%","\\%").replace("_","\\_")+"%";
            query+=" WHERE lower(filename) LIKE ? OR lower(\"ownerName\") LIKE ?";args.add(pattern);args.add(pattern);
        }
        Long total=jdbc.queryForObject("SELECT count(*)"+query,Long.class,args.toArray());
        args.add(pageSize);args.add((long)page*pageSize);
        var items=jdbc.queryForList("SELECT *"+query+" ORDER BY \"uploadedAt\" DESC,id LIMIT ? OFFSET ?",args.toArray());
        return Map.of("items",items,"total",Objects.requireNonNull(total),"page",page,"pageSize",pageSize);
    }
}
