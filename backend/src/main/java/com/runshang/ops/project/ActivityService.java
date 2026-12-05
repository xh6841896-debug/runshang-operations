package com.runshang.ops.project;

import static com.runshang.ops.project.TemplateCatalogService.*;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.identity.management.ProjectDirectory;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 活动安排先取全局排他锁再取项目锁，保证跨项目讲师冲突检查；普通项目写入可并行。 */
@Service
@Transactional
@PreAuthorize("hasAuthority('project:read')")
public class ActivityService {
    private final JdbcTemplate jdbc; private final ModuleAccess access; private final ResourceService resources;
    private final ProjectAudit audit; private final ProjectDirectory directory; private final ObjectMapper mapper;
    public ActivityService(JdbcTemplate jdbc,ModuleAccess access,ResourceService resources,ProjectAudit audit,ProjectDirectory directory,ObjectMapper mapper) {
        this.jdbc=jdbc; this.access=access; this.resources=resources; this.audit=audit; this.directory=directory; this.mapper=mapper;
    }
    @Transactional(readOnly=true)
    public List<Map<String,Object>> list(UUID project) { access.read(project,"activities"); return jdbc.queryForList("SELECT * FROM project_activity WHERE project_id=? ORDER BY starts_at,id LIMIT 1000",project); }
    @Transactional(readOnly=true)
    public Map<String,Object> detail(UUID project,UUID activity) {
        access.read(project,"activities"); var row=access.activity(project,activity);
        row.put("agenda",jdbc.queryForList("SELECT * FROM activity_agenda WHERE project_id=? AND activity_id=? ORDER BY sort_order,starts_at,id",project,activity));
        row.put("materials",jdbc.queryForList("SELECT id,agenda_id,name,status,revision,agenda_material_kind FROM project_material WHERE project_id=? AND activity_id=? AND agenda_id IS NOT NULL AND agenda_material_kind IS DISTINCT FROM 'EVIDENCE' ORDER BY name,id",project,activity));
        row.put("resources",jdbc.queryForList("SELECT subject_kind,subject_id,snapshot::text AS snapshot,internal_review FROM project_resource_usage WHERE project_id=? AND (subject_id=? OR subject_id IN (SELECT id FROM activity_agenda WHERE project_id=? AND activity_id=?))",project,activity,project,activity)); return row;
    }
    public UUID save(UUID project,UUID id,ActivityRequests.Activity input) {
        directory.lockForWrite(); access.write(project,"activities"); Map<String,Object> before=id==null?null:access.activity(project,id);
        if (before!=null) { revision(before,input.revision()); access.activeActivity(project,id); }
        // 跨字段日期校验返回具体责任字段，前端无需解析组合错误文案或把员工送回表单顶部。
        if (!input.endsAt().isAfter(input.startsAt())) throw new ApiException("ACTIVITY_DATES","活动结束须晚于开始",HttpStatus.BAD_REQUEST,Map.of("endsAt","结束时间须晚于开始时间"));
        if (input.rosterDeadline()!=null && input.rosterDeadline().isAfter(input.startsAt())) throw new ApiException("ACTIVITY_DATES","名单截止不能晚于活动开始",HttpStatus.BAD_REQUEST,Map.of("rosterDeadline","名单截止不能晚于活动开始"));
        if (!input.meetingUrl().isBlank()) {
            try { var uri=java.net.URI.create(input.meetingUrl()); if (!"https".equals(uri.getScheme()) || uri.getHost()==null || uri.getUserInfo()!=null) throw new ApiException("MEETING_URL","会议链接须为不含账号密码的 HTTPS 地址",HttpStatus.BAD_REQUEST,Map.of("meetingUrl","会议链接须为不含账号密码的 HTTPS 地址")); }
            catch (IllegalArgumentException e) { throw new ApiException("MEETING_URL","会议链接无效",HttpStatus.BAD_REQUEST,Map.of("meetingUrl","会议链接无效")); }
        }
        if (before!=null && input.capacity()!=null && count("SELECT count(*) FROM activity_roster WHERE project_id=? AND activity_id=? AND status='FORMAL'",project,id)>input.capacity()) throw new ApiException("CAPACITY_TOO_SMALL","容量不能小于现有正式名单人数",HttpStatus.BAD_REQUEST,Map.of("capacity","容量不能小于现有正式名单人数"));
        if (before!=null && count("SELECT count(*) FROM activity_agenda WHERE project_id=? AND activity_id=? AND NOT cancelled AND (starts_at<? OR ends_at>?)",project,id,input.startsAt(),input.endsAt())>0) fail("AGENDA_OUTSIDE_ACTIVITY","活动新时间必须覆盖已有议程");
        if (id==null) {
            if (count("SELECT count(*) FROM project_activity WHERE project_id=?",project)>=1000) fail("ACTIVITY_LIMIT","单项目最多 1000 个活动");
            id=UUID.randomUUID(); jdbc.update("""
                INSERT INTO project_activity(id,project_id,name,kind,starts_at,ends_at,region,capacity,roster_deadline,venue_id,venue_details,logistics,meeting_url,delivery_mode)
                VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)
                """,id,project,input.name().trim(),input.kind(),input.startsAt(),input.endsAt(),input.region().trim(),input.capacity(),input.rosterDeadline(),input.venueId(),input.venueDetails().trim(),input.logistics().trim(),input.meetingUrl().trim(),input.deliveryMode());
        } else jdbc.update("""
            UPDATE project_activity SET name=?,kind=?,starts_at=?,ends_at=?,region=?,capacity=?,roster_deadline=?,venue_id=?,venue_details=?,logistics=?,meeting_url=?,delivery_mode=?,revision=revision+1 WHERE project_id=? AND id=?
            """,input.name().trim(),input.kind(),input.startsAt(),input.endsAt(),input.region().trim(),input.capacity(),input.rosterDeadline(),input.venueId(),input.venueDetails().trim(),input.logistics().trim(),input.meetingUrl().trim(),input.deliveryMode(),project,id);
        resources.use(project,input.venueId(),ResourceService.Kind.VENUE,"ACTIVITY_VENUE",id);
        audit.record("ACTIVITY_SAVE","project_activity",id,project,input.reason(),before,access.activity(project,id)); return id;
    }
    public void state(UUID project,UUID id,ActivityRequests.State input) {
        directory.lockForWrite(); access.write(project,"activities"); var before=access.activity(project,id); revision(before,input.revision());
        if (!Set.of("PLANNED","COMPLETED","CANCELLED").contains(input.status()) || input.status().equals(before.get("status"))) fail("ACTIVITY_STATE","活动状态无效或未变化");
        if (!"PLANNED".equals(before.get("status")) && !"PLANNED".equals(input.status())) fail("ACTIVITY_STATE","终态活动须先重新开启");
        jdbc.update("UPDATE project_activity SET status=?,result=?,revision=revision+1 WHERE project_id=? AND id=?",input.status(),input.result().trim(),project,id);
        audit.record("ACTIVITY_STATE","project_activity",id,project,input.reason(),before,access.activity(project,id));
    }
    /** 复制计划时重新生成业务标识；报名页只成为草稿，原活动的发布凭证及人员记录不转移。 */
    public UUID copy(UUID project,UUID source,ActivityRequests.Activity input,boolean keepLecturers,UUID copyRequestId) {
        directory.lockForWrite(); access.write(project,"activities"); var original=access.activity(project,source);
        UUID actor=directory.actor().employeeId();
        String fingerprint=null;
        if (copyRequestId!=null) {
            fingerprint=copyFingerprint(input,keepLecturers);
            // 授权后在既有排期锁内读取回执；同一次提交并发重试也只会创建一个副本。
            var receipts=jdbc.queryForList("""
                SELECT target_activity_id,request_sha256 FROM activity_copy_receipt
                WHERE project_id=? AND source_activity_id=? AND actor_id=? AND request_id=?
                """,project,source,actor,copyRequestId);
            if (!receipts.isEmpty()) {
                var receipt=receipts.getFirst();
                if (!fingerprint.equals(receipt.get("request_sha256")))
                    throw new ApiException("ACTIVITY_COPY_REQUEST_CHANGED","本次复制已经完成。请先查看活动列表，如需再复制一次，请重新打开复制表单。",HttpStatus.CONFLICT);
                return (UUID)receipt.get("target_activity_id");
            }
        }
        UUID target=save(project,null,input);
        java.time.Instant originalStart=((java.sql.Timestamp)original.get("starts_at")).toInstant();
        var shift=java.time.Duration.between(originalStart,input.startsAt().toInstant());
        Map<UUID,UUID> agendas=new LinkedHashMap<>();
        for (var row:jdbc.queryForList("SELECT * FROM activity_agenda WHERE project_id=? AND activity_id=? AND NOT cancelled ORDER BY sort_order,id",project,source)) {
            var start=((java.sql.Timestamp)row.get("starts_at")).toInstant().plus(shift).atOffset(java.time.ZoneOffset.UTC);
            var end=((java.sql.Timestamp)row.get("ends_at")).toInstant().plus(shift).atOffset(java.time.ZoneOffset.UTC);
            UUID next=agenda(project,target,null,new ActivityRequests.Agenda((String)row.get("name"),(String)row.get("kind"),((Number)row.get("sort_order")).intValue(),start,end,keepLecturers?(UUID)row.get("lecturer_id"):null,(String)row.get("description"),0L,false,input.reason()));
            agendas.put((UUID)row.get("id"),next);
        }
        for (var row:jdbc.queryForList("SELECT * FROM activity_partner WHERE project_id=? AND activity_id=?",project,source)) {
            UUID id=UUID.randomUUID(); jdbc.update("INSERT INTO activity_partner(id,project_id,activity_id,resource_id,role,duties,source) VALUES (?,?,?,?,?,?,?)",id,project,target,row.get("resource_id"),row.get("role"),row.get("duties"),row.get("source"));
            resources.use(project,(UUID)row.get("resource_id"),ResourceService.Kind.PARTNER,"ACTIVITY_PARTNER",id);
        }
        copyRequirements(project,source,target,agendas,originalStart,input.startsAt().toInstant(),keepLecturers);
        // 草稿和布局均按值复制；后续编辑新活动不会改动来源。换场地时不能沿用旧场地的尺寸和座位。
        jdbc.update("""
            INSERT INTO activity_registration_page(activity_id,project_id,draft,updated_by)
            SELECT ?,project_id,draft,? FROM activity_registration_page WHERE project_id=? AND activity_id=?
            """,target,actor,project,source);
        if (input.venueId()!=null && input.venueId().equals(original.get("venue_id"))) jdbc.update("""
            INSERT INTO activity_venue_layout(activity_id,project_id,venue_id,document,updated_by)
            SELECT ?,project_id,venue_id,document,? FROM activity_venue_layout WHERE project_id=? AND activity_id=? AND venue_id=?
            """,target,actor,project,source,input.venueId());
        audit.record("ACTIVITY_COPY","project_activity",target,project,input.reason(),Map.of("sourceId",source),Map.of("activityId",target));
        if (copyRequestId!=null) jdbc.update("""
            INSERT INTO activity_copy_receipt(project_id,source_activity_id,actor_id,request_id,target_activity_id,request_sha256)
            VALUES (?,?,?,?,?,?)
            """,project,source,actor,copyRequestId,target,fingerprint);
        return target;
    }
    /** 回执只保存请求摘要，避免重复存储会议地址、后勤等业务资料。 */
    private String copyFingerprint(ActivityRequests.Activity input,boolean keepLecturers) {
        try {
            byte[] payload=mapper.writeValueAsBytes(List.of(keepLecturers,input));
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(payload));
        } catch (JsonProcessingException | NoSuchAlgorithmException exception) {
            throw new IllegalStateException("无法生成活动复制请求摘要",exception);
        }
    }
    /** 复制清单要求并平移本地日期，清空完成/豁免/最终文件状态，避免把旧活动证据冒作新活动结果。 */
    private void copyRequirements(UUID project,UUID source,UUID target,Map<UUID,UUID> agendas,
            java.time.Instant previousStart,java.time.Instant nextStart,boolean keepLecturers) {
        var zone=java.time.ZoneId.of("Asia/Shanghai");
        long days=java.time.temporal.ChronoUnit.DAYS.between(previousStart.atZone(zone).toLocalDate(),nextStart.atZone(zone).toLocalDate());
        long existing=Objects.requireNonNull(jdbc.queryForObject("SELECT count(*) FROM project_material WHERE project_id=?",Long.class,project));
        // 补充归档中的已上传文件和回收记录均属于原活动事实，不计入副本要求。
        long additional=Objects.requireNonNull(jdbc.queryForObject("SELECT count(*) FROM project_material WHERE project_id=? AND activity_id=? AND agenda_id IS NULL AND NOT supplementary AND NOT EXISTS (SELECT 1 FROM material_category c WHERE c.name='讲师聘请依据' AND c.id=project_material.category_id)",Long.class,project,source));
        if (existing+additional>2000) fail("MATERIAL_LIMIT","复制后的材料清单超过项目上限，请先整理材料要求");
        for (var material:jdbc.queryForList("SELECT * FROM project_material WHERE project_id=? AND activity_id=? AND NOT supplementary AND agenda_material_kind IS DISTINCT FROM 'EVIDENCE' AND NOT EXISTS (SELECT 1 FROM material_category c WHERE c.name='讲师聘请依据' AND c.id=project_material.category_id)",project,source)) {
            UUID oldAgenda=(UUID)material.get("agenda_id");
            UUID nextAgenda=oldAgenda==null?null:agendas.get(oldAgenda);
            if (oldAgenda!=null && (nextAgenda==null || !keepLecturers)) continue;
            java.sql.Date due=(java.sql.Date)material.get("due_date");
            var shiftedDue=due==null?null:due.toLocalDate().plusDays(days);
            if (nextAgenda==null) jdbc.update("""
                INSERT INTO project_material(project_id,activity_id,category_id,name,description,required,owner_id,due_date,directory_name)
                VALUES (?,?,?,?,?,?,?,?,?)
                """,project,target,material.get("category_id"),material.get("name"),material.get("description"),material.get("required"),material.get("owner_id"),shiftedDue,material.get("directory_name"));
            else jdbc.update("""
                UPDATE project_material SET category_id=?,name=?,description=?,required=?,owner_id=?,due_date=?,directory_name=?
                WHERE project_id=? AND activity_id=? AND agenda_id=? AND agenda_material_kind=?
                """,material.get("category_id"),material.get("name"),material.get("description"),
                    Boolean.TRUE.equals(material.get("required")),
                    material.get("owner_id"),shiftedDue,material.get("directory_name"),project,target,nextAgenda,material.get("agenda_material_kind"));
        }
    }
    public UUID agenda(UUID project,UUID activity,UUID id,ActivityRequests.Agenda input) { return saveAgenda(project,activity,id,input,false); }
    private UUID saveAgenda(UUID project,UUID activity,UUID id,ActivityRequests.Agenda input,boolean batch) {
        directory.lockForWrite(); access.write(project,"activities"); access.activeActivity(project,activity);
        if (input.lecturerId()!=null) access.read(project,"lecturers");
        if (!input.endsAt().isAfter(input.startsAt()) || count("SELECT count(*) FROM project_activity WHERE project_id=? AND id=? AND starts_at<=? AND ends_at>=?",project,activity,input.startsAt(),input.endsAt())!=1) fail("AGENDA_TIME","议程时间必须位于活动时间内");
        Map<String,Object> before=null;
        if (id!=null) {
            before=agendaRow(project,activity,id); revision(before,input.revision());
            if (Boolean.TRUE.equals(before.get("cancelled"))) fail("AGENDA_CANCELLED","已取消议程保留历史，请新建安排");
            // 无确认、答卷或文件的计划允许纠错；已有业务证据时必须取消旧安排后另建，避免历史改指。
            if (!Objects.equals(before.get("lecturer_id"),input.lecturerId()) && before.get("lecturer_id")!=null) {
                if (before.get("confirmed_at")!=null || count("SELECT count(*) FROM business_audit_log WHERE project_id=? AND resource_id=? AND action='LECTURER_CONFIRM'",project,id.toString())>0 || count("SELECT count(*) FROM material_file_version f JOIN project_material m ON m.id=f.material_id WHERE m.agenda_id=?",id)>0
                    || count("SELECT count(*) FROM evaluation_response r JOIN activity_survey s ON s.id=r.survey_id WHERE s.agenda_id=?",id)>0)
                    fail("LECTURER_HISTORY","安排已有确认、答卷或文件，请取消旧议程并新建安排，保留历史证据");
                if (input.lecturerId()==null) jdbc.update("UPDATE project_material SET status='EXEMPT',exemption_reason=?,exempted_by=?,exempted_at=now(),revision=revision+1 WHERE agenda_id=? AND status='MISSING'",ProjectAudit.optionalReason(input.reason()),directory.actor().employeeId(),id);
            }
        }
        if (input.lecturerId()!=null && !input.conflictAcknowledged() && count("""
            SELECT count(*) FROM activity_agenda g JOIN project_activity a ON a.id=g.activity_id JOIN project_record p ON p.id=g.project_id
            WHERE NOT g.cancelled AND g.lecturer_id=? AND a.status='PLANNED' AND p.status='ACTIVE' AND g.starts_at<? AND g.ends_at>?
                AND (?::uuid IS NULL OR g.id<>?) AND (NOT ? OR g.activity_id<>?)
            """,input.lecturerId(),input.endsAt(),input.startsAt(),id,id,batch,activity)>0) fail("LECTURER_CONFLICT","该讲师在此时段已有安排，请线下核对冲突并明确确认；无权项目详情不会展示");
        if (id==null) { id=UUID.randomUUID(); jdbc.update("INSERT INTO activity_agenda(id,project_id,activity_id,name,kind,sort_order,starts_at,ends_at,lecturer_id,description) VALUES (?,?,?,?,?,?,?,?,?,?)",id,project,activity,input.name().trim(),input.kind(),input.sortOrder(),input.startsAt(),input.endsAt(),input.lecturerId(),input.description().trim()); }
        else jdbc.update("UPDATE activity_agenda SET name=?,kind=?,sort_order=?,starts_at=?,ends_at=?,lecturer_id=?,description=?,revision=revision+1,confirmed_at=NULL,confirmed_by=NULL WHERE project_id=? AND activity_id=? AND id=?",input.name().trim(),input.kind(),input.sortOrder(),input.startsAt(),input.endsAt(),input.lecturerId(),input.description().trim(),project,activity,id);
        resources.use(project,input.lecturerId(),ResourceService.Kind.LECTURER,"AGENDA_LECTURER",id);
        if (input.lecturerId()!=null) {
            // 课件是独立选交项，项目管理者可按实际要求设为必交并指定负责人及期限。
            jdbc.update("""
                INSERT INTO project_material(project_id,activity_id,agenda_id,agenda_material_kind,name,required,directory_name,category_id)
                VALUES (?,?,?,'COURSEWARE',?,false,'讲师课件',(SELECT id FROM material_category WHERE name='过程记录'))
                ON CONFLICT(agenda_id,agenda_material_kind) WHERE agenda_id IS NOT NULL DO NOTHING
                """,project,activity,id,"课件："+input.name().trim().substring(0,Math.min(150,input.name().trim().length())));
        }
        audit.record("AGENDA_SAVE","activity_agenda",id,project,input.reason(),before,agendaRow(project,activity,id)); return id;
    }
    /** 一次事务保存整张议程表；全量版本核对避免覆盖并发新增，失败时整批回滚。 */
    public java.util.List<UUID> agendaBatch(UUID project,UUID activity,ActivityRequests.AgendaBatch input) {
        directory.lockForWrite(); access.write(project,"activities"); access.activeActivity(project,activity);
        revision(access.activity(project,activity),input.activityRevision());
        var current=jdbc.queryForList("SELECT * FROM activity_agenda WHERE project_id=? AND activity_id=? AND NOT cancelled FOR UPDATE",project,activity);
        var ids=input.items().stream().map(ActivityRequests.AgendaItem::id).filter(Objects::nonNull).toList();
        if (new HashSet<>(ids).size()!=ids.size() || !new HashSet<>(ids).equals(current.stream().map(row->(UUID)row.get("id")).collect(java.util.stream.Collectors.toSet())))
            throw new ApiException("AGENDA_CHANGED","本场议程已变化，请先核对最新议程再保存；当前填写内容仍保留",HttpStatus.CONFLICT);
        for(int index=0;index<input.items().size();index++){var item=input.items().get(index);if(item.id()!=null)try{revision(current.stream().filter(row->item.id().equals(row.get("id"))).findFirst().orElseThrow(),item.value().revision());}catch(ApiException failure){throw agendaError(index,failure);}}
        // 以最终表单检查本场讲师冲突；写入时只检查其他活动，避免旧时段造成虚假冲突。
        for(int index=0;index<input.items().size();index++) {
            var value=input.items().get(index).value();
            var existing=input.items().get(index).id();
            var previous=existing==null?null:current.stream().filter(row->existing.equals(row.get("id"))).findFirst().orElseThrow();
            // 已经线下接受的重叠安排，单纯排序不要求重新承认同一冲突。
            if(value.lecturerId()==null || value.conflictAcknowledged() || previous!=null && sameAgenda(previous,value)) continue;
            for(int other=0;other<input.items().size();other++) {
                var next=input.items().get(other).value();
                if(other!=index && value.lecturerId().equals(next.lecturerId()) && value.startsAt().isBefore(next.endsAt()) && value.endsAt().isAfter(next.startsAt()))
                    throw agendaError(index,new ApiException("LECTURER_CONFLICT","同一讲师的议程时段重叠，请核对后明确确认",HttpStatus.BAD_REQUEST));
            }
        }
        var result=new java.util.ArrayList<UUID>();
        for(int index=0;index<input.items().size();index++) {
            var item=input.items().get(index);var value=item.value();var before=item.id()==null?null:current.stream().filter(row->item.id().equals(row.get("id"))).findFirst().orElseThrow();
            try {
                if(before!=null && sameAgenda(before,value)) {
                    // 单纯排序不重建资源快照，也不撤销已有授课确认。
                    if(((Number)before.get("sort_order")).intValue()!=index+1) {
                        jdbc.update("UPDATE activity_agenda SET sort_order=?,revision=revision+1 WHERE id=?",index+1,item.id());
                        audit.record("AGENDA_REORDER","activity_agenda",item.id(),project,"调整议程顺序",Map.of("sortOrder",before.get("sort_order")),Map.of("sortOrder",index+1));
                    }
                    result.add(item.id());
                } else result.add(saveAgenda(project,activity,item.id(),new ActivityRequests.Agenda(value.name(),value.kind(),index+1,value.startsAt(),value.endsAt(),value.lecturerId(),value.description(),value.revision(),value.conflictAcknowledged(),value.reason()),true));
            } catch(ApiException failure) { throw agendaError(index,failure); }
        }
        return result;
    }
    private ApiException agendaError(int index,ApiException failure) {
        return new ApiException(failure.code(),failure.getMessage(),failure.status(),Map.of("items."+index,failure.getMessage()));
    }
    private boolean sameAgenda(Map<String,Object> row,ActivityRequests.Agenda value) {
        return Objects.equals(row.get("name"),value.name().trim()) && Objects.equals(row.get("kind"),value.kind())
            && Objects.equals(row.get("lecturer_id"),value.lecturerId()) && Objects.equals(row.get("description"),value.description().trim())
            && ((java.sql.Timestamp)row.get("starts_at")).toInstant().equals(value.startsAt().toInstant())
            && ((java.sql.Timestamp)row.get("ends_at")).toInstant().equals(value.endsAt().toInstant());
    }
    public void confirmLecturer(UUID project,UUID activity,UUID id,ProjectRequests.RevisionInput input) {
        access.write(project,"lecturers"); access.activeActivity(project,activity); var before=agendaRow(project,activity,id); revision(before,input.revision());
        if (Boolean.TRUE.equals(before.get("cancelled"))) fail("AGENDA_CANCELLED","已取消议程不能确认授课");
        if (before.get("lecturer_id")==null) fail("LECTURER_REQUIRED","本议程没有讲师安排");
        jdbc.update("UPDATE activity_agenda SET confirmed_by=?,confirmed_at=now(),revision=revision+1 WHERE id=?",directory.actor().employeeId(),id);
        audit.record("LECTURER_CONFIRM","activity_agenda",id,project,input.reason(),before,agendaRow(project,activity,id));
    }
    /** 取消释放排期，未产生文件的待交材料豁免；文件、问卷和资源快照保持可追溯。 */
    public void cancelAgenda(UUID project,UUID activity,UUID id,ProjectRequests.RevisionInput input) {
        directory.lockForWrite(); access.write(project,"activities"); access.activeActivity(project,activity);
        var before=agendaRow(project,activity,id); revision(before,input.revision());
        if (Boolean.TRUE.equals(before.get("cancelled"))) fail("AGENDA_CANCELLED","议程已经取消");
        jdbc.update("UPDATE activity_agenda SET cancelled=true,cancellation_reason=?,revision=revision+1 WHERE id=?",ProjectAudit.optionalReason(input.reason()),id);
        jdbc.update("UPDATE project_material SET status='EXEMPT',exemption_reason=?,exempted_by=?,exempted_at=now(),revision=revision+1 WHERE agenda_id=? AND status='MISSING' AND NOT EXISTS (SELECT 1 FROM material_file_version f WHERE f.material_id=project_material.id)",ProjectAudit.optionalReason(input.reason()),directory.actor().employeeId(),id);
        jdbc.update("UPDATE activity_survey SET enabled=false,revision=revision+1 WHERE agenda_id=? AND enabled=true",id);
        audit.record("AGENDA_CANCEL","activity_agenda",id,project,input.reason(),before,agendaRow(project,activity,id));
    }
    private Map<String,Object> agendaRow(UUID project,UUID activity,UUID id) { var rows=jdbc.queryForList("SELECT * FROM activity_agenda WHERE project_id=? AND activity_id=? AND id=?",project,activity,id); if (rows.isEmpty()) throw new ApiException("AGENDA_NOT_FOUND","议程不存在或无权访问",HttpStatus.NOT_FOUND); return rows.getFirst(); }
    private long count(String sql,Object... args) { return Objects.requireNonNull(jdbc.queryForObject(sql,Long.class,args)); }
}
