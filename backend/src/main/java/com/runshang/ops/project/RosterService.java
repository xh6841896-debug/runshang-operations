package com.runshang.ops.project;

import static com.runshang.ops.project.TemplateCatalogService.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.identity.management.ProjectDirectory;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 名单只在单场活动内查重；正式名额变更与签到批量操作在项目锁内原子完成。 */
@Service
@Transactional
@PreAuthorize("hasAuthority('project:read')")
public class RosterService {
    private final JdbcTemplate jdbc; private final ModuleAccess access; private final ResourceService resources;
    private final ProjectAudit audit; private final ProjectDirectory directory; private final ObjectMapper mapper;
    public RosterService(JdbcTemplate jdbc,ModuleAccess access,ResourceService resources,ProjectAudit audit,ProjectDirectory directory,ObjectMapper mapper) { this.jdbc=jdbc; this.access=access; this.resources=resources; this.audit=audit; this.directory=directory; this.mapper=mapper; }
    @Transactional(readOnly=true)
    public Map<String,Object> list(UUID project,UUID activity,String search,String status,int page) {
        access.read(project,"roster"); access.activity(project,activity);
        if (search.length()>100 || page<0 || page>100000 || !Set.of("","PENDING","FORMAL","WAITLIST","REJECTED","CANCELLED").contains(status)) fail("INVALID_FILTER","名单筛选无效");
        String pattern="%"+search.trim().replace("!","!!").replace("%","!%").replace("_","!_")+"%";
        String where=" WHERE project_id=? AND activity_id=? AND (?='' OR status=?) AND (name ILIKE ? ESCAPE '!' OR phone ILIKE ? ESCAPE '!')";
        var items=jdbc.queryForList("SELECT * FROM activity_roster"+where+" ORDER BY created_at,id LIMIT 25 OFFSET ?",project,activity,status,status,pattern,pattern,page*25);
        // 只有通过项目范围授权的名单接口读取答案，按提交时的字段快照解释，不混用当前设计。
        items.forEach(person -> { Object data=person.remove("registration_data"); try { person.put("registrationData",mapper.readTree(data==null?"{}":data.toString())); } catch (java.io.IOException exception) { throw new IllegalStateException("报名资料解析失败",exception); } });
        return Map.of("items",items,"total",count("SELECT count(*) FROM activity_roster"+where,project,activity,status,status,pattern,pattern),"page",page,
                "counts",jdbc.queryForList("SELECT status,count(*) AS total FROM activity_roster WHERE project_id=? AND activity_id=? GROUP BY status",project,activity));
    }
    public UUID save(UUID project,UUID activity,UUID id,ActivityRequests.Roster input) {
        access.write(project,"roster"); access.activeActivity(project,activity); var before=id==null?null:row(project,activity,id);
        if (before!=null) { revision(before,input.revision()); if (!"PENDING".equals(before.get("status"))) fail("ROSTER_REVIEW_REQUIRED","请先将名单退回待核验再修改资料"); }
        String phone=input.phone().replace(" ","").replace("-","");
        if (!phone.isBlank() && !input.duplicateAcknowledged() && count("SELECT count(*) FROM activity_roster WHERE project_id=? AND activity_id=? AND phone=? AND (?::uuid IS NULL OR id<>?)",project,activity,phone,id,id)>0) fail("ROSTER_DUPLICATE","本活动已有相同手机号，请核对后选择修改、取消或明确保留重复记录");
        String enterprise=input.enterpriseName().trim();
        if (input.enterpriseId()!=null) enterprise=(String)resources.requireForProject(project,input.enterpriseId()).get("name");
        if (id==null) { if (count("SELECT count(*) FROM activity_roster WHERE project_id=? AND activity_id=?",project,activity)>=100000) fail("ROSTER_LIMIT","单活动名单达到上限"); id=UUID.randomUUID(); jdbc.update("INSERT INTO activity_roster(id,project_id,activity_id,name,phone,enterprise_id,enterprise_name,position,source) VALUES (?,?,?,?,?,?,?,?,?)",id,project,activity,input.name().trim(),phone,input.enterpriseId(),enterprise,input.position().trim(),input.source().trim()); }
        else jdbc.update("UPDATE activity_roster SET name=?,phone=?,enterprise_id=?,enterprise_name=?,position=?,source=?,revision=revision+1 WHERE id=?",input.name().trim(),phone,input.enterpriseId(),enterprise,input.position().trim(),input.source().trim(),id);
        resources.use(project,input.enterpriseId(),ResourceService.Kind.ENTERPRISE,"ROSTER_ENTERPRISE",id);
        audit.record("ROSTER_SAVE","activity_roster",id,project,input.reason(),before,row(project,activity,id)); return id;
    }
    public void state(UUID project,UUID activity,UUID id,ActivityRequests.State input) {
        access.write(project,"roster"); access.activeActivity(project,activity); var before=row(project,activity,id); revision(before,input.revision());
        if (!Set.of("PENDING","FORMAL","WAITLIST","REJECTED","CANCELLED").contains(input.status()) || input.status().equals(before.get("status"))) fail("ROSTER_STATE","名单状态无效或未变化");
        if ("FORMAL".equals(input.status())) {
            if (!Set.of("PENDING","WAITLIST").contains(before.get("status"))) fail("ROSTER_STATE","拒绝或取消人员须重新核验后进入正式名单");
            // 未设置人数上限时不限制正式名额；历史零容量仍表示没有名额。
            var capacity=(Number)access.activity(project,activity).get("capacity");
            if (capacity!=null && count("SELECT count(*) FROM activity_roster WHERE project_id=? AND activity_id=? AND status='FORMAL'",project,activity)>=capacity.longValue()) fail("ROSTER_FULL","正式名单已满，请转候补或调整活动容量");
        }
        jdbc.update("UPDATE activity_roster SET status=?,revision=revision+1 WHERE id=?",input.status(),id);
        audit.record("ROSTER_STATE","activity_roster",id,project,input.reason(),before,row(project,activity,id));
    }
    @Transactional(readOnly=true)
    public Map<String,Object> attendance(UUID project,UUID activity) {
        access.read(project,"attendance"); access.activity(project,activity);
        return Map.of("nodes",jdbc.queryForList("SELECT * FROM attendance_node WHERE project_id=? AND activity_id=? ORDER BY occurs_at,id",project,activity),
                "counts",jdbc.queryForList("""
                    SELECT a.node_id,a.status,count(*) AS total FROM attendance_record a JOIN activity_roster r ON r.id=a.roster_id
                    WHERE a.project_id=? AND a.activity_id=? AND r.status='FORMAL' GROUP BY a.node_id,a.status
                    """,project,activity));
    }
    /** 仅返回当前筛选页内人员的节点记录，避免一次暴露整场活动的名单与修改原因。 */
    @Transactional(readOnly=true)
    public List<Map<String,Object>> attendanceRecords(UUID project,UUID activity,UUID node,String search,String status,int page) {
        access.read(project,"attendance"); access.activity(project,activity);
        if (count("SELECT count(*) FROM attendance_node WHERE project_id=? AND activity_id=? AND id=?",project,activity,node)!=1)
            fail("ATTENDANCE_SCOPE","签到节点不存在或不属于当前活动");
        var persons=list(project,activity,search,status,page);
        @SuppressWarnings("unchecked") var items=(List<Map<String,Object>>)persons.get("items");
        if (items.isEmpty()) return List.of();
        var args=new ArrayList<Object>(List.of(project,activity,node));
        items.forEach(person -> args.add(person.get("id")));
        return jdbc.queryForList("SELECT roster_id,status,reason,updated_at FROM attendance_record WHERE project_id=? AND activity_id=? AND node_id=? AND roster_id IN ("
                +String.join(",",Collections.nCopies(items.size(),"?"))+")",args.toArray());
    }
    public UUID node(UUID project,UUID activity,ActivityRequests.Node input) {
        access.write(project,"attendance"); access.activeActivity(project,activity);
        if (count("SELECT count(*) FROM attendance_node WHERE project_id=? AND activity_id=?",project,activity)>=100) fail("ATTENDANCE_NODE_LIMIT","单活动最多 100 个签到节点");
        UUID id=UUID.randomUUID(); jdbc.update("INSERT INTO attendance_node(id,project_id,activity_id,name,occurs_at) VALUES (?,?,?,?,?)",id,project,activity,input.name().trim(),input.occursAt());
        audit.record("ATTENDANCE_NODE_CREATE","attendance_node",id,project,input.reason(),null,input); return id;
    }
    public void mark(UUID project,UUID activity,UUID node,ActivityRequests.Attendance input) {
        access.write(project,"attendance"); access.activeActivity(project,activity);
        if (!input.confirmed() || count("SELECT count(*) FROM attendance_node WHERE project_id=? AND activity_id=? AND id=?",project,activity,node)!=1) fail("ATTENDANCE_SCOPE","请确认批量范围并选择当前活动的签到节点");
        for (UUID id:input.rosterIds()) {
            var person=row(project,activity,id); if (!"FORMAL".equals(person.get("status"))) fail("ATTENDANCE_FORMAL_REQUIRED","仅正式名单可登记出勤，候补、取消或拒绝人员不能计入");
            var before=jdbc.queryForList("SELECT * FROM attendance_record WHERE node_id=? AND roster_id=?",node,id);
            // 人工修正恢复员工来源，但保留最初的微信签到时间，避免扫码凭证重写人工结果。
            jdbc.update("""
                INSERT INTO attendance_record(project_id,activity_id,node_id,roster_id,status,reason,actor_id) VALUES (?,?,?,?,?,?,?)
                ON CONFLICT(node_id,roster_id) DO UPDATE SET status=excluded.status,reason=excluded.reason,actor_id=excluded.actor_id,source='STAFF',updated_at=now()
                """,project,activity,node,id,input.status(),ProjectAudit.optionalReason(input.reason()),directory.actor().employeeId());
            audit.record("ATTENDANCE_MARK","activity_roster",id,project,input.reason(),before,Map.of("nodeId",node,"status",input.status(),"manual",true));
        }
    }
    private Map<String,Object> row(UUID project,UUID activity,UUID id) { var rows=jdbc.queryForList("SELECT * FROM activity_roster WHERE project_id=? AND activity_id=? AND id=?",project,activity,id); if (rows.isEmpty()) throw new ApiException("ROSTER_NOT_FOUND","名单人员不存在或无权访问",HttpStatus.NOT_FOUND); return rows.getFirst(); }
    private long count(String sql,Object... args) { return Objects.requireNonNull(jdbc.queryForObject(sql,Long.class,args)); }
}
