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

/** 场地主档与活动布置分别保存；项目人员仅能读取所属活动快照，不借此获取资源联系人。 */
@Service
@Transactional
public class VenueLayoutService {
    public record SaveInput(@PositiveOrZero long revision,@NotNull JsonNode document) {}
    public record ActivityInput(@PositiveOrZero long revision,@NotNull UUID venueId,@NotNull JsonNode document) {}
    public record TemplateInput(@NotBlank @Size(max=100) String name,@NotNull JsonNode document) {}
    public record View(UUID venueId,String venueName,long revision,JsonNode document,boolean activitySnapshot,List<Map<String,Object>> templates) {}
    private final JdbcTemplate jdbc; private final ObjectMapper mapper; private final ResourceService resources;
    private final ModuleAccess access; private final ProjectDirectory directory; private final ProjectAudit audit;
    public VenueLayoutService(JdbcTemplate jdbc,ObjectMapper mapper,ResourceService resources,ModuleAccess access,ProjectDirectory directory,ProjectAudit audit) { this.jdbc=jdbc; this.mapper=mapper; this.resources=resources; this.access=access; this.directory=directory; this.audit=audit; }

    /** 模型调用只向当前方案的编辑者开放，权限确认完成后才把图纸发给服务商。 */
    @PreAuthorize("(#project == null and hasAuthority('resource:read') and hasAuthority('resource:manage')) or (#project != null and hasAuthority('project:read'))")
    public void authorizeModelAnalysis(UUID venueId, UUID project, UUID activity) {
        if ((project == null) != (activity == null)) throw new ApiException("VENUE_MODEL_SCOPE_INVALID", "活动和项目必须同时指定", HttpStatus.BAD_REQUEST);
        if (project == null) { venue(resources.require(venueId),true); return; }
        access.write(project,"activities"); access.activeActivity(project,activity);
        venue(resources.requireForProject(project,venueId),true);
    }
    @PreAuthorize("hasAuthority('resource:read')")
    @Transactional(readOnly=true)
    public View get(UUID venue) { var resource=resources.require(venue); venue(resource,false); return base(venue,(String)resource.get("name")); }
    @PreAuthorize("hasAuthority('resource:read') and hasAuthority('resource:manage')")
    public View save(UUID venue,SaveInput input) {
        directory.lockForWrite(); var resource=resources.require(venue); venue(resource,true); var old=row("venue_layout","venue_id",venue); revision(old,input.revision()); var doc=VenueLayoutDocument.validate(input.document());VenueVisualAssetService.requireReferences(jdbc,doc,venue,null,null);
        jdbc.update("""
            INSERT INTO venue_layout(venue_id,document,updated_by) VALUES (?,?::jsonb,?)
            ON CONFLICT(venue_id) DO UPDATE SET document=excluded.document,revision=venue_layout.revision+1,updated_by=excluded.updated_by,updated_at=now()
            """,venue,json(doc),directory.actor().employeeId());
        audit.record("VENUE_LAYOUT_SAVE","business_resource",venue,null,"保存场地底图与布置",null,Map.of("objects",doc.path("objects").size(),"revision",input.revision()+1)); return get(venue);
    }
    @PreAuthorize("hasAuthority('resource:read') and hasAuthority('resource:manage')")
    public UUID template(UUID venue,TemplateInput input) {
        directory.lockForWrite(); venue(resources.require(venue),true); var doc=VenueLayoutDocument.validate(input.document());VenueVisualAssetService.requireReferences(jdbc,doc,venue,null,null); UUID id=UUID.randomUUID();
        // 共享模板只复用位置与样式，不传播某场活动的真实参会人姓名。
        int index=1; for(var object:doc.path("objects")) if("NAMEPLATE".equals(object.path("type").asText())) {var value=(com.fasterxml.jackson.databind.node.ObjectNode)object;value.put("label","桌签"+index++);value.remove("rosterId");}
        jdbc.update("INSERT INTO venue_layout_template(id,venue_id,name,document,created_by) VALUES (?,?,?,?::jsonb,?)",id,venue,input.name().trim(),json(doc),directory.actor().employeeId());
        audit.record("VENUE_LAYOUT_TEMPLATE","business_resource",venue,null,"保存场地布局模板",null,Map.of("templateId",id,"name",input.name().trim())); return id;
    }
    @PreAuthorize("hasAuthority('project:read')")
    @Transactional(readOnly=true)
    public View activity(UUID project,UUID activity,UUID selectedVenue) {
        access.read(project,"activities"); var a=access.activity(project,activity); var old=row("activity_venue_layout","activity_id",activity);
        UUID venue=selectedVenue!=null?selectedVenue:(UUID)a.get("venue_id");
        if(venue==null) return new View(null,"",number(old),VenueLayoutDocument.defaults(mapper,"活动布置方案"),false,List.of());
        // 主动切换场地属于管理操作；普通成员只能查看活动已经关联的场地。
        if(selectedVenue!=null) venue(resources.requireForProject(project,venue),true);
        var resource=jdbc.queryForList("SELECT id,kind,name,status FROM business_resource WHERE id=?",venue); if(resource.isEmpty()) throw missing(); venue(resource.getFirst(),false);
        if(selectedVenue==null && old!=null && venue.equals(old.get("venue_id"))) return new View(venue,(String)resource.getFirst().get("name"),number(old),parse(old.get("document")),true,templates(venue));
        var base=base(venue,(String)resource.getFirst().get("name"));
        return new View(venue,base.venueName(),number(old),base.document(),false,base.templates());
    }
    @PreAuthorize("hasAuthority('project:read')")
    public View saveActivity(UUID project,UUID activity,ActivityInput input) {
        access.write(project,"activities"); access.activeActivity(project,activity); var old=row("activity_venue_layout","activity_id",activity); revision(old,input.revision());
        venue(resources.requireForProject(project,input.venueId()),true); var doc=VenueLayoutDocument.validate(input.document());VenueVisualAssetService.requireReferences(jdbc,doc,input.venueId(),project,activity);
        // 名单关联必须来自当前活动且显式启用名单模块，不能把跨项目人员标识写入活动快照。
        for(var object:doc.path("objects"))if(object.has("rosterId")) {
            access.read(project,"roster");UUID roster;
            try {roster=UUID.fromString(object.path("rosterId").asText());}catch(IllegalArgumentException e){throw new ApiException("VENUE_LAYOUT_INVALID","名单编号无效",HttpStatus.BAD_REQUEST);}
            if(jdbc.queryForList("SELECT id FROM activity_roster WHERE project_id=? AND activity_id=? AND id=?",project,activity,roster).isEmpty())throw new ApiException("VENUE_LAYOUT_INVALID","桌签关联名单不属于当前活动",HttpStatus.BAD_REQUEST);
        }
        jdbc.update("""
            INSERT INTO activity_venue_layout(activity_id,project_id,venue_id,document,updated_by) VALUES (?,?,?,?::jsonb,?)
            ON CONFLICT(activity_id) DO UPDATE SET venue_id=excluded.venue_id,document=excluded.document,revision=activity_venue_layout.revision+1,updated_by=excluded.updated_by,updated_at=now()
            """,activity,project,input.venueId(),json(doc),directory.actor().employeeId());
        // 与活动场地字段同时更新，后续编辑活动不会出现两个不同的场地来源。
        jdbc.update("UPDATE project_activity SET venue_id=?,revision=revision+1 WHERE id=? AND project_id=?",input.venueId(),activity,project);
        resources.use(project,input.venueId(),ResourceService.Kind.VENUE,"ACTIVITY_VENUE",activity);
        audit.record("ACTIVITY_VENUE_LAYOUT_SAVE","project_activity",activity,project,"保存活动场地布置快照",null,Map.of("venueId",input.venueId(),"objects",doc.path("objects").size(),"revision",input.revision()+1)); return activity(project,activity,null);
    }
    private View base(UUID venue,String name) { var base=row("venue_layout","venue_id",venue); return new View(venue,name,number(base),base==null?VenueLayoutDocument.defaults(mapper,name):parse(base.get("document")),false,templates(venue)); }
    private List<Map<String,Object>> templates(UUID venue) { var rows=jdbc.queryForList("SELECT id,name,document::text,created_at AS \"createdAt\" FROM venue_layout_template WHERE venue_id=? ORDER BY created_at DESC,id LIMIT 100",venue); rows.forEach(row->row.put("document",parse(row.get("document")))); return rows; }
    private Map<String,Object> row(String table,String key,UUID id) { var rows=jdbc.queryForList("SELECT * FROM "+table+" WHERE "+key+"=?",id); return rows.isEmpty()?null:rows.getFirst(); }
    private static long number(Map<String,Object> row) { return row==null?0:((Number)row.get("revision")).longValue(); }
    private static void revision(Map<String,Object> row,long revision) { if(number(row)!=revision) throw new ApiException("REVISION_CONFLICT","布置方案已被其他人修改，请重新读取后保存",HttpStatus.CONFLICT); }
    private static void venue(Map<String,Object> resource,boolean active) { if(!"VENUE".equals(resource.get("kind")) || active && !"ACTIVE".equals(resource.get("status"))) throw missing(); }
    private static ApiException missing() { return new ApiException("VENUE_NOT_FOUND","场地不存在、已停用或无权使用",HttpStatus.NOT_FOUND); }
    private JsonNode parse(Object value) { try { return mapper.readTree(value.toString()); } catch(JsonProcessingException exception) { throw new IllegalStateException("场地文档解析失败",exception); } }
    private String json(JsonNode doc) { return doc.toString(); }
}
