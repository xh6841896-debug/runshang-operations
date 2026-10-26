package com.runshang.ops.project;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.identity.management.ProjectDirectory;
import jakarta.validation.constraints.*;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 报名设计复用项目管理边界；草稿、发布历史、部门模板和报名数据快照各自独立。 */
@Service
@Transactional
public class RegistrationPageService {
    public record DraftInput(@PositiveOrZero long revision,@NotNull JsonNode definition) {}
    public record RevisionInput(@PositiveOrZero long revision) {}
    public record RestoreInput(@PositiveOrZero long revision,@Min(1) int version) {}
    public record TemplateInput(@NotBlank @Size(max=100) String name,@NotNull JsonNode definition) {}
    public record PublishedPage(int version,JsonNode definition) {}
    public record PageView(long revision,int publishedVersion,JsonNode draft,List<Map<String,Object>> history) {}
    private final JdbcTemplate jdbc;
    private final ObjectMapper mapper;
    private final ModuleAccess access;
    private final ProjectDirectory directory;
    private final ProjectAudit audit;
    public RegistrationPageService(JdbcTemplate jdbc,ObjectMapper mapper,ModuleAccess access,ProjectDirectory directory,ProjectAudit audit) {
        this.jdbc=jdbc; this.mapper=mapper; this.access=access; this.directory=directory; this.audit=audit;
    }
    @PreAuthorize("hasAuthority('project:read')")
    @Transactional(readOnly=true)
    public PageView get(UUID project,UUID activity) { readable(project,activity); return view(activity); }
    @PreAuthorize("hasAuthority('project:read')")
    public PageView save(UUID project,UUID activity,DraftInput input) {
        writable(project,activity); var config=RegistrationPageDefinition.validate(input.definition()); var old=current(activity);
        revision(old,input.revision());
        jdbc.update("""
            INSERT INTO activity_registration_page(activity_id,project_id,draft,updated_by) VALUES (?,?,?::jsonb,?)
            ON CONFLICT(activity_id) DO UPDATE SET draft=excluded.draft,revision=activity_registration_page.revision+1,updated_by=excluded.updated_by,updated_at=now()
            """,activity,project,json(config),directory.actor().employeeId());
        audit.record("REGISTRATION_PAGE_SAVE","project_activity",activity,project,"保存报名页草稿",null,Map.of("fieldCount",config.path("fields").size(),"revision",input.revision()+1));
        return view(activity);
    }
    @PreAuthorize("hasAuthority('project:read')")
    public PageView publish(UUID project,UUID activity,RevisionInput input) {
        writable(project,activity); var row=current(activity); revision(row,input.revision());
        if(row==null) throw new ApiException("REGISTRATION_PAGE_DRAFT","请先保存报名页草稿",HttpStatus.CONFLICT);
        appendVersion(project,activity,row,parse(row.get("draft")),"REGISTRATION_PAGE_PUBLISH"); return view(activity);
    }
    @PreAuthorize("hasAuthority('project:read')")
    public PageView restore(UUID project,UUID activity,RestoreInput input) {
        writable(project,activity); var row=current(activity); revision(row,input.revision());
        if(row==null) throw new ApiException("REGISTRATION_PAGE_VERSION","发布版本不存在",HttpStatus.NOT_FOUND);
        var versions=jdbc.queryForList("SELECT definition::text FROM activity_registration_page_version WHERE activity_id=? AND version=?",activity,input.version());
        if(versions.isEmpty()) throw new ApiException("REGISTRATION_PAGE_VERSION","发布版本不存在",HttpStatus.NOT_FOUND);
        // 恢复旧版也是一次新发布，原版本及已提交快照永不被覆盖。
        appendVersion(project,activity,row,parse(versions.getFirst().get("definition")),"REGISTRATION_PAGE_RESTORE"); return view(activity);
    }
    @PreAuthorize("hasAuthority('project:read')")
    @Transactional(readOnly=true)
    public List<Map<String,Object>> templates() {
        boolean admin=directory.actor().getAuthorities().stream().anyMatch(a->a.getAuthority().equals("ROLE_SYSTEM_ADMIN"));
        var rows=jdbc.queryForList("SELECT id,name,definition::text,created_at AS \"createdAt\" FROM registration_page_template WHERE (? OR department_id=?) ORDER BY created_at DESC,id LIMIT 100",admin,directory.actor().departmentId());
        rows.forEach(row->row.put("definition",parse(row.get("definition")))); return rows;
    }
    @PreAuthorize("hasAuthority('project:read')")
    public UUID saveTemplate(UUID project,UUID activity,TemplateInput input) {
        writable(project,activity); var config=RegistrationPageDefinition.validate(input.definition()); UUID id=UUID.randomUUID();
        jdbc.update("INSERT INTO registration_page_template(id,department_id,name,definition,created_by) VALUES (?,?,?,?::jsonb,?)",id,directory.actor().departmentId(),input.name().trim(),json(config),directory.actor().employeeId());
        audit.record("REGISTRATION_TEMPLATE_CREATE","registration_page_template",id,project,"保存报名页模板",null,Map.of("name",input.name().trim(),"activityId",activity)); return id;
    }
    /** 仅供已经通过活动令牌校验的公开服务调用，不增加匿名查询内部活动配置的接口。 */
    @Transactional(readOnly=true)
    public PublishedPage published(UUID activity) {
        var rows=jdbc.queryForList("""
            SELECT p.published_version,v.definition::text FROM activity_registration_page p
            JOIN activity_registration_page_version v ON v.activity_id=p.activity_id AND v.version=p.published_version
            WHERE p.activity_id=?
            """,activity);
        return rows.isEmpty()?new PublishedPage(0,RegistrationPageDefinition.defaults(mapper))
            :new PublishedPage(((Number)rows.getFirst().get("published_version")).intValue(),parse(rows.getFirst().get("definition")));
    }
    /** 发布与报名共用项目行锁；表单过期时明确要求刷新，网络重试仍由原提交编号保障幂等。 */
    public JsonNode submissionSnapshot(UUID activity,JsonNode custom,int count,List<ActivityRegistrationService.Person> people) {
        var page=published(activity); int supplied=custom==null?0:custom.path("version").asInt(-1);
        if(supplied!=page.version()) throw new ApiException("REGISTRATION_PAGE_CHANGED","报名页面已更新，请刷新后重新填写并提交",HttpStatus.CONFLICT);
        var data=RegistrationPageDefinition.answers(page.definition(),custom==null?null:custom.path("data"),count,mapper);
        for(var field:page.definition().path("fields")) if(field.path("id").asText().equals("position") && field.path("required").asBoolean()
            && people.stream().anyMatch(person->person.position().isBlank())) RegistrationPageDefinition.fail("请填写"+field.path("label").asText());
        var result=mapper.createObjectNode(); result.put("version",page.version()); result.set("definition",page.definition()); result.set("data",data); return result;
    }
    JsonNode personSnapshot(JsonNode snapshot,int index) {
        var value=mapper.createObjectNode(); value.set("version",snapshot.path("version")); value.set("fields",snapshot.path("definition").path("fields"));
        value.set("enterprise",snapshot.path("data").path("enterprise")); value.set("person",snapshot.path("data").path("participants").get(index)); return value;
    }
    private void readable(UUID project,UUID activity) { access.read(project,"activities"); access.read(project,"roster"); access.activity(project,activity); }
    private void writable(UUID project,UUID activity) { access.write(project,"activities"); access.read(project,"roster"); access.activeActivity(project,activity); }
    private Map<String,Object> current(UUID activity) { var rows=jdbc.queryForList("SELECT draft::text,revision,published_version FROM activity_registration_page WHERE activity_id=?",activity); return rows.isEmpty()?null:rows.getFirst(); }
    private PageView view(UUID activity) {
        var row=current(activity); var history=jdbc.queryForList("SELECT version,published_at AS \"publishedAt\" FROM activity_registration_page_version WHERE activity_id=? ORDER BY version DESC LIMIT 50",activity);
        return new PageView(row==null?0:((Number)row.get("revision")).longValue(),row==null?0:((Number)row.get("published_version")).intValue(),row==null?RegistrationPageDefinition.defaults(mapper):parse(row.get("draft")),history);
    }
    private void appendVersion(UUID project,UUID activity,Map<String,Object> row,JsonNode config,String action) {
        RegistrationPageDefinition.validate(config); int version=((Number)row.get("published_version")).intValue()+1;
        jdbc.update("INSERT INTO activity_registration_page_version(activity_id,version,definition,published_by) VALUES (?,?,?::jsonb,?)",activity,version,json(config),directory.actor().employeeId());
        jdbc.update("UPDATE activity_registration_page SET draft=?::jsonb,published_version=?,revision=revision+1,updated_by=?,updated_at=now() WHERE activity_id=?",json(config),version,directory.actor().employeeId(),activity);
        audit.record(action,"project_activity",activity,project,"发布报名页面",Map.of("version",row.get("published_version")),Map.of("version",version));
    }
    private void revision(Map<String,Object> row,long expected) { if((row==null?0:((Number)row.get("revision")).longValue())!=expected) throw new ApiException("REVISION_CONFLICT","报名设计已被其他人修改，请重新读取后再保存",HttpStatus.CONFLICT); }
    private JsonNode parse(Object value) { try { return mapper.readTree(value.toString()); } catch(JsonProcessingException e) { throw new IllegalStateException("报名配置无法读取",e); } }
    String json(Object value) { try { return mapper.writeValueAsString(value); } catch(JsonProcessingException e) { throw new IllegalStateException("报名配置序列化失败",e); } }
}
