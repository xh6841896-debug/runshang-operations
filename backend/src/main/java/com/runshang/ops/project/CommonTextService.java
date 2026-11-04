package com.runshang.ops.project;

import com.runshang.ops.identity.management.ProjectDirectory;
import jakarta.validation.constraints.*;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 常用项属于当前员工或其当前部门；客户端不能指定其他人员、部门或注入业务状态枚举。 */
@Service @Transactional @PreAuthorize("isAuthenticated()")
public class CommonTextService {
    public record Input(@NotBlank @Size(max=100) String value,boolean department) {}
    private static final Set<String> FIELDS=Set.of("agendaKind","activityKind","resourceFileCategory","resourceType","industry","serviceType");
    private final JdbcTemplate jdbc;private final ProjectDirectory directory;private final ProjectAudit audit;
    public CommonTextService(JdbcTemplate jdbc,ProjectDirectory directory,ProjectAudit audit){this.jdbc=jdbc;this.directory=directory;this.audit=audit;}
    private void field(String field){if(!FIELDS.contains(field))TemplateCatalogService.fail("COMMON_TEXT_FIELD","此字段不支持常用项");}
    private boolean shared(){return directory.admin()||directory.actor().roles().contains("DEPARTMENT_MANAGER");}
    @Transactional(readOnly=true)
    public Map<String,Object> list(String field){
        field(field);var actor=directory.actor();
        var items=jdbc.queryForList("SELECT id,value,employee_id IS NULL AS department FROM common_text_option WHERE field_key=? AND (employee_id=? OR department_id=?) ORDER BY value,id",field,actor.employeeId(),actor.departmentId());
        items.forEach(row->row.put("canDelete",!Boolean.TRUE.equals(row.get("department"))||shared()));
        return Map.of("items",items,"canShare",shared());
    }
    public void save(String field,Input input){
        field(field);directory.lockForWrite();var actor=directory.actor();
        if(field.equals("resourceType")&&input.value().trim().length()>30)TemplateCatalogService.fail("COMMON_TEXT_LENGTH","资源类型最多 30 个字符");
        if(input.department()&&!shared())TemplateCatalogService.fail("COMMON_TEXT_MANAGE","只有系统管理员和部门总监可维护部门常用项");
        UUID employee=input.department()?null:actor.employeeId(),department=input.department()?actor.departmentId():null;
        long count=jdbc.queryForObject("SELECT count(*) FROM common_text_option WHERE field_key=? AND employee_id IS NOT DISTINCT FROM CAST(? AS uuid) AND department_id IS NOT DISTINCT FROM CAST(? AS uuid)",Long.class,field,employee,department);
        if(count>=100)TemplateCatalogService.fail("COMMON_TEXT_LIMIT","此字段最多保存 100 个常用项，请先移除不用的内容");
        jdbc.update("INSERT INTO common_text_option(field_key,employee_id,department_id,value,created_by) VALUES (?,?,?,?,?) ON CONFLICT DO NOTHING",field,employee,department,input.value().trim(),actor.employeeId());
        if(input.department())audit.record("COMMON_TEXT_SAVE","common_text",actor.employeeId(),null,"维护部门常用项",null,Map.of("field",field,"department",true));
    }
    public void delete(UUID id){
        directory.lockForWrite();var actor=directory.actor();
        var rows=jdbc.queryForList("DELETE FROM common_text_option WHERE id=? AND (employee_id=? OR (? AND department_id=?)) RETURNING field_key,department_id",id,actor.employeeId(),shared(),actor.departmentId());
        if(!rows.isEmpty()&&rows.getFirst().get("department_id")!=null)audit.record("COMMON_TEXT_DELETE","common_text",id,null,"移除部门常用项",Map.of("field",rows.getFirst().get("field_key")),null);
    }
}
