package com.runshang.ops.project;

import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.identity.management.ProjectDirectory;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.sql.Timestamp;
import java.time.*;
import java.time.format.DateTimeFormatter;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import static com.runshang.ops.project.ActivityWordTemplate.Block;

/** 导出仅读取本场活动及已绑定资源的业务字段，排除人员名单、联系方式和会议访问链接。 */
@Service
@Transactional
@PreAuthorize("hasAuthority('project:read')")
public class ActivityDocumentService {
    public enum Kind { PLAN, AGENDA, EVALUATION }
    public record Options(@Size(max=3500) String background, @Size(max=2000) String audience,
            @Size(max=3500) String notes, @Size(max=150) List<@NotBlank @Size(max=200) String> courses,
            @Size(max=32) List<@NotBlank @Size(max=70) String> choices,
            @Size(max=160) String firstTitle, @Size(max=120) String firstOptions,
            @Size(max=160) String contentPrompt, @Size(max=160) String teacherPrompt,
            @Size(max=160) String questionTitle, @Size(max=160) String suggestionTitle) {}

    private static final ZoneId ZONE = ZoneId.of("Asia/Shanghai");
    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("uuuu年M月d日");
    private static final DateTimeFormatter DATE_WITH_DAY = DateTimeFormatter.ofPattern("uuuu年M月d日（EEEE）", Locale.SIMPLIFIED_CHINESE);
    private static final DateTimeFormatter CLOCK = DateTimeFormatter.ofPattern("HH:mm");
    private static final Map<String,String> ROLES = Map.of("HOST","主办单位","COORGANIZER","协办单位","SUPPORT","支持单位","ORGANIZER","承办单位");

    private final JdbcTemplate jdbc;
    private final ModuleAccess access;
    private final ProjectService projects;
    private final ProjectDirectory directory;
    private final ProjectAudit audit;

    public ActivityDocumentService(JdbcTemplate jdbc, ModuleAccess access, ProjectService projects, ProjectDirectory directory, ProjectAudit audit) {
        this.jdbc=jdbc; this.access=access; this.projects=projects; this.directory=directory; this.audit=audit;
    }

    public byte[] download(UUID project, UUID activity, Kind kind, Options options) {
        // 与现有项目导出一致，事务内确认授权和归属，并记录文档类型；不记录导出正文。
        directory.lockForProjectWrite();
        jdbc.queryForList("SELECT id FROM project_record WHERE id=? FOR UPDATE",project);
        var projectRow=access.read(project,"activities");
        projects.requireAction(project,"project:export",false);
        if (kind==Kind.EVALUATION) access.read(project,"evaluation");
        var event=access.activity(project,activity);
        var agenda=jdbc.queryForList("""
            SELECT g.name,g.kind,g.starts_at,g.ends_at,g.description,g.lecturer_id,
                u.snapshot->>'name' AS speaker,u.snapshot->'profile'->>'organization' AS organization,
                u.snapshot->'profile'->>'position' AS position
            FROM activity_agenda g LEFT JOIN project_resource_usage u
              ON u.project_id=g.project_id AND u.subject_id=g.id AND u.subject_kind='AGENDA_LECTURER'
            WHERE g.project_id=? AND g.activity_id=? AND NOT g.cancelled
            ORDER BY g.starts_at,g.sort_order,g.id
            """,project,activity);
        var start=local(event,"starts_at");
        var end=local(event,"ends_at");
        String activityName=text(event,"name"), projectName=text(projectRow,"name");
        String dates=DATE.format(start)+(start.toLocalDate().equals(end.toLocalDate())?"":"—"+DATE.format(end));
        var values=new HashMap<String,Object>();
        values.put("activity", activityName);
        values.put("dateLine", "("+dates+")");
        values.put("dateLabel", "时间："+dates);
        values.put("agenda", sessions(agenda,!start.toLocalDate().equals(end.toLocalDate())));
        if (kind==Kind.AGENDA) {
            if (agenda.isEmpty()) throw new ApiException("AGENDA_EMPTY","请先保存至少一项有效议程",HttpStatus.BAD_REQUEST);
            String region=text(event,"region");
            values.put("region",lines(region.isBlank()?"":"（"+region+"）"));
        } else if (kind==Kind.PLAN) {
            plan(project,activity,projectRow,event,options,values,projectName,activityName,start,end,!agenda.isEmpty());
        } else {
            evaluation(values,options,agenda,projectName.isBlank()?activityName:projectName);
        }
        byte[] result=ActivityWordTemplate.fill(kind.name().toLowerCase(Locale.ROOT),values);
        audit.record("PROJECT_EXPORT","project_activity",activity,project,"导出活动 Word 文档",null,Map.of("kind",kind.name()));
        return result;
    }

