package com.runshang.ops.project;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.JsonNode;
import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.identity.management.ProjectDirectory;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 活动报名入口只授权匿名新增待核验名单；员工管理入口独立校验项目职责和模块。 */
@Service
@Transactional
public class ActivityRegistrationService {
    public record Person(@NotBlank @Size(max=100) String name,
            @NotBlank @Pattern(regexp="1[3-9][0-9]{9}") String phone,@NotNull @Size(max=100) String position) {}
    public record Submission(@NotNull UUID submissionId,@NotBlank @Size(max=160) String enterpriseName,
            @NotNull @Size(min=1,max=20) List<@NotNull @Valid Person> participants,@AssertTrue boolean consent,@Min(0) Integer selfIndex,JsonNode custom) {
        public Submission(UUID submissionId,String enterpriseName,List<Person> participants,boolean consent) { this(submissionId,enterpriseName,participants,consent,null,null); }
        public Submission(UUID submissionId,String enterpriseName,List<Person> participants,boolean consent,Integer selfIndex) { this(submissionId,enterpriseName,participants,consent,selfIndex,null); }
    }
    public record ManageInput(@NotBlank @Pattern(regexp="ENABLE|DISABLE|ROTATE") String action) {}
    public record ReceiptLookup(@NotNull UUID submissionId) {}
    public record LinkView(boolean enabled,boolean accepting,String url,String qrDataUrl,boolean addressConfigured,long registrations) {}
    public record PublicView(String name,Instant startsAt,Instant endsAt,String region,Instant deadline,boolean accepting,boolean wechatEnabled,boolean wechatConfigured,boolean wechatIdentified,RegistrationPageService.PublishedPage design) {}
    public record Receipt(String number,int participants,Instant submittedAt,List<WechatBindingService.Card> bindingLinks) {
        public Receipt(String number,int participants,Instant submittedAt) { this(number,participants,submittedAt,List.of()); }
    }
    private final JdbcTemplate jdbc;
    private final ModuleAccess access;
    private final ProjectDirectory directory;
    private final ProjectAudit audit;
    private final ObjectMapper mapper;
    private final PublicEntryLinks links;
    private final WechatBindingService binding;
    private final WechatIdentityService wechat;
    private final RegistrationPageService pages;
    public ActivityRegistrationService(JdbcTemplate jdbc,ModuleAccess access,ProjectDirectory directory,ProjectAudit audit,
            ObjectMapper mapper,PublicEntryLinks links,WechatBindingService binding,WechatIdentityService wechat,RegistrationPageService pages) {
        this.jdbc=jdbc; this.access=access; this.directory=directory; this.audit=audit; this.mapper=mapper; this.links=links; this.binding=binding; this.wechat=wechat; this.pages=pages;
    }
    @Transactional(readOnly=true)
    @PreAuthorize("hasAuthority('project:read')")
    public LinkView link(UUID project,UUID activity) {
        access.read(project,"activities"); access.read(project,"roster"); access.activity(project,activity);
        var rows=jdbc.queryForList("SELECT token,enabled FROM activity_registration_link WHERE project_id=? AND activity_id=?",project,activity);
        long count=Objects.requireNonNull(jdbc.queryForObject("SELECT count(*) FROM activity_registration_submission WHERE project_id=? AND activity_id=?",Long.class,project,activity));
        // 地址配置缺失或失效时仍允许查看和停用入口；发布与换码继续严格校验地址。
        String base;
        try { base=links.base(); } catch (ApiException exception) { base=""; }
        boolean configured=!base.isEmpty();
        if (rows.isEmpty()) return new LinkView(false,false,"","",configured,count);
        var row=rows.getFirst(); boolean enabled=Boolean.TRUE.equals(row.get("enabled"));
        var context=context((String)row.get("token")); boolean accepting=enabled && accepting(context);
        String url=enabled && configured?base+"/registration/"+row.get("token"):"";
        return new LinkView(enabled,accepting,url,url.isBlank()?"":links.qr(url),configured,count);
    }
    @PreAuthorize("hasAuthority('project:read') and (hasAuthority('project:manage') or hasAuthority('project:assigned-manage'))")
    public LinkView manage(UUID project,UUID activity,ManageInput input) {
        access.write(project,"activities"); access.read(project,"roster"); access.activeActivity(project,activity);
        var previous=jdbc.queryForList("SELECT enabled FROM activity_registration_link WHERE project_id=? AND activity_id=?",project,activity);
        if (input.action().equals("ENABLE") && !previous.isEmpty() && Boolean.TRUE.equals(previous.getFirst().get("enabled"))) return link(project,activity);
        if (!input.action().equals("DISABLE")) links.base();
        if (input.action().equals("DISABLE")) {
            jdbc.update("UPDATE activity_registration_link SET enabled=false,updated_at=now() WHERE project_id=? AND activity_id=?",project,activity);
        } else {
            String token=links.token();
            // 停用后重新启用以及重生成均换码，保证旧截图中的报名链接不能恢复使用。
            jdbc.update("""
                INSERT INTO activity_registration_link(project_id,activity_id,token,created_by) VALUES (?,?,?,?)
                ON CONFLICT(activity_id) DO UPDATE SET token=excluded.token,enabled=true,updated_at=now()
                """,project,activity,token,directory.actor().employeeId());
        }
        audit.record("REGISTRATION_"+input.action(),"project_activity",activity,project,"维护企业报名入口",previous.isEmpty()?null:previous.getFirst(),
            Map.of("enabled",!input.action().equals("DISABLE")));
        return link(project,activity);
    }
    @Transactional(readOnly=true)
    public PublicView publicInfo(String token) {
        var row=context(token);
        if (!Boolean.TRUE.equals(row.get("enabled"))) invalid();
        return new PublicView((String)row.get("name"),time(row,"starts_at"),time(row,"ends_at"),
            (String)row.get("region"),deadline(row),accepting(row),wechat.enabled(),wechat.configured(),wechat.current()!=null,pages.published((UUID)row.get("activity_id")));
    }
    /** 活动令牌和随机提交编号共同限定查验范围；只在短期内返回结果，微信回执仍校验原提交者。 */
    @Transactional(readOnly=true)
    public Receipt lookupReceipt(String token,ReceiptLookup input) {
        var context=context(token);
        if (!Boolean.TRUE.equals(context.get("enabled"))) invalid();
        UUID project=(UUID)context.get("project_id"),activity=(UUID)context.get("activity_id");
        var rows=jdbc.queryForList("""
            SELECT roster_ids,submitter_wechat_digest,cardinality(roster_ids) AS total,created_at
            FROM activity_registration_submission
            WHERE activity_id=? AND submission_id=? AND created_at>now()-interval '24 hours'
            """,activity,input.submissionId());
        if (rows.isEmpty()) return null;
        var row=rows.getFirst();
        var identity=wechat.current();
        boolean owned=row.get("submitter_wechat_digest")!=null;
        if (owned && (identity==null || !row.get("submitter_wechat_digest").equals(
                RegistrationThrottle.digest(identity.appId()+"\0"+identity.openId()))))
            throw new ApiException("REGISTRATION_SUBMITTER","请使用提交报名时的微信",HttpStatus.FORBIDDEN);
        return new Receipt(input.submissionId().toString(),((Number)row.get("total")).intValue(),time(row,"created_at"),
            owned && wechat.enabled()?binding.cards(project,activity,savedIds(row)):List.of());
    }
    public Receipt submit(String token,Submission input) {
        var initial=context(token); UUID project=(UUID)initial.get("project_id"), activity=(UUID)initial.get("activity_id");
        // 与人工名单维护、活动变更及关闭操作共用项目行锁，避免检查后项目关闭或并发重复插入。
        jdbc.queryForList("SELECT id FROM project_record WHERE id=? FOR UPDATE",project);
        var row=context(token); if (!Boolean.TRUE.equals(row.get("enabled"))) invalid();
        String enterprise=input.enterpriseName().trim();
        var participants=input.participants().stream().map(p -> new Person(p.name().trim(),p.phone(),p.position().trim())).toList();
        // 明确选择“本人”才绑定一人；代报名不猜测第一位就是当前微信，启用微信后禁止绕过身份验证。
        if (input.selfIndex()!=null && (input.selfIndex()<0 || input.selfIndex()>=participants.size())) throw new ApiException("REGISTRATION_SELF","请选择本人参会信息",HttpStatus.BAD_REQUEST);
        if (wechat.enabled() || input.selfIndex()!=null) wechat.require();
        var identity=wechat.current();
        String submitter=identity==null?null:RegistrationThrottle.digest(identity.appId()+"\0"+identity.openId());
        if (enterprise.isBlank() || participants.stream().anyMatch(p -> p.name().isBlank()))
            throw new ApiException("REGISTRATION_FIELDS","请填写企业名称和参会人姓名",HttpStatus.BAD_REQUEST);
        String digest;
        // 旧客户端继续使用原摘要；扩展资料参与新表单的幂等校验，不能复用编号偷换自定义答案。
        try { digest=RegistrationThrottle.digest(mapper.writeValueAsString(input.custom()==null
            ? input.selfIndex()==null?List.of(enterprise,participants):List.of(enterprise,participants,input.selfIndex())
            : List.of(enterprise,participants,input.selfIndex()==null?-1:input.selfIndex(),input.custom()))); }
        catch (JsonProcessingException exception) { throw new IllegalStateException("报名资料序列化失败",exception); }
        var existing=jdbc.queryForList("SELECT payload_digest,roster_ids,submitter_wechat_digest,cardinality(roster_ids) AS total,created_at FROM activity_registration_submission WHERE activity_id=? AND submission_id=?",activity,input.submissionId());
        if (!existing.isEmpty()) {
            // 网络超时后同一提交可取回自己的收据，不追加名单；编号不能复用来提交另一份资料。
            var saved=existing.getFirst();
            if (!digest.equals(saved.get("payload_digest"))) throw new ApiException("REGISTRATION_CHANGED","资料已变化，请重新提交",HttpStatus.CONFLICT);
            if (saved.get("submitter_wechat_digest")!=null && !saved.get("submitter_wechat_digest").equals(submitter)) throw new ApiException("REGISTRATION_SUBMITTER","请使用提交报名时的微信",HttpStatus.FORBIDDEN);
            var ids=savedIds(saved);
            if (input.selfIndex()!=null) binding.verifySelf(ids.get(input.selfIndex()));
            // 旧报名收据没有微信归属，不因后续启用公众号而获得个人绑定凭证。
            boolean owned=wechat.enabled() && saved.get("submitter_wechat_digest")!=null;
            return new Receipt(input.submissionId().toString(),((Number)saved.get("total")).intValue(),time(saved,"created_at"),owned?binding.cards(project,activity,ids):List.of());
        }
        if (!accepting(row)) throw new ApiException("REGISTRATION_CLOSED","本活动已停止报名",HttpStatus.CONFLICT);
        JsonNode pageSnapshot=pages.submissionSnapshot(activity,input.custom(),participants.size(),participants);
        Set<String> phones=new HashSet<>();
        for (var person:participants) if (!phones.add(person.phone()))
            throw new ApiException("REGISTRATION_DUPLICATE","参会人手机号不能重复",HttpStatus.CONFLICT);
        var duplicateArgs=new ArrayList<Object>(List.of(project,activity));
        participants.forEach(p -> { duplicateArgs.add(p.phone()); duplicateArgs.add("+86"+p.phone()); duplicateArgs.add("86"+p.phone()); });
        // 只查提交涉及的手机号，不读取整场个人资料；兼容人工名单中的空格、横线和国家前缀。
        String placeholders=String.join(",",Collections.nCopies(participants.size()*3,"?"));
        long duplicates=Objects.requireNonNull(jdbc.queryForObject("SELECT count(*) FROM activity_roster WHERE project_id=? AND activity_id=? AND replace(replace(phone,' ',''),'-','') IN ("+placeholders+")",Long.class,duplicateArgs.toArray()));
        if (duplicates>0) throw new ApiException("REGISTRATION_DUPLICATE","资料已登记，请联系活动工作人员核实",HttpStatus.CONFLICT);
        long total=Objects.requireNonNull(jdbc.queryForObject("SELECT count(*) FROM activity_roster WHERE project_id=? AND activity_id=?",Long.class,project,activity));
        if (total+participants.size()>100000) throw new ApiException("REGISTRATION_FULL","报名人数已达上限",HttpStatus.CONFLICT);
        var ids=new ArrayList<UUID>();
        int personIndex=0;
        for (var person:participants) {
            UUID id=UUID.randomUUID(); ids.add(id);
            // 外部表单无权选择项目、名单状态、企业库标识或操作者；全部由绑定活动确定。
            jdbc.update("""
                INSERT INTO activity_roster(id,project_id,activity_id,name,phone,enterprise_name,position,source,status,registration_data)
                VALUES (?,?,?,?,?,?,?,'企业扫码报名','PENDING',?::jsonb)
                """,id,project,activity,person.name(),person.phone(),enterprise,person.position(),pages.json(pages.personSnapshot(pageSnapshot,personIndex++)));
        }
        var submissionArgs=new ArrayList<Object>(List.of(project,activity,input.submissionId(),digest,pageSnapshot.path("version").asInt(),pages.json(pageSnapshot))); submissionArgs.add(submitter); submissionArgs.addAll(ids);
        String rosterPlaceholders=String.join(",",Collections.nCopies(ids.size(),"?::uuid"));
        Instant submitted=Objects.requireNonNull(jdbc.queryForObject("""
            INSERT INTO activity_registration_submission(project_id,activity_id,submission_id,payload_digest,page_version,page_snapshot,submitter_wechat_digest,roster_ids)
            VALUES (?,?,?,?,?,?::jsonb,?,ARRAY[
            """+rosterPlaceholders+"]) RETURNING created_at",Timestamp.class,submissionArgs.toArray())).toInstant();
        audit.externalRegistration((UUID)row.get("department_id"),project,input.submissionId(),ids);
        if (wechat.enabled()) for (UUID id:ids) binding.issue(project,activity,id);
        if (input.selfIndex()!=null) binding.bindSelf(project,activity,ids.get(input.selfIndex()));
        return new Receipt(input.submissionId().toString(),ids.size(),submitted,wechat.enabled()?binding.cards(project,activity,ids):List.of());
    }
    /** 只读取活动公开资料和服务端门禁；令牌不提供名单、员工账号或项目私有资料访问权。 */
    // 回收项目的公开令牌立即不可用，不能借旧二维码继续读取参会资料或写入记录。
    private Map<String,Object> context(String token) {
        if (token==null || !token.matches("[A-Za-z0-9_-]{43}")) invalid();
        var rows=jdbc.queryForList("""
            SELECT l.project_id,l.activity_id,l.enabled,a.name,a.starts_at,a.ends_at,a.region,a.roster_deadline,
                a.status AS activity_status,p.status AS project_status,p.department_id,d.status AS department_status,
                (coalesce(p.enabled_modules,p.template_snapshot->'definition'->'modules') @> '["activities","roster"]'::jsonb) AS modules_enabled
            FROM activity_registration_link l JOIN project_activity a ON a.project_id=l.project_id AND a.id=l.activity_id
            JOIN project_record p ON p.id=l.project_id JOIN iam_department d ON d.id=p.department_id
            WHERE l.token=? AND p.deleted_at IS NULL
            """,token);
        if (rows.isEmpty()) invalid(); return rows.getFirst();
    }
    private boolean accepting(Map<String,Object> row) {
        return Boolean.TRUE.equals(row.get("enabled")) && Boolean.TRUE.equals(row.get("modules_enabled"))
            && "ACTIVE".equals(row.get("project_status")) && "ACTIVE".equals(row.get("department_status"))
            && "PLANNED".equals(row.get("activity_status")) && Instant.now().isBefore(deadline(row));
    }
    private Instant deadline(Map<String,Object> row) { return row.get("roster_deadline")==null?time(row,"starts_at"):time(row,"roster_deadline"); }
    private Instant time(Map<String,Object> row,String key) { return ((Timestamp)row.get(key)).toInstant(); }
    private void invalid() { throw new ApiException("REGISTRATION_UNAVAILABLE","报名链接无效或已停用",HttpStatus.NOT_FOUND); }
    /** PostgreSQL UUID 数组保持报名时顺序，重试不能把微信身份换绑给同批另一个人。 */
    private List<UUID> savedIds(Map<String,Object> row) {
        if (row.get("roster_ids")==null) return List.of();
        try { return Arrays.stream((Object[])((java.sql.Array)row.get("roster_ids")).getArray()).map(value -> (UUID)value).toList(); }
        catch (java.sql.SQLException exception) { throw new IllegalStateException("报名收据读取失败",exception); }
    }
}
