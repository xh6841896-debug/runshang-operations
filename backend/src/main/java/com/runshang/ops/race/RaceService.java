package com.runshang.ops.race;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.identity.management.ProjectDirectory;
import com.runshang.ops.project.ProjectAudit;
import com.runshang.ops.project.ProjectService;
import jakarta.validation.constraints.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 独立场次按部门隔离；关联项目叠加实时项目权限，行锁、修订号和指令幂等防止多人覆盖或重复加分。 */
@Service
@Transactional
@PreAuthorize("hasAuthority('race:read')")
public class RaceService {
    public record Input(@NotBlank @Size(max=160) String name,UUID projectId,
            @NotNull @Size(max=20) List<@NotBlank @Size(max=32) String> teams,@NotNull @PositiveOrZero Long revision) {}
    public record Command(@NotNull UUID commandId,@NotNull @PositiveOrZero Long revision,
            @NotBlank @Pattern(regexp="SCORE|QUALIFY|START_FINAL|RESET_FINAL|RESET|MOTION") String action,
            Integer teamNo,Integer delta,boolean confirmed,boolean reducedMotion,@Size(max=1000) String reason) {}
    private final JdbcTemplate jdbc;
    private final ObjectMapper mapper;
    private final ProjectDirectory directory;
    private final ProjectService projects;
    private final ProjectAudit audit;
    private static final String VIEW="""
        SELECT r.id,r.name,r.department_id AS "departmentId",r.created_by AS "createdBy",r.project_id AS "projectId",
            p.name AS "projectName",r.state::text,r.revision,r.updated_at AS "updatedAt"
        FROM race_session r LEFT JOIN project_record p ON p.id=r.project_id
        """;
    // 关联项目沿用项目服务的负责人、部门总监和显式成员范围；独立赛事权限不授予项目访问权。
    private static final String SCOPE="""
        (? OR r.department_id=? OR r.created_by=?) AND (r.project_id IS NULL OR
          (? AND p.deleted_at IS NULL AND (? OR p.manager_id=? OR (? AND p.department_id=?) OR EXISTS
            (SELECT 1 FROM project_membership m WHERE m.project_id=p.id AND m.employee_id=? AND m.left_at IS NULL))))
        """;
    public RaceService(JdbcTemplate jdbc,ObjectMapper mapper,ProjectDirectory directory,ProjectService projects,ProjectAudit audit) {
        this.jdbc=jdbc; this.mapper=mapper; this.directory=directory; this.projects=projects; this.audit=audit;
    }
    @Transactional(readOnly=true)
    public Map<String,Object> list(String search,int page) {
        if (search.length()>160 || page<0 || page>100000) throw new ApiException("INVALID_FILTER","查询条件超出范围",HttpStatus.BAD_REQUEST);
        String pattern="%"+search.trim().replace("!","!!").replace("%","!%").replace("_","!_")+"%";
        var args=scope(); args.add(pattern);
        String where=" WHERE "+SCOPE+" AND r.name ILIKE ? ESCAPE '!'";
        var total=jdbc.queryForObject("SELECT count(*) FROM race_session r LEFT JOIN project_record p ON p.id=r.project_id"+where,Long.class,args.toArray());
        args.add(page*25);
        var rows=jdbc.queryForList(VIEW+where+" ORDER BY r.updated_at DESC,r.id LIMIT 25 OFFSET ?",args.toArray()); rows.forEach(this::decode);
        return Map.of("items",rows,"total",Objects.requireNonNull(total),"page",page);
    }
    @Transactional(readOnly=true)
    public Map<String,Object> detail(UUID id) { return require(id); }
    /** 计分复核只返回本场次最近操作，不开放通用审计中的其他项目或个人资料。 */
    @Transactional(readOnly=true)
    public List<Map<String,Object>> history(UUID id) {
        require(id);
        return jdbc.queryForList("SELECT c.action,c.phase,c.team_name AS \"teamName\",c.delta,c.reason,e.display_name AS \"actorName\",c.created_at AS \"occurredAt\" FROM race_command c JOIN iam_employee e ON e.id=c.actor_employee_id WHERE c.race_id=? ORDER BY c.revision DESC LIMIT 20",id);
    }
    @PreAuthorize("hasAuthority('race:read') and hasAuthority('race:manage')")
    public UUID create(Input input) {
        directory.lockForProjectWrite(); project(input.projectId(),true); UUID id=UUID.randomUUID();
        var state=RaceRules.create(input.teams());
        jdbc.update("INSERT INTO race_session(id,name,department_id,created_by,project_id,state) VALUES (?,?,?,?,?,?::jsonb)",id,input.name().trim(),directory.actor().departmentId(),directory.actor().employeeId(),input.projectId(),json(state));
        audit.record("RACE_CREATE","race_session",id,input.projectId(),"创建比赛场次",null,require(id)); return id;
    }
    @PreAuthorize("hasAuthority('race:read') and hasAuthority('race:manage')")
    public Map<String,Object> update(UUID id,Input input) {
        var row=lockManage(id); revision(row,input.revision()); project(input.projectId(),true);
        var before=mapper.valueToTree(row); var state=(RaceState)row.get("state"); RaceRules.rename(state,input.teams());
        jdbc.update("UPDATE race_session SET name=?,project_id=?,state=?::jsonb,revision=revision+1,updated_at=now() WHERE id=?",input.name().trim(),input.projectId(),json(state),id);
        audit.record("RACE_SETTINGS","race_session",id,input.projectId(),"调整比赛设置",before,require(id)); return require(id);
    }
    @PreAuthorize("hasAuthority('race:read') and hasAuthority('race:manage')")
    public Map<String,Object> command(UUID id,Command input) {
        var row=lockManage(id); String hash=hash(json(input));
        var previous=jdbc.queryForList("SELECT payload_hash FROM race_command WHERE race_id=? AND command_id=?",id,input.commandId());
        if (!previous.isEmpty()) {
            if (!hash.equals(previous.getFirst().get("payload_hash"))) throw new ApiException("RACE_COMMAND_REUSED","操作编号已被用于另一笔指令，请重新核对",HttpStatus.CONFLICT);
            return row;
        }
        revision(row,input.revision()); var before=mapper.valueToTree(row);
        var state=(RaceState)row.get("state"); String phase=state.phase;
        var team=state.teams.stream().filter(t->Objects.equals(t.no(),input.teamNo())).findFirst().orElse(null);
        RaceRules.apply(state,input.action(),input.teamNo(),input.delta(),input.confirmed(),input.reducedMotion());
        jdbc.update("UPDATE race_session SET state=?::jsonb,revision=revision+1,updated_at=now() WHERE id=?",json(state),id);
        Integer applied=team==null || !input.action().equals("SCORE") ? null : phase.equals("ROUND2") ? state.teams.get(team.no()-1).round2Score()-team.round2Score() : state.teams.get(team.no()-1).round3Score()-team.round3Score();
        jdbc.update("INSERT INTO race_command(race_id,command_id,payload_hash,revision,action,phase,team_name,delta,actor_employee_id,reason) VALUES (?,?,?,?,?,?,?,?,?,?)",id,input.commandId(),hash,((Number)row.get("revision")).longValue()+1,input.action(),phase,team==null?null:team.name(),applied,directory.actor().employeeId(),Objects.toString(input.reason(),"").trim());
        var after=require(id); audit.record("RACE_"+input.action(),"race_session",id,(UUID)row.get("projectId"),input.reason(),before,after); return after;
    }
    /** 上传扫描完成后必须重新取得身份与场次锁；不能凭扫描开始前的旧权限发布背景。 */
    @PreAuthorize("hasAuthority('race:read') and hasAuthority('race:manage')")
    public Map<String,Object> lockManage(UUID id) {
        directory.lockForProjectWrite(); jdbc.queryForList("SELECT id FROM race_session WHERE id=? FOR UPDATE",id);
        var row=require(id);
        if (!Boolean.TRUE.equals(row.get("canManage"))) throw new ApiException("RACE_READ_ONLY","当前账号只有比赛查看权限",HttpStatus.FORBIDDEN);
        project((UUID)row.get("projectId"),true); return row;
    }
    @PreAuthorize("hasAuthority('race:read') and hasAuthority('race:manage')")
    public Map<String,Object> background(UUID id,String screen,UUID file,long revision) {
        var row=lockManage(id); revision(row,revision); var before=mapper.valueToTree(row); var state=(RaceState)row.get("state");
        if (file!=null && Objects.requireNonNull(jdbc.queryForObject("SELECT count(*) FROM race_background WHERE id=? AND race_id=? AND screen=?",Long.class,file,id,screen))!=1) throw new ApiException("RACE_BACKGROUND_NOT_FOUND","背景文件不存在",HttpStatus.NOT_FOUND);
        if (screen.equals("left")) state.leftBackground=file; else if (screen.equals("right")) state.rightBackground=file; else throw new ApiException("RACE_SCREEN","请选择 1 或 3 号屏",HttpStatus.BAD_REQUEST);
        jdbc.update("UPDATE race_session SET state=?::jsonb,revision=revision+1,updated_at=now() WHERE id=?",json(state),id);
        var after=require(id); audit.record("RACE_BACKGROUND","race_session",id,(UUID)row.get("projectId"),"调整 "+(screen.equals("left")?"1":"3")+" 号屏背景",before,after); return after;
    }
    private List<Object> scope() {
        var user=directory.actor(); boolean projectRead=user.getAuthorities().stream().anyMatch(a->a.getAuthority().equals("project:read"));
        return new ArrayList<>(List.of(directory.admin(),user.departmentId(),user.employeeId(),projectRead,directory.admin(),user.employeeId(),user.roles().contains("DEPARTMENT_MANAGER"),user.departmentId(),user.employeeId()));
    }
    private Map<String,Object> require(UUID id) {
        var args=scope(); args.add(id); var rows=jdbc.queryForList(VIEW+" WHERE "+SCOPE+" AND r.id=?",args.toArray());
        if (rows.isEmpty()) throw new ApiException("RACE_NOT_FOUND","比赛不存在或无权访问",HttpStatus.NOT_FOUND);
        var row=rows.getFirst(); decode(row); return row;
    }
    private void decode(Map<String,Object> row) {
        try { row.put("state",mapper.readValue((String)row.get("state"),RaceState.class)); }
        catch (java.io.IOException e) { throw new IllegalStateException("比赛快照格式异常",e); }
        boolean write=directory.actor().getAuthorities().stream().anyMatch(a->a.getAuthority().equals("race:manage"));
        row.put("canManage",write&&(directory.admin() || row.get("createdBy").equals(directory.actor().employeeId()) || directory.canManage()&&row.get("departmentId").equals(directory.actor().departmentId())));
        if (row.get("projectId")!=null && Boolean.TRUE.equals(row.get("canManage"))) row.put("canManage",Boolean.TRUE.equals(projects.detail((UUID)row.get("projectId")).get("canManage")));
    }
    private void project(UUID id,boolean write) {
        if (id==null) return;
        var p=projects.detail(id);
        if (write&&!Boolean.TRUE.equals(p.get("canManage"))) throw new ApiException("PROJECT_READ_ONLY","只能关联或操作本人有管理权限的项目",HttpStatus.FORBIDDEN);
    }
    private void revision(Map<String,Object> row,long revision) { if (((Number)row.get("revision")).longValue()!=revision) throw new ApiException("REVISION_CONFLICT","比赛已被其他操作更新，请核对最新成绩后再操作",HttpStatus.CONFLICT); }
    private String json(Object value) { try { return mapper.writeValueAsString(value); } catch (java.io.IOException e) { throw new IllegalStateException("比赛序列化失败",e); } }
    private String hash(String value) { try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8))); } catch (java.security.NoSuchAlgorithmException e) { throw new IllegalStateException(e); } }
}