    private void plan(UUID project, UUID activity, Map<String,Object> projectRow, Map<String,Object> event,
            Options options, Map<String,Object> values, String projectName, String activityName,
            ZonedDateTime start, ZonedDateTime end, boolean hasAgenda) {
        String location=jdbc.query("""
            SELECT snapshot->>'name' AS name,snapshot->'profile'->>'address' AS address
            FROM project_resource_usage WHERE project_id=? AND subject_id=? AND subject_kind='ACTIVITY_VENUE'
            """, (rs,n)->joinDistinct("，",textOrBlank(rs.getString("name")),textOrBlank(rs.getString("address"))),project,activity)
            .stream().findFirst().orElse("");
        String details=text(event,"venue_details");
        location=joinDistinct("，",location,details);
        if (location.isBlank()) location="ONLINE".equals(event.get("delivery_mode"))?"线上":text(event,"region");
        var partners=jdbc.queryForList("""
            SELECT a.role,a.duties,u.snapshot->>'name' AS name
            FROM activity_partner a JOIN project_resource_usage u
              ON u.project_id=a.project_id AND u.subject_id=a.id AND u.subject_kind='ACTIVITY_PARTNER'
            WHERE a.project_id=? AND a.activity_id=?
            ORDER BY CASE a.role WHEN 'HOST' THEN 1 WHEN 'COORGANIZER' THEN 2 WHEN 'SUPPORT' THEN 3 ELSE 4 END,a.id
            """,project,activity);
        var units=new LinkedHashMap<String,List<String>>();
        var remarks=new ArrayList<String>();
        for (var partner:partners) {
            String role=ROLES.get(text(partner,"role")), name=text(partner,"name"), duty=text(partner,"duties");
            if (role!=null && !name.isBlank()) units.computeIfAbsent(role, ignored->new ArrayList<>()).add(name);
            if (!duty.isBlank()) remarks.add(name+"："+duty);
        }
        var unitLines=units.entrySet().stream().map(entry->entry.getKey()+"："+String.join("、",entry.getValue())).toList();
        String notes=options==null?text(event,"logistics"):textOrBlank(options.notes());
        notes.lines().map(String::strip).filter(line->!line.isBlank()).forEach(remarks::add);
        String audience=options==null?text(projectRow,"targetAudience"):textOrBlank(options.audience());
        values.put("projectTitle",lines(projectName.equals(activityName)?"":projectName));
        values.put("dateRange",DATE_WITH_DAY.format(start)+" "+CLOCK.format(start)+"—"+
                (start.toLocalDate().equals(end.toLocalDate())?"":DATE_WITH_DAY.format(end)+" ")+CLOCK.format(end));
        values.put("background",lines(options==null?text(projectRow,"objective"):textOrBlank(options.background())));
        int index=1;
        if (!location.isBlank()) values.put("venue",one(Map.of("heading",number(++index)+"、活动地点","line",location)));
        if (!unitLines.isEmpty()) values.put("organizations",one(Map.of("heading",number(++index)+"、组织单位","units",lines(unitLines))));
        if (!audience.isBlank()) values.put("audience",one(Map.of("heading",number(++index)+"、活动对象","line",audience)));
        if (hasAgenda) {
            values.put("arrangement",one(Map.of("heading",number(++index)+"、活动议程")));
            values.put("schedule",one(Map.of()));
        }
        if (!remarks.isEmpty()) values.put("notes",one(Map.of("heading",number(++index)+"、有关事项","remarks",lines(remarks))));
    }

    private Block sessions(List<Map<String,Object>> agenda, boolean multiDay) {
        var rows=new ArrayList<Map<String,Object>>();
        for (var item:agenda) {
            var start=local(item,"starts_at"); var end=local(item,"ends_at");
            String time=(multiDay?DateTimeFormatter.ofPattern("M月d日 ").format(start):"")+CLOCK.format(start)+"—"+
                (start.toLocalDate().equals(end.toLocalDate())?"":DateTimeFormatter.ofPattern("M月d日 ").format(end))+CLOCK.format(end);
            String title=text(item,"name");
            String speaker=joinDistinct(" ",text(item,"speaker"),text(item,"organization"));
            rows.add(Map.of("time",time,"session",title,"timeTitle",time+" "+title,
                "numberedSession","（"+number(rows.size()+1)+"）"+title,"speaker",speaker,
                "speakers",lines(speaker.isBlank()?"":"—— "+speaker),"positions",lines(text(item,"position")),
                "details",lines(text(item,"description"))));
        }
        return new Block(rows);
    }

