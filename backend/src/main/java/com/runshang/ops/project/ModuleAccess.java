package com.runshang.ops.project;

import com.fasterxml.jackson.databind.JsonNode;
import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.identity.management.ProjectDirectory;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/** 每个专用模块入口都检查项目快照显式启用情况，写入再叠加当前管理职责及 ACTIVE 状态。 */
@Component
public class ModuleAccess {
    private final ProjectService projects; private final ProjectDirectory directory; private final JdbcTemplate jdbc;
    public ModuleAccess(ProjectService projects,ProjectDirectory directory,JdbcTemplate jdbc) { this.projects=projects; this.directory=directory; this.jdbc=jdbc; }
    Map<String,Object> read(UUID project,String module) {
        var p=projects.require(project); boolean enabled=false;
        for (JsonNode node:(JsonNode)p.get("enabledModules")) if (module.equals(node.asText())) enabled=true;
        if (!enabled) throw new ApiException("MODULE_DISABLED","当前项目未启用此模块",HttpStatus.FORBIDDEN);
        return p;
    }
    Map<String,Object> write(UUID project,String module) {
        directory.lockForProjectWrite(); jdbc.queryForList("SELECT id FROM project_record WHERE id=? FOR UPDATE",project);
        var p=read(project,module); projects.requireManage(p);
        if (!"ACTIVE".equals(p.get("status"))) TemplateCatalogService.fail("PROJECT_NOT_ACTIVE","只有执行中的项目允许维护业务数据");
        return p;
    }
    Map<String,Object> activity(UUID project,UUID activity) {
        var rows=jdbc.queryForList("SELECT * FROM project_activity WHERE project_id=? AND id=?",project,activity);
        if (rows.isEmpty()) throw new ApiException("ACTIVITY_NOT_FOUND","活动不存在或无权访问",HttpStatus.NOT_FOUND);
        return rows.getFirst();
    }
    void activeActivity(UUID project,UUID activity) {
        if (!"PLANNED".equals(activity(project,activity).get("status"))) TemplateCatalogService.fail("ACTIVITY_READ_ONLY","已完成或取消的活动须先重新开启再维护");
    }
}
