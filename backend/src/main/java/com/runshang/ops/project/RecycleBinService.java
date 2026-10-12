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

/** 可恢复删除沿用各模块管理权限；只更新回收标记，关联记录及原状态不被清空。 */
@Service
@Transactional
@PreAuthorize("isAuthenticated()")
public class RecycleBinService {
    public enum Kind {
        PROJECT("project_record"), RESOURCE("business_resource"), PROJECT_TYPE("project_type");
        final String table;
        Kind(String table) { this.table=table; }
    }
    private final JdbcTemplate jdbc;
    private final ProjectDirectory directory;
    private final ProjectService projects;
    private final ProjectAudit audit;
    public RecycleBinService(JdbcTemplate jdbc,ProjectDirectory directory,ProjectService projects,ProjectAudit audit) {
        this.jdbc=jdbc; this.directory=directory; this.projects=projects; this.audit=audit;
    }
    @Transactional(readOnly=true)
    public Map<String,Object> list(Kind kind,int page,int pageSize) {
        requireAccess(kind);
        if (page<0 || page>100000 || !Set.of(10,20,25,50,100).contains(pageSize)) fail("INVALID_PAGE","页码或每页条数无效");
        var args=new ArrayList<Object>();
        String where=" WHERE p.deleted_at IS NOT NULL"+scope(kind,args);
        long total=Objects.requireNonNull(jdbc.queryForObject("SELECT count(*) FROM "+kind.table+" p"+where,Long.class,args.toArray()));
        args.add(pageSize); args.add(page*pageSize);
        String extra=kind==Kind.RESOURCE?",p.kind":kind==Kind.PROJECT?",p.code":"";
        var rows=jdbc.queryForList("SELECT p.id,p.name,p.status,p.revision,p.deleted_at AS \"deletedAt\",e.display_name AS \"deletedBy\""+extra
            +" FROM "+kind.table+" p LEFT JOIN iam_employee e ON e.id=p.deleted_by"+where+" ORDER BY p.deleted_at DESC,p.id LIMIT ? OFFSET ?",args.toArray());
        return Map.of("items",rows,"total",total,"page",page,"pageSize",pageSize);
    }
    public void trash(Kind kind,UUID id,ProjectRequests.RevisionInput input) { change(kind,id,input,false); }
    public void restore(Kind kind,UUID id,ProjectRequests.RevisionInput input) { change(kind,id,input,true); }
    private void change(Kind kind,UUID id,ProjectRequests.RevisionInput input,boolean restore) {
        requireAccess(kind);
        // 与组织撤权、主档维护共用事务锁，再锁目标行并核对版本；排队的旧请求不能恢复或覆盖新修改。
        directory.lockForWrite();
        var args=new ArrayList<Object>();
        String where=" WHERE p.deleted_at IS "+(restore?"NOT NULL":"NULL")+scope(kind,args)+" AND p.id=?";
        args.add(id);
        String extra=kind==Kind.PROJECT?",p.manager_id AS \"managerId\"":"";
        var rows=jdbc.queryForList("SELECT p.id,p.name,p.status,p.revision"+extra+" FROM "+kind.table+" p"+where+" FOR UPDATE",args.toArray());
        if (rows.isEmpty()) throw new ApiException("RECYCLE_NOT_FOUND","记录不存在、状态已变化或无权操作",HttpStatus.NOT_FOUND);
        var before=rows.getFirst(); revision(before,input.revision());
        if (kind==Kind.PROJECT) {
            projects.requireManage(before);
            if (!"CANCELLED".equals(before.get("status"))) fail("PROJECT_NOT_CANCELLED","请先取消项目，再移入回收站");
        }
        jdbc.update("UPDATE "+kind.table+" SET deleted_at="+(restore?"NULL":"now()")+",deleted_by=?,revision=revision+1 WHERE id=?",
            restore?null:directory.actor().employeeId(),id);
        audit.record(kind.name()+(restore?"_RESTORE":"_TRASH"),kind.table,id,kind==Kind.PROJECT?id:null,input.reason(),before,
            Map.of("inRecycleBin",!restore,"revision",input.revision()+1));
    }
    /** 回收项目仅对仍有管理职责的人可见；部门只读资格不能变成删除或恢复权限。 */
    private String scope(Kind kind,List<Object> args) {
        if (kind!=Kind.PROJECT) return "";
        var actor=directory.actor().employeeId(); args.add(directory.admin()); args.add(actor); args.add(actor);
        return " AND (? OR p.manager_id=? OR EXISTS (SELECT 1 FROM project_membership m WHERE m.project_id=p.id AND m.employee_id=? AND m.responsibility='MANAGER' AND m.left_at IS NULL))";
    }
    private void requireAccess(Kind kind) {
        boolean allowed=switch(kind) {
            case PROJECT -> has("project:read") && directory.canManage();
            case RESOURCE -> has("resource:read") && has("resource:manage");
            case PROJECT_TYPE -> directory.admin() && has("template:manage");
        };
        if (!allowed) throw new ApiException("RECYCLE_FORBIDDEN","当前账号无此类记录的管理权限",HttpStatus.FORBIDDEN);
    }
    private boolean has(String permission) { return directory.actor().getAuthorities().stream().anyMatch(a->permission.equals(a.getAuthority())); }
}
