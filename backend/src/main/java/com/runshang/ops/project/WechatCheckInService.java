package com.runshang.ops.project;

import com.runshang.ops.common.exception.ApiException;
import jakarta.validation.constraints.*;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 公开签到按已验证微信匹配正式名单，沿用现有节点记录；并发和重复扫码不能覆盖工作人员修正。 */
@Service
@Transactional
public class WechatCheckInService {
    public record Manage(@NotBlank @Pattern(regexp="ENABLE|DISABLE|ROTATE") String action,Instant startsAt,Instant endsAt) {}
    public record Link(boolean enabled,boolean configured,String url,String qrDataUrl,Instant startsAt,Instant endsAt) {}
    public record View(String activity,String node,String phase,String name,String enterprise,Instant startsAt,Instant endsAt,String attendanceStatus,Instant checkedAt,boolean configured,boolean identified) {}
    private final JdbcTemplate jdbc;
    private final ModuleAccess access;
    private final PublicEntryLinks links;
    private final WechatIdentityService wechat;
    private final ProjectAudit audit;
    public WechatCheckInService(JdbcTemplate jdbc,ModuleAccess access,PublicEntryLinks links,WechatIdentityService wechat,ProjectAudit audit) { this.jdbc=jdbc; this.access=access; this.links=links; this.wechat=wechat; this.audit=audit; }
    @Transactional(readOnly=true)
    @PreAuthorize("hasAuthority('project:read')")
    public Link link(UUID project,UUID activity,UUID node) {
        access.read(project,"attendance"); access.read(project,"roster"); requireNode(project,activity,node);
        var rows=jdbc.queryForList("SELECT * FROM activity_checkin_link WHERE project_id=? AND activity_id=? AND node_id=?",project,activity,node);
        if (rows.isEmpty()) return new Link(false,wechat.configured(),"","",null,null);
        var row=rows.getFirst(); boolean enabled=Boolean.TRUE.equals(row.get("enabled")); String url="";
        try { if (enabled) url=links.base()+"/check-in/"+row.get("token"); } catch (ApiException exception) { /* 地址失效时仍允许停止签到。 */ }
        return new Link(enabled,wechat.configured(),url,url.isBlank()?"":links.qr(url),time(row,"starts_at"),time(row,"ends_at"));
    }
    @PreAuthorize("hasAuthority('project:read') and (hasAuthority('project:manage') or hasAuthority('project:assigned-manage'))")
    public Link manage(UUID project,UUID activity,UUID node,Manage input) {
        access.write(project,"attendance"); access.read(project,"roster"); access.activeActivity(project,activity); requireNode(project,activity,node);
        if (input.action().equals("DISABLE")) jdbc.update("UPDATE activity_checkin_link SET enabled=false WHERE project_id=? AND activity_id=? AND node_id=?",project,activity,node);
        else {
            links.base();
            if (input.startsAt()==null || input.endsAt()==null || !input.endsAt().isAfter(input.startsAt())) throw new ApiException("CHECKIN_WINDOW","请选择有效签到起止时间",HttpStatus.BAD_REQUEST);
            var rows=jdbc.queryForList("SELECT token,enabled FROM activity_checkin_link WHERE node_id=?",node);
            String token=rows.isEmpty() || !Boolean.TRUE.equals(rows.getFirst().get("enabled")) || input.action().equals("ROTATE")?links.token():(String)rows.getFirst().get("token");
            jdbc.update("""
                INSERT INTO activity_checkin_link(project_id,activity_id,node_id,token,starts_at,ends_at) VALUES (?,?,?,?,?,?)
                ON CONFLICT(node_id) DO UPDATE SET token=excluded.token,enabled=true,starts_at=excluded.starts_at,ends_at=excluded.ends_at
                """,project,activity,node,token,Timestamp.from(input.startsAt()),Timestamp.from(input.endsAt()));
        }
        audit.record("CHECKIN_"+input.action(),"attendance_node",node,project,"维护微信签到入口",null,Map.of("enabled",!input.action().equals("DISABLE")));
        return link(project,activity,node);
    }
    @Transactional(readOnly=true)
    public View view(String token) { return describe(context(token)); }
    public View confirm(String token,WechatBindingService.Confirm input) {
        if (!input.confirmed()) throw new ApiException("CHECKIN_CONFIRM","请确认本人签到信息",HttpStatus.BAD_REQUEST);
        wechat.require(); var first=context(token);
        jdbc.queryForList("SELECT id FROM project_record WHERE id=? FOR UPDATE",first.get("project_id"));
        var row=context(token); var view=describe(row);
        if (view.phase().equals("RECORDED")) return view;
        if (!view.phase().equals("READY")) throw new ApiException("CHECKIN_BLOCKED",message(view.phase()),HttpStatus.CONFLICT);
        var identity=wechat.require();
        var person=person(row,identity).getFirst();
        int inserted=jdbc.update("""
            INSERT INTO attendance_record(project_id,activity_id,node_id,roster_id,status,reason,actor_id,source,checked_in_at)
            VALUES (?,?,?,?,'PRESENT','本人微信扫码签到',NULL,'WECHAT',now()) ON CONFLICT(node_id,roster_id) DO NOTHING
            """,row.get("project_id"),row.get("activity_id"),row.get("node_id"),person.get("id"));
        // 只有首次插入才追加审计，即使唯一约束挡住重复请求也不产生重复签到日志。
        if (inserted==1) audit.externalParticipant("WECHAT_CHECKIN","activity_roster",(UUID)person.get("id"),(UUID)row.get("department_id"),(UUID)row.get("project_id"),Map.of("source","WECHAT","nodeId",row.get("node_id"),"status","PRESENT"));
        return describe(row);
    }
    private View describe(Map<String,Object> row) {
        var identity=wechat.current(); String phase="READY",name="",enterprise="",status=""; Instant checked=null;
        if (!wechat.configured()) phase="NOT_CONFIGURED";
        else if (identity==null) phase="NOT_IDENTIFIED";
        else {
            var persons=person(row,identity);
            if (persons.isEmpty()) phase="UNBOUND";
            else {
                var person=persons.getFirst(); name=(String)person.get("name"); enterprise=(String)person.get("enterprise_name");
                if ("PENDING".equals(person.get("status"))) phase="PENDING";
                else if (!"FORMAL".equals(person.get("status"))) phase="NOT_ELIGIBLE";
                else {
                    var records=jdbc.queryForList("SELECT status,coalesce(checked_in_at,updated_at) AS checked_at FROM attendance_record WHERE node_id=? AND roster_id=?",row.get("node_id"),person.get("id"));
                    if (!records.isEmpty()) { phase="RECORDED"; status=(String)records.getFirst().get("status"); checked=time(records.getFirst(),"checked_at"); }
                }
            }
        }
        // 关闭、模块或部门停用时不展示可签到状态；已有记录只读返回，不因此追加或覆盖记录。
        boolean active=Boolean.TRUE.equals(row.get("modules_enabled")) && "ACTIVE".equals(row.get("project_status")) && "ACTIVE".equals(row.get("department_status")) && "PLANNED".equals(row.get("activity_status"));
        if (!active) phase="CLOSED";
        else if (phase.equals("READY")) { Instant now=Instant.now(); if (now.isBefore(time(row,"starts_at"))) phase="NOT_STARTED"; else if (!now.isBefore(time(row,"ends_at"))) phase="CLOSED"; }
        return new View((String)row.get("activity_name"),(String)row.get("node_name"),phase,name,enterprise,time(row,"starts_at"),time(row,"ends_at"),status,checked,wechat.configured(),identity!=null);
    }
    private List<Map<String,Object>> person(Map<String,Object> row,WechatIdentityService.Identity identity) {
        return jdbc.queryForList("SELECT r.id,r.name,r.enterprise_name,r.status FROM activity_roster r JOIN activity_wechat_binding b ON b.roster_id=r.id WHERE r.project_id=? AND r.activity_id=? AND b.app_id=? AND b.open_id=?",row.get("project_id"),row.get("activity_id"),identity.appId(),identity.openId());
    }
    // 回收项目的公开令牌立即不可用，不能借旧二维码继续读取参会资料或写入记录。
    private Map<String,Object> context(String token) {
        if (!token.matches("[A-Za-z0-9_-]{43}")) unavailable();
        var rows=jdbc.queryForList("""
            SELECT l.*,a.name AS activity_name,a.status AS activity_status,n.name AS node_name,p.department_id,p.status AS project_status,d.status AS department_status,
                (coalesce(p.enabled_modules,p.template_snapshot->'definition'->'modules') @> '["activities","roster","attendance"]'::jsonb) AS modules_enabled
            FROM activity_checkin_link l JOIN attendance_node n ON n.id=l.node_id JOIN project_activity a ON a.id=l.activity_id
            JOIN project_record p ON p.id=l.project_id JOIN iam_department d ON d.id=p.department_id WHERE l.token=? AND l.enabled=true AND p.deleted_at IS NULL
            """,token);
        if (rows.isEmpty()) unavailable(); return rows.getFirst();
    }
    private void requireNode(UUID project,UUID activity,UUID node) {
        if (jdbc.queryForList("SELECT id FROM attendance_node WHERE project_id=? AND activity_id=? AND id=?",project,activity,node).isEmpty()) throw new ApiException("ATTENDANCE_SCOPE","签到节点不存在或不属于当前活动",HttpStatus.NOT_FOUND);
    }
    private Instant time(Map<String,Object> row,String key) { return ((Timestamp)row.get(key)).toInstant(); }
    private void unavailable() { throw new ApiException("CHECKIN_UNAVAILABLE","签到码无效或已停用",HttpStatus.NOT_FOUND); }
    private String message(String phase) { return switch(phase) { case "UNBOUND" -> "请先打开个人报名确认链接绑定微信"; case "PENDING" -> "报名待审核"; case "NOT_ELIGIBLE" -> "当前不在正式名单中"; case "NOT_STARTED" -> "签到尚未开始"; default -> "签到已关闭"; }; }
}
