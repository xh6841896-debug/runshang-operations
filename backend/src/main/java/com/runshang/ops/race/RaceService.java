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

/** 场次按部门及点名查看员工授权；关联项目叠加实时项目权限，行锁、修订号和指令幂等防止覆盖。 */
@Service
@Transactional
@PreAuthorize("hasAuthority('race:read')")
public class RaceService {
    public record Input(@NotBlank @Size(max=160) String name,UUID projectId,
            @NotNull @Size(max=20) List<@NotBlank @Size(max=32) String> teams,@NotNull @PositiveOrZero Long revision,
            @Min(1) @Max(2) Integer rulesVersion,
            @Size(min=1,max=40) List<@NotNull @Pattern(regexp="SINGLE|MULTIPLE") String> scenarioQuestionTypes) {}
    public record Command(@NotNull UUID commandId,@NotNull @PositiveOrZero Long revision,
            @NotBlank @Pattern(regexp="SCORE|QUALIFY|START_FINAL|RESET_FINAL|RESET|MOTION|START_TIEBREAK|START_BUZZER|NEXT_QUESTION|CONFIRM_AWARDS|JUDGE_QUESTION|UNDO_JUDGMENT") String action,
            Integer teamNo,Integer delta,boolean confirmed,boolean reducedMotion,@Size(max=1000) String reason,
            @com.fasterxml.jackson.annotation.JsonInclude(com.fasterxml.jackson.annotation.JsonInclude.Include.NON_NULL)
            @Positive Integer questionNo) {}
    public record ViewersInput(@NotNull @Size(max=200) List<@NotNull UUID> employeeIds,@NotNull @PositiveOrZero Long revision) {}
    public record DeleteInput(@NotNull @PositiveOrZero Long revision) {}
    public record LayoutInput(@NotNull @PositiveOrZero Long revision,
            @NotNull @jakarta.validation.Valid RaceState.ScreenLayout left,
            @NotNull @jakarta.validation.Valid RaceState.ScreenLayout right) {}
    public record PresentationInput(@NotNull @PositiveOrZero Long revision,
            @NotBlank @Pattern(regexp="LIVE|STEPS") String presentation,
            @Pattern(regexp="ROUND2|QUALIFIED|ROUND3|AWARDS|SCORE|RESET") String demoAction,
            @Min(1) @Max(10) Integer teamNo,Integer delta) {}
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
    // 点名查看只扩展赛事读取范围；关联项目仍校验实时成员关系，删除同时封闭列表和全部直达入口。
    private static final String SCOPE="""
        r.deleted_at IS NULL AND (? OR r.department_id=? OR r.created_by=? OR EXISTS
          (SELECT 1 FROM race_viewer v WHERE v.race_id=r.id AND v.employee_id=?)) AND (r.project_id IS NULL OR
          (? AND p.deleted_at IS NULL AND (? OR p.manager_id=? OR (? AND p.department_id=?) OR EXISTS
            (SELECT 1 FROM project_membership m WHERE m.project_id=p.id AND m.employee_id=? AND m.left_at IS NULL))))
        """;
    public RaceService(JdbcTemplate jdbc,ObjectMapper mapper,ProjectDirectory directory,ProjectService projects,ProjectAudit audit) {
        this.jdbc=jdbc; this.mapper=mapper; this.directory=directory; this.projects=projects; this.audit=audit;
    }
    @Transactional(readOnly=true)
    public Map<String,Object> list(String search,int page,int pageSize) {
        // 每页最多 100 条，使用绑定参数控制窗口；原部门、项目及点名查看条件完整保留。
        if (search.length()>160 || page<0 || page>100000 || pageSize<1 || pageSize>100) throw new ApiException("INVALID_FILTER","查询条件超出范围",HttpStatus.BAD_REQUEST);
        String pattern="%"+search.trim().replace("!","!!").replace("%","!%").replace("_","!_")+"%";
        var args=scope(); args.add(pattern);
        String where=" WHERE "+SCOPE+" AND r.name ILIKE ? ESCAPE '!'";
        var total=jdbc.queryForObject("SELECT count(*) FROM race_session r LEFT JOIN project_record p ON p.id=r.project_id"+where,Long.class,args.toArray());
        args.add(pageSize);args.add(page*pageSize);
        var rows=jdbc.queryForList(VIEW+where+" ORDER BY r.updated_at DESC,r.id LIMIT ? OFFSET ?",args.toArray()); rows.forEach(this::decode);
        return Map.of("items",rows,"total",Objects.requireNonNull(total),"page",page,"pageSize",pageSize);
    }
    @Transactional(readOnly=true)
    public Map<String,Object> detail(UUID id) { return require(id); }
    /** 员工目录只向管理员开放最小姓名/部门视图；关联项目的候选人必须已经有项目查看资格。 */
    @PreAuthorize("hasRole('SYSTEM_ADMIN') and hasAuthority('race:read') and hasAuthority('race:manage')")
    @Transactional(readOnly=true)
    public Map<String,Object> viewers(UUID id) {
        var row=require(id); var employees=eligibleViewers((UUID)row.get("projectId")); var assigned=assignedViewers(id);
        var available=employees.stream().map(e->e.get("id")).collect(java.util.stream.Collectors.toSet());
        // 已停用或退出项目的人仍可被管理员移出名单，不因候选过滤而留下无法撤销的隐藏授权。
        assigned.stream().filter(e->!available.contains(e.get("id"))).forEach(e->{ e.put("available",false); employees.add(e); });
        return Map.of("revision",row.get("revision"),"employeeIds",assigned.stream().map(e->e.get("id")).toList(),"employees",employees);
    }
    @PreAuthorize("hasRole('SYSTEM_ADMIN') and hasAuthority('race:read') and hasAuthority('race:manage')")
    public Map<String,Object> saveViewers(UUID id,ViewersInput input) {
        var row=lockManage(id); revision(row,input.revision());
        var ids=new LinkedHashSet<>(input.employeeIds());
        var available=eligibleViewers((UUID)row.get("projectId")).stream().map(e->e.get("id")).collect(java.util.stream.Collectors.toSet());
        if (!available.containsAll(ids)) throw new ApiException("RACE_VIEWER_UNAVAILABLE","请选择在职且具有赛事查看权限的员工；关联场次还须具有该项目查看权限",HttpStatus.BAD_REQUEST);
        var before=assignedViewers(id).stream().map(e->e.get("id")).toList();
        if (new HashSet<>(before).equals(ids)) return row;
        jdbc.update("DELETE FROM race_viewer WHERE race_id=?",id);
        for(UUID employee:ids) jdbc.update("INSERT INTO race_viewer(race_id,employee_id,granted_by) VALUES (?,?,?)",id,employee,directory.actor().employeeId());
        jdbc.update("UPDATE race_session SET revision=revision+1,updated_at=now() WHERE id=?",id);
        audit.record("RACE_VIEWERS","race_session",id,(UUID)row.get("projectId"),"调整比赛查看员工",Map.of("employeeIds",before),Map.of("employeeIds",ids));
        return require(id);
    }
    /** 行锁内核对管理权和确认版本；保留原成绩及历史，仅标记删除并让统一范围拒绝旧链接。 */
    @PreAuthorize("hasAuthority('race:read') and hasAuthority('race:manage')")
    public void delete(UUID id,DeleteInput input) {
        var row=lockManage(id); revision(row,input.revision());
        jdbc.update("UPDATE race_session SET deleted_at=now(),deleted_by=?,revision=revision+1,updated_at=now() WHERE id=?",directory.actor().employeeId(),id);
        audit.record("RACE_DELETE","race_session",id,(UUID)row.get("projectId"),"删除比赛场次",row,Map.of("deleted",true));
    }
    /** 计分复核只返回本场次最近操作，不开放通用审计中的其他项目或个人资料。 */
    @Transactional(readOnly=true)
    public List<Map<String,Object>> history(UUID id) {
        require(id);
        return jdbc.queryForList("SELECT c.action,c.phase,c.team_name AS \"teamName\",c.delta,c.reason,e.display_name AS \"actorName\",c.created_at AS \"occurredAt\" FROM race_command c JOIN iam_employee e ON e.id=c.actor_employee_id WHERE c.race_id=? ORDER BY c.revision DESC LIMIT 20",id);
    }
    @PreAuthorize("hasAuthority('race:read') and hasAuthority('race:manage')")
    public UUID create(Input input) {
        directory.lockForProjectWrite(); project(input.projectId(),true); UUID id=UUID.randomUUID();
        // 旧客户端缺省为版本 1；新版界面明确传 2，避免旧客户端静默套用新规则。
        var state=RaceRules.create(input.teams(),input.rulesVersion()==null?1:input.rulesVersion());
        Competition2026Rules.configureQuestions(state,input.scenarioQuestionTypes());
        jdbc.update("INSERT INTO race_session(id,name,department_id,created_by,project_id,state) VALUES (?,?,?,?,?,?::jsonb)",id,input.name().trim(),directory.actor().departmentId(),directory.actor().employeeId(),input.projectId(),json(state));
        audit.record("RACE_CREATE","race_session",id,input.projectId(),"创建比赛场次",null,require(id)); return id;
    }
    @PreAuthorize("hasAuthority('race:read') and hasAuthority('race:manage')")
    public Map<String,Object> update(UUID id,Input input) {
        var row=lockManage(id); revision(row,input.revision()); project(input.projectId(),true);
        var before=mapper.valueToTree(row); var state=(RaceState)row.get("state");
        if (input.rulesVersion()!=null && input.rulesVersion()!=state.rulesVersion)
            throw new ApiException("RACE_RULES_VERSION","历史场次不支持直接切换赛制，请创建新的比赛场次",HttpStatus.CONFLICT);
        RaceRules.rename(state,input.teams());
        Competition2026Rules.configureQuestions(state,input.scenarioQuestionTypes());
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
        // 撤销沿用场次管理授权、锁、修订校验与审计；理由留档，现场播放端无法发起更正。
        boolean undo=input.action().equals("UNDO_JUDGMENT");
        if (undo && (input.reason()==null || input.reason().isBlank()))
            throw new ApiException("RACE_JUDGMENT_REASON","请填写撤销判分的原因",HttpStatus.CONFLICT);
        var checkpoint=undo?state.lastJudgment:null;
        Integer teamNo=checkpoint!=null && checkpoint.team()!=null?Integer.valueOf(checkpoint.team().no()):input.teamNo();
        var team=state.teams.stream().filter(t->Objects.equals(t.no(),teamNo)).findFirst().orElse(null);
        int tiebreakBefore=team==null?0:state.tiebreakScores.getOrDefault(team.no(),0);
        RaceRules.apply(state,input.action(),input.teamNo(),input.delta(),input.confirmed(),input.reducedMotion(),input.questionNo());
        jdbc.update("UPDATE race_session SET state=?::jsonb,revision=revision+1,updated_at=now() WHERE id=?",json(state),id);
        String scoringPhase=checkpoint==null?phase:checkpoint.phase();
        boolean scored=Set.of("SCORE","JUDGE_QUESTION","UNDO_JUDGMENT").contains(input.action());
        Integer applied=null;
        if (team!=null && scored) {
            var updated=state.teams.get(team.no()-1);
            applied=scoringPhase.equals("ROUND2")?updated.round2Score()-team.round2Score():updated.round3Score()-team.round3Score();
        }
        // 加赛独立计分；操作记录保存真实加赛增量，不能因常规成绩不变而误记为 0。
        if (team!=null && scored && scoringPhase.endsWith("_TIEBREAK"))
            applied=state.tiebreakScores.getOrDefault(team.no(),0)-tiebreakBefore;
        // 题号和结果由已校验的指令生成，历史能区分零分答错、未全对与无人抢答。
        String reason=Objects.toString(input.reason(),"").trim();
        if (input.action().equals("JUDGE_QUESTION")) {
            String outcome=team==null?"无人抢答，跳过":input.delta()>0?"答对":input.delta()<0?"答错":"情景多选未全部答对";
            reason="第 "+input.questionNo()+" 题："+outcome;
        }
        jdbc.update("INSERT INTO race_command(race_id,command_id,payload_hash,revision,action,phase,team_name,delta,actor_employee_id,reason) VALUES (?,?,?,?,?,?,?,?,?,?)",id,input.commandId(),hash,((Number)row.get("revision")).longValue()+1,input.action(),phase,team==null?null:team.name(),applied,directory.actor().employeeId(),reason);
        var after=require(id); audit.record("RACE_"+input.action(),"race_session",id,(UUID)row.get("projectId"),reason,before,after); return after;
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
    /** 两屏配置在同一修订号下原子保存；不复制比赛，不改动成绩，播放电脑读取持久化配置。 */
    @PreAuthorize("hasAuthority('race:read') and hasAuthority('race:manage')")
    public Map<String,Object> layouts(UUID id,LayoutInput input) {
        var row=lockManage(id); revision(row,input.revision()); var before=mapper.valueToTree(row);
        var state=(RaceState)row.get("state"); state.leftLayout=input.left(); state.rightLayout=input.right();
        jdbc.update("UPDATE race_session SET state=?::jsonb,revision=revision+1,updated_at=now() WHERE id=?",json(state),id);
        var after=require(id); audit.record("RACE_LAYOUT","race_session",id,(UUID)row.get("projectId"),"调整独立屏幕布局",before,after); return after;
    }
    /** 只更新场次的投屏模式，继续使用场次管理授权和行锁，避免覆盖同一时刻的计分或布局。 */
    @PreAuthorize("hasAuthority('race:read') and hasAuthority('race:manage')")
    public Map<String,Object> presentation(UUID id,PresentationInput input) {
        var row=lockManage(id); revision(row,input.revision());
        var state=(RaceState)row.get("state");
        String action=input.demoAction();
        if (action!=null && (!input.presentation().equals(state.screenPresentation) || "LIVE".equals(state.screenPresentation))) {
            throw new ApiException("RACE_DEMO_INACTIVE","请先选择一个投屏演示版本",HttpStatus.CONFLICT);
        }
        if ("SCORE".equals(action) && !Set.of(-30,-10,10,30).contains(Objects.requireNonNullElse(input.delta(),0))) {
            throw new ApiException("RACE_DEMO_POINTS","请选择 10 分或 30 分进行演示",HttpStatus.BAD_REQUEST);
        }
        if (action==null && input.presentation().equals(state.screenPresentation)) return row;
        var before=mapper.valueToTree(row);
        state.screenPresentation=input.presentation();
        if (!"LIVE".equals(state.screenPresentation)) {
            if (state.screenDemo==null) state.screenDemo=RaceScreenDemo.initial();
            if (action!=null) state.screenDemo=state.screenDemo.apply(action,input.teamNo(),input.delta());
        }
        jdbc.update("UPDATE race_session SET state=?::jsonb,revision=revision+1,updated_at=now() WHERE id=?",json(state),id);
        var after=require(id);
        audit.record("RACE_PRESENTATION","race_session",id,(UUID)row.get("projectId"),
                action==null?"切换独立屏幕投屏模式":"更新双屏彩排",before,after);
        return after;
    }
    private List<Object> scope() {
        var user=directory.actor(); boolean projectRead=user.getAuthorities().stream().anyMatch(a->a.getAuthority().equals("project:read"));
        return new ArrayList<>(List.of(directory.admin(),user.departmentId(),user.employeeId(),user.employeeId(),projectRead,directory.admin(),user.employeeId(),user.roles().contains("DEPARTMENT_MANAGER"),user.departmentId(),user.employeeId()));
    }
    private Map<String,Object> require(UUID id) {
        var args=scope(); args.add(id); var rows=jdbc.queryForList(VIEW+" WHERE "+SCOPE+" AND r.id=?",args.toArray());
        if (rows.isEmpty()) throw new ApiException("RACE_NOT_FOUND","比赛不存在、已删除或无权访问，请联系管理员核对场次及查看权限",HttpStatus.NOT_FOUND);
        var row=rows.getFirst(); decode(row); return row;
    }
    private void decode(Map<String,Object> row) {
        try {
            var state=mapper.readValue((String)row.get("state"),RaceState.class);
            // 已保存的旧彩排继续沿用原进度，以当前台阶版重放。
            if ("MOUNTAIN".equals(state.screenPresentation) || "CLASSIC".equals(state.screenPresentation))
                state.screenPresentation="STEPS";
            row.put("state",state);
        }
        catch (java.io.IOException e) { throw new IllegalStateException("比赛快照格式异常",e); }
        boolean write=directory.actor().getAuthorities().stream().anyMatch(a->a.getAuthority().equals("race:manage"));
        row.put("canManage",write&&(directory.admin() || row.get("createdBy").equals(directory.actor().employeeId()) || directory.canManage()&&row.get("departmentId").equals(directory.actor().departmentId())));
        if (row.get("projectId")!=null && Boolean.TRUE.equals(row.get("canManage"))) row.put("canManage",Boolean.TRUE.equals(projects.detail((UUID)row.get("projectId")).get("canManage")));
        // 未发布奖项仅供有场次管理权的裁判复核，播放器仍以持久化 AWARDS 阶段为开播信号。
        if (Boolean.TRUE.equals(row.get("canManage"))) {
            var preview=RaceRules.previewAwards((RaceState)row.get("state"));
            if (preview!=null) row.put("awardPreview",preview);
        }
        row.put("canManageViewers",directory.admin()&&Boolean.TRUE.equals(row.get("canManage")));
    }
    private List<Map<String,Object>> assignedViewers(UUID id) {
        return jdbc.queryForList("SELECT e.id,e.display_name AS \"displayName\",d.name AS \"departmentName\" FROM race_viewer v JOIN iam_employee e ON e.id=v.employee_id JOIN iam_department d ON d.id=e.department_id WHERE v.race_id=? ORDER BY e.display_name,e.id",id);
    }
    // 候选检查与读取范围保持一致；角色权限和项目成员资格实时读取，不能把点名授权当作项目入组。
    private List<Map<String,Object>> eligibleViewers(UUID project) {
        return jdbc.queryForList("""
            SELECT e.id,e.display_name AS "displayName",d.name AS "departmentName",true AS available
            FROM iam_employee e JOIN iam_department d ON d.id=e.department_id
            WHERE e.status='ACTIVE' AND d.status='ACTIVE' AND EXISTS
              (SELECT 1 FROM iam_employee_role er JOIN iam_role r ON r.id=er.role_id AND r.status='ACTIVE'
                JOIN iam_role_permission rp ON rp.role_id=r.id JOIN iam_permission p ON p.id=rp.permission_id
                WHERE er.employee_id=e.id AND p.code='race:read')
            AND (?::uuid IS NULL OR (EXISTS
              (SELECT 1 FROM iam_employee_role er JOIN iam_role r ON r.id=er.role_id AND r.status='ACTIVE'
                JOIN iam_role_permission rp ON rp.role_id=r.id JOIN iam_permission p ON p.id=rp.permission_id
                WHERE er.employee_id=e.id AND p.code='project:read') AND EXISTS
              (SELECT 1 FROM project_record p WHERE p.id=? AND p.deleted_at IS NULL AND
                (p.manager_id=e.id OR EXISTS (SELECT 1 FROM project_membership m WHERE m.project_id=p.id AND m.employee_id=e.id AND m.left_at IS NULL)
                 OR EXISTS (SELECT 1 FROM iam_employee_role er JOIN iam_role r ON r.id=er.role_id AND r.status='ACTIVE'
                   WHERE er.employee_id=e.id AND (r.code='SYSTEM_ADMIN' OR (r.code='DEPARTMENT_MANAGER' AND p.department_id=e.department_id)))))))
            ORDER BY e.display_name,e.id
            """,project,project);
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
