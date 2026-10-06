package com.runshang.ops.project;

import static com.runshang.ops.project.TemplateCatalogService.*;
import com.runshang.ops.identity.management.ProjectDirectory;
import jakarta.validation.constraints.*;
import java.time.OffsetDateTime;
import java.time.Duration;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 线上记录只匹配当前活动手机号；姓名和企业仅给人工辅助，未匹配记录不进入出勤统计。 */
@Service
@Transactional
@PreAuthorize("hasAuthority('project:read')")
public class OnlineParticipationService {
    public record Input(@NotBlank @Size(max=100) String name,@NotNull @Pattern(regexp="[+0-9 -]{0,40}") String phone,
            @NotNull @Size(max=160) String enterpriseName,@NotNull @Size(max=160) String meetingAccount,
            @NotNull OffsetDateTime enteredAt,@NotNull OffsetDateTime leftAt,@Min(0) @Max(100000) int minutes,
            @NotBlank @Size(max=1000) String reason) {}
    public record Match(@NotNull UUID rosterId,@NotNull @PositiveOrZero Long revision,@NotBlank @Size(max=1000) String reason) {}
    private final JdbcTemplate jdbc; private final ModuleAccess access; private final ProjectDirectory directory; private final ProjectAudit audit;
    public OnlineParticipationService(JdbcTemplate jdbc,ModuleAccess access,ProjectDirectory directory,ProjectAudit audit) { this.jdbc=jdbc; this.access=access; this.directory=directory; this.audit=audit; }
    @Transactional(readOnly=true)
    public Map<String,Object> list(UUID project,UUID activity,int page) {
        access.read(project,"attendance"); access.activity(project,activity); if (page<0 || page>100000) fail("INVALID_PAGE","页码无效");
        return Map.of("items",jdbc.queryForList("SELECT o.*,r.name AS matched_name,r.status AS roster_status FROM online_participation o LEFT JOIN activity_roster r ON r.id=o.roster_id WHERE o.project_id=? AND o.activity_id=? ORDER BY o.created_at,o.id LIMIT 25 OFFSET ?",project,activity,page*25),
                "total",count("SELECT count(*) FROM online_participation WHERE project_id=? AND activity_id=?",project,activity),"page",page,
                "matchedFormal",count("SELECT count(DISTINCT o.roster_id) FROM online_participation o JOIN activity_roster r ON r.id=o.roster_id WHERE o.project_id=? AND o.activity_id=? AND r.status='FORMAL'",project,activity));
    }
    public UUID create(UUID project,UUID activity,Input input) {
        access.write(project,"attendance"); access.activeActivity(project,activity);
        if (!Set.of("ONLINE","HYBRID").contains(access.activity(project,activity).get("kind"))) fail("ONLINE_ACTIVITY_TYPE","仅线上或混合活动接受参会记录");
        if (input.leftAt().isBefore(input.enteredAt()) || input.minutes()>Duration.between(input.enteredAt(),input.leftAt()).toMinutes()+1) fail("ONLINE_DURATION","离开时间或观看时长与进入时间不一致");
        String phone=input.phone().replace(" ","").replace("-",""); UUID matched=null;
        if (!phone.isBlank()) { var matches=jdbc.queryForList("SELECT id FROM activity_roster WHERE project_id=? AND activity_id=? AND phone=?",project,activity,phone); if (matches.size()==1) matched=(UUID)matches.getFirst().get("id"); }
        UUID id=UUID.randomUUID(); jdbc.update("INSERT INTO online_participation(id,project_id,activity_id,name,phone,enterprise_name,meeting_account,entered_at,left_at,minutes,roster_id,actor_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",id,project,activity,input.name().trim(),phone,input.enterpriseName().trim(),input.meetingAccount().trim(),input.enteredAt(),input.leftAt(),input.minutes(),matched,directory.actor().employeeId());
        audit.record("ONLINE_RECORD_CREATE","online_participation",id,project,input.reason(),null,Map.of("activityId",activity,"matched",matched!=null)); return id;
    }
    public void match(UUID project,UUID activity,UUID id,Match input) {
        access.write(project,"attendance"); access.activeActivity(project,activity);
        var rows=jdbc.queryForList("SELECT id,roster_id,revision FROM online_participation WHERE project_id=? AND activity_id=? AND id=?",project,activity,id);
        if (rows.isEmpty()) fail("ONLINE_NOT_FOUND","参会记录不存在"); var before=rows.getFirst(); revision(before,input.revision());
        if (count("SELECT count(*) FROM activity_roster WHERE project_id=? AND activity_id=? AND id=?",project,activity,input.rosterId())!=1) fail("ONLINE_MATCH_SCOPE","只能关联当前活动名单人员");
        jdbc.update("UPDATE online_participation SET roster_id=?,revision=revision+1 WHERE id=?",input.rosterId(),id);
        audit.record("ONLINE_MANUAL_MATCH","online_participation",id,project,input.reason(),before,Map.of("rosterId",input.rosterId()));
    }
    private long count(String sql,Object... args) { return Objects.requireNonNull(jdbc.queryForObject(sql,Long.class,args)); }
}
