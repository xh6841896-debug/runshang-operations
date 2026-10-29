package com.runshang.ops.workspace;

import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.identity.management.IdentityAudit;
import com.runshang.ops.identity.management.ProjectDirectory;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 个人日历只允许会话本人访问；项目日程继续由原项目权限接口读取，不能在这里修改。 */
@Service
@Transactional
@PreAuthorize("hasAuthority('workspace:view')")
public class CalendarEventService {
    public record Input(@NotBlank @Size(max=160) String title, @NotNull LocalDate startDate,
                        @NotNull LocalDate endDate, @NotBlank String color, @PositiveOrZero long revision) {}
    public record View(UUID id, String title, LocalDate startDate, LocalDate endDate, String color, long revision) {}
    public record Page(List<View> items, boolean hasMore) {}
    private static final RowMapper<View> ROW=(rs,number)->new View(rs.getObject("id",UUID.class),rs.getString("title"),
            rs.getObject("start_date",LocalDate.class),rs.getObject("end_date",LocalDate.class),rs.getString("color"),rs.getLong("revision"));
    private final JdbcTemplate jdbc;
    private final ProjectDirectory directory;
    private final IdentityAudit audit;
    public CalendarEventService(JdbcTemplate jdbc, ProjectDirectory directory, IdentityAudit audit) {
        this.jdbc=jdbc;this.directory=directory;this.audit=audit;
    }

    /** 一次最多查询两个月；事件跨日包含在区间内，达到显示上限明确返回截断标识。 */
    @Transactional(readOnly=true)
    public Page list(LocalDate from,LocalDate to) {
        if(to.isBefore(from)||ChronoUnit.DAYS.between(from,to)>62)
            throw new ApiException("CALENDAR_RANGE_INVALID","日历查询范围最多为 62 天",HttpStatus.BAD_REQUEST);
        var rows=jdbc.query("SELECT * FROM employee_calendar_event WHERE employee_id=? AND start_date<=? AND end_date>=? ORDER BY start_date,id LIMIT 501",
                ROW,directory.actor().employeeId(),to,from);
        return new Page(rows.stream().limit(500).toList(),rows.size()>500);
    }

    public View save(UUID id,Input input) {
        directory.lockForProjectWrite();
        if(input.endDate().isBefore(input.startDate())||!Set.of("primary","success","warning","danger").contains(input.color()))
            throw new ApiException("CALENDAR_EVENT_INVALID","请检查日程日期和事件颜色",HttpStatus.BAD_REQUEST);
        View before=null;
        if(id==null) {
            id=UUID.randomUUID();
            jdbc.update("INSERT INTO employee_calendar_event(id,employee_id,title,start_date,end_date,color) VALUES (?,?,?,?,?,?)",
                    id,directory.actor().employeeId(),input.title().trim(),input.startDate(),input.endDate(),input.color());
        } else {
            before=require(id);
            int changed=jdbc.update("UPDATE employee_calendar_event SET title=?,start_date=?,end_date=?,color=?,revision=revision+1,updated_at=now() WHERE id=? AND employee_id=? AND revision=?",
                    input.title().trim(),input.startDate(),input.endDate(),input.color(),id,directory.actor().employeeId(),input.revision());
            if(changed!=1) conflict();
        }
        var after=require(id);
        audit.record(before==null?"CALENDAR_EVENT_CREATE":"CALENDAR_EVENT_UPDATE","calendar_event",id,"",snapshot(before),snapshot(after));
        return after;
    }

    public void delete(UUID id,long revision) {
        directory.lockForProjectWrite();
        var before=require(id);
        if(jdbc.update("DELETE FROM employee_calendar_event WHERE id=? AND employee_id=? AND revision=?",id,directory.actor().employeeId(),revision)!=1)conflict();
        audit.record("CALENDAR_EVENT_DELETE","calendar_event",id,"",snapshot(before),null);
    }
    private View require(UUID id) {
        var rows=jdbc.query("SELECT * FROM employee_calendar_event WHERE id=? AND employee_id=?",ROW,id,directory.actor().employeeId());
        if(rows.isEmpty())throw new ApiException("CALENDAR_EVENT_NOT_FOUND","日程事件不存在或无权访问",HttpStatus.NOT_FOUND);
        return rows.getFirst();
    }
    /** 审计与业务同事务提交，只记录日期、颜色及修订号，不把个人事件标题扩散到组织审计正文。 */
    private Object snapshot(View value) {
        return value==null?null:Map.of("startDate",value.startDate().toString(),"endDate",value.endDate().toString(),"color",value.color(),"revision",value.revision());
    }
    private void conflict() { throw new ApiException("CALENDAR_EVENT_CONFLICT","日程已被其他窗口更新，请重新打开事件后修改",HttpStatus.CONFLICT); }
}
