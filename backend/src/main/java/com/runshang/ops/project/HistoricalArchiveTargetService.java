package com.runshang.ops.project;

import com.fasterxml.jackson.databind.JsonNode;
import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.identity.management.ProjectDirectory;
import jakarta.validation.constraints.*;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 归档页内一次确认项目与历史活动；不启动当前项目审批、执行计划、名单或待办。 */
@Service
@Transactional
@PreAuthorize("hasAuthority('project:read') and (hasAuthority('project:manage') or hasAuthority('project:assigned-manage'))")
public class HistoricalArchiveTargetService {
    public record Target(UUID projectId, UUID typeId, @Size(max=160) String projectName,
            UUID activityId, @Size(max=160) String activityName, @NotNull LocalDate date) {}
    private final JdbcTemplate jdbc; private final ProjectService projects; private final ProjectDirectory directory; private final ProjectAudit audit;
    public HistoricalArchiveTargetService(JdbcTemplate jdbc,ProjectService projects,ProjectDirectory directory,ProjectAudit audit) {
        this.jdbc=jdbc;this.projects=projects;this.directory=directory;this.audit=audit;
    }
    public Map<String,Object> resolve(Target input) {
        directory.lockForWrite();UUID project=input.projectId();
        if(project==null) {
            if(input.typeId()==null || input.projectName()==null || input.projectName().isBlank()) invalid("请填写历史项目名称并选择项目类型");
            // 同一员工重试同名建档复用已有项目；多条同名时要求明确选择，不猜测归属。
            var matches=jdbc.queryForList("SELECT id FROM project_record WHERE created_by=? AND type_id=? AND name=? AND deleted_at IS NULL",directory.actor().employeeId(),input.typeId(),input.projectName().trim());
            if(matches.size()>1) invalid("已有多个同名项目，请选择目标项目");
            project=matches.isEmpty()?projects.create(new ProjectRequests.CreateInput(input.typeId(),null,
                    new ProjectRequests.Details(input.projectName().trim(),null,null,null,null,null,null,null,null),"历史材料归档页建档",null)):(UUID)matches.getFirst().get("id");
        }
        var current=projects.require(project);projects.requireManage(current);
        if(!Set.of("DRAFT","ACTIVE","CLOSED").contains(current.get("status"))) invalid("当前项目状态不能追加历史归档");
        UUID activity=input.activityId();String name=Objects.toString(input.activityName(),"").trim();
        if(activity!=null && !name.isEmpty()) invalid("请选择已有活动或填写新活动，不能同时指定");
        if(activity!=null || !name.isEmpty()) {
            boolean enabled=false;for(JsonNode node:(JsonNode)current.get("enabledModules")) if("activities".equals(node.asText())) enabled=true;
            if(!enabled) invalid("目标项目未启用活动模块，请先在项目配置中启用，或归入项目级材料");
        }
        if(activity!=null && jdbc.queryForList("SELECT id FROM project_activity WHERE project_id=? AND id=?",project,activity).isEmpty()) invalid("活动不属于目标项目");
        if(!name.isEmpty()) {
            var start=input.date().atStartOfDay(ZoneId.of("Asia/Shanghai")).toOffsetDateTime();
            var matches=jdbc.queryForList("SELECT id FROM project_activity WHERE project_id=? AND name=? AND (starts_at AT TIME ZONE 'Asia/Shanghai')::date=?",project,name,input.date());
            if(matches.size()>1) invalid("存在同名同日活动，请选择已有活动");
            if(!matches.isEmpty()) activity=(UUID)matches.getFirst().get("id");
            else {
                if(jdbc.queryForObject("SELECT count(*) FROM project_activity WHERE project_id=?",Long.class,project)>=1000) invalid("单项目最多 1000 个活动");
                activity=UUID.randomUUID();
                // 日期目录覆盖当日全天，不伪造实际会议起止时间；历史活动直接标记已结束，不生成执行任务。
                jdbc.update("INSERT INTO project_activity(id,project_id,name,kind,starts_at,ends_at,region,capacity,status,result,delivery_mode) VALUES (?,?,?,'历史活动',?,?,?,NULL,'COMPLETED','历史材料归档建档；起止边界表示资料所属日期，不是核实后的会议时间','OFFLINE')",activity,project,name,start,start.plusDays(1),Objects.toString(current.get("region"),""));
                audit.record("HISTORICAL_ACTIVITY_CREATE","project_activity",activity,project,"归档页补建历史活动",null,Map.of("name",name,"date",input.date()));
            }
        }
        Map<String,Object> result=new LinkedHashMap<>();result.put("projectId",project);result.put("projectName",current.get("name"));result.put("activityId",activity);
        result.put("activityName",activity==null?"项目级材料":jdbc.queryForObject("SELECT name FROM project_activity WHERE id=?",String.class,activity));return result;
    }
    private static void invalid(String message){throw new ApiException("ARCHIVE_TARGET_INVALID",message,HttpStatus.BAD_REQUEST);}
}
