package com.runshang.ops.project;

import com.runshang.ops.common.exception.ApiException;
import jakarta.validation.constraints.*;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 一位参会人对应一个活动内微信身份；代报名只发个人凭证，不把代办人的微信批量绑定给其他人。 */
@Service
@Transactional
public class WechatBindingService {
    public record Card(UUID rosterId,String name,String url,boolean bound) {}
    public record View(String activity,String name,String enterprise,String rosterStatus,boolean configured,boolean identified,boolean bound,boolean mine,boolean accepting) {}
    public record Confirm(@AssertTrue boolean confirmed) {}
    public record Manage(@NotBlank @Pattern(regexp="ENABLE|ROTATE") String action,@Size(max=1000) String reason) {}
    private final JdbcTemplate jdbc;
    private final ModuleAccess access;
    private final PublicEntryLinks links;
    private final WechatIdentityService wechat;
    private final ProjectAudit audit;
    public WechatBindingService(JdbcTemplate jdbc,ModuleAccess access,PublicEntryLinks links,WechatIdentityService wechat,ProjectAudit audit) {
        this.jdbc=jdbc; this.access=access; this.links=links; this.wechat=wechat; this.audit=audit;
    }
    void issue(UUID project,UUID activity,UUID roster) {
        jdbc.update("INSERT INTO activity_wechat_binding(project_id,activity_id,roster_id,token) VALUES (?,?,?,?) ON CONFLICT(roster_id) DO NOTHING",project,activity,roster,links.token());
    }
    List<Card> cards(UUID project,UUID activity,List<UUID> ids) {
        if (ids.isEmpty()) return List.of();
        var args=new ArrayList<Object>(List.of(project,activity)); args.addAll(ids);
        String base=links.base();
        return jdbc.queryForList("SELECT b.roster_id,b.token,b.open_id,r.name FROM activity_wechat_binding b JOIN activity_roster r ON r.id=b.roster_id WHERE b.project_id=? AND b.activity_id=? AND b.roster_id IN ("
            +String.join(",",Collections.nCopies(ids.size(),"?"))+") ORDER BY r.created_at,r.id",args.toArray()).stream()
            .map(row->new Card((UUID)row.get("roster_id"),(String)row.get("name"),base+"/participant/"+row.get("token"),row.get("open_id")!=null)).toList();
    }
    @PreAuthorize("hasAuthority('project:read') and (hasAuthority('project:manage') or hasAuthority('project:assigned-manage'))")
    public Card manage(UUID project,UUID activity,UUID roster,Manage input) {
        access.write(project,"roster"); access.activeActivity(project,activity);
        var persons=jdbc.queryForList("SELECT status FROM activity_roster WHERE project_id=? AND activity_id=? AND id=?",project,activity,roster);
        if (persons.isEmpty()) throw new ApiException("ROSTER_NOT_FOUND","名单人员不存在或无权访问",HttpStatus.NOT_FOUND);
        if (!Set.of("PENDING","FORMAL").contains(persons.getFirst().get("status"))) throw new ApiException("BINDING_ROSTER","当前名单状态不能绑定微信",HttpStatus.CONFLICT);
        links.base(); issue(project,activity,roster);
        // 换链接会同时解除原微信；旧链接随即失效，操作需管理职责及原因并写入项目审计。
        if (input.action().equals("ROTATE")) jdbc.update("UPDATE activity_wechat_binding SET token=?,app_id=NULL,open_id=NULL,bound_at=NULL WHERE roster_id=?",links.token(),roster);
        audit.record("WECHAT_LINK_"+input.action(),"activity_roster",roster,project,input.reason(),null,Map.of("bindingReset",input.action().equals("ROTATE")));
        return cards(project,activity,List.of(roster)).getFirst();
    }
    @Transactional(readOnly=true)
    public View view(String token) {
        var row=context(token); var identity=wechat.current();
        boolean bound=row.get("open_id")!=null;
        // 绑定完成后，持有旧个人链接的其他微信不能继续读取此人的资料。
        boolean visible=!bound || matches(row,identity);
        return new View((String)row.get("activity_name"),visible?(String)row.get("name"):"",visible?(String)row.get("enterprise_name"):"",visible?(String)row.get("roster_status"):"",
            wechat.configured(),identity!=null,bound,matches(row,identity),accepting(row));
    }
    public View bind(String token,Confirm input) {
        if (!input.confirmed()) throw new ApiException("BINDING_CONFIRM","请确认本人报名信息",HttpStatus.BAD_REQUEST);
        var first=context(token); UUID project=(UUID)first.get("project_id"); lock(project);
        var row=context(token); bindRow(row,wechat.require()); return view(token);
    }
    void bindSelf(UUID project,UUID activity,UUID roster) {
        var row=jdbc.queryForList("SELECT token FROM activity_wechat_binding WHERE project_id=? AND activity_id=? AND roster_id=?",project,activity,roster).getFirst();
        bindRow(context((String)row.get("token")),wechat.require());
    }
    void verifySelf(UUID roster) {
        var identity=wechat.require();
        long n=Objects.requireNonNull(jdbc.queryForObject("SELECT count(*) FROM activity_wechat_binding WHERE roster_id=? AND app_id=? AND open_id=?",Long.class,roster,identity.appId(),identity.openId()));
        if (n!=1) throw new ApiException("BINDING_DIFFERENT","请使用报名时绑定的微信",HttpStatus.FORBIDDEN);
    }
    private void bindRow(Map<String,Object> row,WechatIdentityService.Identity identity) {
        if (matches(row,identity)) return;
        if (!accepting(row)) throw new ApiException("BINDING_CLOSED","当前报名信息不能绑定微信",HttpStatus.CONFLICT);
        if (row.get("open_id")!=null) throw new ApiException("BINDING_TAKEN","该参会信息已绑定其他微信，请联系工作人员",HttpStatus.CONFLICT);
        // 同一微信在同一活动只能绑定一人；手机号不是身份凭证，也不提供按手机号公开查找名单的接口。
        long duplicates=Objects.requireNonNull(jdbc.queryForObject("SELECT count(*) FROM activity_wechat_binding WHERE activity_id=? AND app_id=? AND open_id=?",Long.class,row.get("activity_id"),identity.appId(),identity.openId()));
        if (duplicates>0) throw new ApiException("BINDING_DUPLICATE","此微信已绑定本活动其他参会人",HttpStatus.CONFLICT);
        jdbc.update("UPDATE activity_wechat_binding SET app_id=?,open_id=?,bound_at=now() WHERE roster_id=?",identity.appId(),identity.openId(),row.get("roster_id"));
        audit.externalParticipant("WECHAT_BIND","activity_roster",(UUID)row.get("roster_id"),(UUID)row.get("department_id"),(UUID)row.get("project_id"),Map.of("source","WECHAT","bound",true));
    }
    private boolean matches(Map<String,Object> row,WechatIdentityService.Identity identity) { return identity!=null && identity.appId().equals(row.get("app_id")) && identity.openId().equals(row.get("open_id")); }
    private boolean accepting(Map<String,Object> row) { return Boolean.TRUE.equals(row.get("modules_enabled")) && "ACTIVE".equals(row.get("project_status")) && "ACTIVE".equals(row.get("department_status")) && "PLANNED".equals(row.get("activity_status")) && Set.of("PENDING","FORMAL").contains(row.get("roster_status")); }
    // 回收项目的公开令牌立即不可用，不能借旧二维码继续读取参会资料或写入记录。
    private Map<String,Object> context(String token) {
        if (!token.matches("[A-Za-z0-9_-]{43}")) unavailable();
        var rows=jdbc.queryForList("""
            SELECT b.*,r.name,r.enterprise_name,r.status AS roster_status,a.name AS activity_name,a.status AS activity_status,
                p.status AS project_status,p.department_id,d.status AS department_status,
                (coalesce(p.enabled_modules,p.template_snapshot->'definition'->'modules') @> '["activities","roster"]'::jsonb) AS modules_enabled
            FROM activity_wechat_binding b JOIN activity_roster r ON r.id=b.roster_id
            JOIN project_activity a ON a.id=b.activity_id JOIN project_record p ON p.id=b.project_id JOIN iam_department d ON d.id=p.department_id WHERE b.token=? AND p.deleted_at IS NULL
            """,token);
        if (rows.isEmpty()) unavailable(); return rows.getFirst();
    }
    private void lock(UUID project) { jdbc.queryForList("SELECT id FROM project_record WHERE id=? FOR UPDATE",project); }
    private void unavailable() { throw new ApiException("BINDING_UNAVAILABLE","绑定链接无效，请联系工作人员",HttpStatus.NOT_FOUND); }
}
