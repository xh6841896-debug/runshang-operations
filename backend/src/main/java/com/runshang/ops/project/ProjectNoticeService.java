package com.runshang.ops.project;

import static com.runshang.ops.project.TemplateCatalogService.fail;
import com.runshang.ops.identity.management.ProjectDirectory;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 已读记录仅属于本人，状态或期限变化产生新指纹后重新未读；旧项目授权不被阅读标记延长。 */
@Service
@Transactional
@PreAuthorize("hasAuthority('project:read')")
public class ProjectNoticeService {
    private final JdbcTemplate jdbc; private final ProjectDirectory directory; private final ProjectRiskService risks;
    public ProjectNoticeService(JdbcTemplate jdbc,ProjectDirectory directory,ProjectRiskService risks) { this.jdbc=jdbc; this.directory=directory; this.risks=risks; }
    @SuppressWarnings("unchecked")
    @Transactional(readOnly=true)
    public Map<String,Object> workspace(String status,String priority,String deadline,UUID project,int page) {
        var data=risks.workspace(status,priority,deadline,project,page);
        var items=(List<Map<String,Object>>)((Map<String,Object>)data.get("todos")).get("items");
        for (var item:items) item.put("read",Objects.requireNonNull(jdbc.queryForObject("SELECT count(*) FROM project_notice_read WHERE employee_id=? AND item_id=? AND kind=? AND fingerprint=?",Long.class,directory.actor().employeeId(),item.get("id"),item.get("kind"),fingerprint(item)))>0);
        return data;
    }
    @SuppressWarnings("unchecked")
    public void mark(UUID project,UUID item,String kind,int page,boolean read,String status,String priority,String deadline) {
        directory.lockForProjectWrite();
        var data=risks.workspace(status,priority,deadline,project,page);
        var items=(List<Map<String,Object>>)((Map<String,Object>)data.get("todos")).get("items");
        var current=items.stream().filter(row -> item.equals(row.get("id")) && kind.equals(row.get("kind"))).findFirst();
        if (current.isEmpty()) fail("NOTICE_CHANGED","待办已变化或不再属于本人，请刷新列表");
        if (read) jdbc.update("INSERT INTO project_notice_read(employee_id,item_id,kind,fingerprint) VALUES (?,?,?,?) ON CONFLICT(employee_id,item_id,kind) DO UPDATE SET fingerprint=excluded.fingerprint,read_at=now()",directory.actor().employeeId(),item,kind,fingerprint(current.get()));
        else jdbc.update("DELETE FROM project_notice_read WHERE employee_id=? AND item_id=? AND kind=?",directory.actor().employeeId(),item,kind);
    }
    private String fingerprint(Map<String,Object> row) { return MaterialFileService.hash((Objects.toString(row.get("name"),"")+"|"+row.get("status")+"|"+row.get("risk")+"|"+row.get("dueDate")).getBytes(StandardCharsets.UTF_8)); }
}