    private void evaluation(Map<String,Object> values, Options options, List<Map<String,Object>> agenda, String projectName) {
        var courses=options!=null && options.courses()!=null?options.courses():agenda.stream()
                .filter(item->Set.of("COURSE","POLICY").contains(text(item,"kind"))
                    || item.get("lecturer_id")!=null && !Set.of("CHECKIN","SPEECH","INTERACTION").contains(text(item,"kind")))
                .map(item->text(item,"name")).toList();
        var rows=new ArrayList<Map<String,Object>>();
        for (String course:courses) rows.add(Map.of("line","（"+(rows.size()+1)+"）"+course.strip()));
        int index=1;
        if (!rows.isEmpty()) values.put("courseSection",one(Map.of("heading",(++index)+".您对本次课程的评价：","courses",new Block(rows))));
        values.put("header",projectName);
        values.put("firstTitle",(++index)+"."+fallback(options==null?null:options.firstTitle(),"您是否首次参加同类活动？"));
        values.put("firstOptions",fallback(options==null?null:options.firstOptions(),"☐ 首次参加   ☐ 参加过类似活动"));
        if (options!=null && options.choices()!=null && !options.choices().isEmpty()) {
            values.put("interest",one(Map.of("heading",(++index)+".您对今后开展哪些主题感兴趣（可多选）",
                    "choices",lines(choiceLines(options.choices())))));
        }
        values.put("contentPrompt",fallback(options==null?null:options.contentPrompt(),"请您对课程内容进行评价（1-10分）：")+"______");
        values.put("teacherPrompt",fallback(options==null?null:options.teacherPrompt(),"请您对授课老师进行评价（1-10分）：")+"______");
        values.put("questionTitle",(++index)+"."+fallback(options==null?null:options.questionTitle(),"您对本次授课内容是否有疑问，如有请详细填写"));
        values.put("suggestionTitle",(++index)+"."+fallback(options==null?null:options.suggestionTitle(),"您对今后的活动还有哪些意见和建议？"));
    }

    /** 短选项延续纸质模板的并排排列，长选项单独换行。 */
    private static List<String> choiceLines(List<String> choices) {
        var rows=new ArrayList<String>();
        var columns=new ArrayList<String>();
        for (String choice:choices) {
            String item=choice.strip();
            if (item.length()>12) {
                if (!columns.isEmpty()) rows.add(String.join("        ",columns));
                columns.clear();
                rows.add("□ "+item);
            } else {
                columns.add("□ "+item);
                if (columns.size()==3) {
                    rows.add(String.join("        ",columns));
                    columns.clear();
                }
            }
        }
        if (!columns.isEmpty()) rows.add(String.join("        ",columns));
        return rows;
    }

    private static String number(int index) {
        String[] numbers={"","一","二","三","四","五","六","七","八","九","十"};
        return index<=10?numbers[index]:index<20?"十"+numbers[index-10]:Integer.toString(index);
    }

    private static String fallback(String value,String defaults) { return value==null || value.isBlank()?defaults:value.strip(); }
    private static String text(Map<String,Object> row,String key) { return Objects.toString(row.get(key),"").strip(); }
    private static String textOrBlank(String value) { return value==null?"":value.strip(); }
    private static ZonedDateTime local(Map<String,Object> row,String key) { return ((Timestamp)row.get(key)).toInstant().atZone(ZONE); }
    private static String joinDistinct(String delimiter,String... values) {
        return String.join(delimiter,Arrays.stream(values).filter(value->!value.isBlank()).distinct().toList());
    }
    private static Block one(Map<String,Object> values) { return new Block(List.of(values)); }
    private static Block lines(String value) { return lines(value.lines().map(String::strip).filter(line->!line.isBlank()).toList()); }
    private static Block lines(List<String> values) { return new Block(values.stream().map(line->Map.<String,Object>of("line",line)).toList()); }
}
