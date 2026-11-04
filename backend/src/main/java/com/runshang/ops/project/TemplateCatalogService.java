package com.runshang.ops.project;

import static com.runshang.ops.project.ProjectRequests.*;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.identity.management.ProjectDirectory;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 管理项目类型默认配置；模板及只追加发布版接口仅为既有项目和旧客户端保留兼容。 */
@Service
@Transactional
@PreAuthorize("hasRole('SYSTEM_ADMIN') and hasAuthority('template:manage')")
public class TemplateCatalogService {
    private final JdbcTemplate jdbc;
    private final ObjectMapper mapper;
    private final ProjectDirectory directory;
    private final ProjectAudit audit;
    public TemplateCatalogService(JdbcTemplate jdbc, ObjectMapper mapper, ProjectDirectory directory, ProjectAudit audit) {
        this.jdbc=jdbc; this.mapper=mapper; this.directory=directory; this.audit=audit;
    }
    @Transactional(readOnly=true)
    public Map<String,Object> overview() {
        var templates = jdbc.queryForList("SELECT id,type_id AS \"typeId\",code,name,description,status,definition::text,published_version AS \"publishedVersion\",revision FROM project_template WHERE type_id IN (SELECT id FROM project_type WHERE deleted_at IS NULL) ORDER BY code");
        templates.forEach(row -> row.put("definition", read((String)row.get("definition"))));
        var types=jdbc.queryForList("SELECT id,code,name,description,status,sort_order AS \"sortOrder\",revision,custom_modules::text AS \"customModules\",default_modules::text AS modules,confirmation_role AS \"confirmationRole\" FROM project_type WHERE deleted_at IS NULL ORDER BY sort_order,code");
        types.forEach(row -> { row.put("modules",read((String)row.get("modules"))); row.put("customModules",read((String)row.get("customModules"))); });
        return Map.of("types", types, "templates", templates);
    }
    @Transactional(readOnly=true)
    public List<Map<String,Object>> versions(UUID id) {
        require("project_template", id);
        var rows = jdbc.queryForList("SELECT id,version,snapshot::text,published_at AS \"publishedAt\" FROM project_template_version WHERE template_id=? ORDER BY version DESC", id);
        rows.forEach(row -> row.put("snapshot", read((String)row.get("snapshot"))));
        return rows;
    }
    public UUID saveType(UUID id, TypeInput input) {
        directory.lockForWrite();
        var before = id == null ? null : require("project_type", id);
        if (before != null) revision(before, input.revision());
        UUID target = id == null ? UUID.randomUUID() : id;
        // 编码由服务端生成且修改类型时保持稳定；旧客户端显式编码仍受唯一约束保护。
        String code=input.code()==null || input.code().isBlank() ? (before==null?"TYPE_"+target.toString().replace("-","").toUpperCase(Locale.ROOT):(String)before.get("code")) : input.code();
        var modules=input.modules()==null ? (before==null?Set.<TemplateDefinition.Module>of():mapper.convertValue(read(before.get("default_modules").toString()),new com.fasterxml.jackson.core.type.TypeReference<Set<TemplateDefinition.Module>>(){})) : input.modules();
        var role=input.confirmationRole()==null ? (before==null?TemplateDefinition.ConfirmationRole.SYSTEM_ADMIN:TemplateDefinition.ConfirmationRole.valueOf((String)before.get("confirmation_role"))) : input.confirmationRole();
        validate(TemplateDefinition.forType(modules,role));
        if (id == null) jdbc.update("INSERT INTO project_type(id,code,name,description,status,sort_order,default_modules,confirmation_role) VALUES (?,?,?,?,?,?,?::jsonb,?)", target,code,input.name().trim(),input.description().trim(),input.status(),input.sortOrder(),json(modules),role.name());
        else jdbc.update("UPDATE project_type SET code=?,name=?,description=?,status=?,sort_order=?,default_modules=?::jsonb,confirmation_role=?,revision=revision+1 WHERE id=?",code,input.name().trim(),input.description().trim(),input.status(),input.sortOrder(),json(modules),role.name(),id);
        // 旧客户端未提交时保留当前配置；新类型默认不生成自定义资料模块。
        if(input.customModules()!=null) { CustomMaterialModule.validate(input.customModules()); jdbc.update("UPDATE project_type SET custom_modules=?::jsonb WHERE id=?",json(input.customModules()),target); }
        audit.record(id==null?"PROJECT_TYPE_CREATE":"PROJECT_TYPE_UPDATE","project_type",target,null,input.reason(),before,require("project_type",target));
        return target;
    }
    public UUID saveTemplate(UUID id, TemplateInput input) {
        directory.lockForWrite();
        require("project_type",input.typeId());
        validate(input.definition());
        validateMaterialCategories(input.definition());
        var before = id == null ? null : require("project_template",id);
        if (before != null) {
            revision(before,input.revision());
            if (!input.typeId().equals(before.get("type_id"))) fail("TEMPLATE_TYPE_FIXED","模板所属类型不能变更，请在目标类型下创建新模板");
        }
        UUID target = id == null ? UUID.randomUUID() : id;
        if (id == null) jdbc.update("INSERT INTO project_template(id,type_id,code,name,description,status,definition) VALUES (?,?,?,?,?,?,?::jsonb)", target,input.typeId(),input.code(),input.name().trim(),input.description().trim(),input.status(),json(input.definition()));
        else jdbc.update("UPDATE project_template SET code=?,name=?,description=?,status=?,definition=?::jsonb,revision=revision+1 WHERE id=?",input.code(),input.name().trim(),input.description().trim(),input.status(),json(input.definition()),id);
        audit.record(id==null?"TEMPLATE_CREATE":"TEMPLATE_UPDATE","project_template",target,null,input.reason(),before,require("project_template",target));
        return target;
    }
    public UUID publish(UUID id, RevisionInput input) {
        directory.lockForWrite();
        var template = require("project_template",id);
        revision(template,input.revision());
        var type = require("project_type", (UUID)template.get("type_id"));
        if (!"ACTIVE".equals(template.get("status")) || !"ACTIVE".equals(type.get("status"))) fail("TEMPLATE_DISABLED","请先启用项目类型和模板再发布");
        int version = ((Number)template.get("published_version")).intValue()+1;
        Map<String,Object> snapshot = new LinkedHashMap<>();
        snapshot.put("typeId",type.get("id")); snapshot.put("typeCode",type.get("code")); snapshot.put("typeName",type.get("name"));
        snapshot.put("templateId",id); snapshot.put("templateCode",template.get("code")); snapshot.put("templateName",template.get("name"));
        snapshot.put("description",template.get("description")); snapshot.put("version",version); snapshot.put("definition",template.get("definition"));
        UUID result=UUID.randomUUID();
        jdbc.update("INSERT INTO project_template_version(id,template_id,version,snapshot,published_by) VALUES (?,?,?,?::jsonb,?)",result,id,version,json(snapshot),directory.actor().employeeId());
        jdbc.update("UPDATE project_template SET published_version=?,revision=revision+1 WHERE id=?",version,id);
        audit.record("TEMPLATE_PUBLISH","project_template",id,null,input.reason(),Map.of("publishedVersion",version-1),snapshot);
        return result;
    }

    /** 仅校验固定模块依赖和阶段引用，拒绝重复配置及无法在项目中解释的预设。 */
    static void validate(TemplateDefinition definition) {
        var modules=definition.modules();
        if (!definition.evaluationQuestions().isEmpty() && !modules.contains(TemplateDefinition.Module.evaluation)) fail("MODULE_DEPENDENCY","配置评价题目前须显式启用评价模块");
        EvaluationService.validateQuestions(definition.evaluationQuestions());
        if (!modules.contains(TemplateDefinition.Module.activities) && modules.stream().anyMatch(m -> Set.of(TemplateDefinition.Module.lecturers,TemplateDefinition.Module.roster,TemplateDefinition.Module.attendance,TemplateDefinition.Module.evaluation).contains(m)))
            fail("MODULE_DEPENDENCY","讲师、名单、签到和评价需要先启用活动模块");
        if (modules.contains(TemplateDefinition.Module.attendance) && !modules.contains(TemplateDefinition.Module.roster)) fail("MODULE_DEPENDENCY","签到需要先启用名单模块");
        Set<String> codes=new HashSet<>();
        definition.stages().forEach(stage -> { if (!codes.add(stage.code())) fail("DUPLICATE_PRESET","阶段编码不能重复"); });
        var plan=new ArrayList<>(definition.milestones()); plan.addAll(definition.tasks());
        plan.forEach(item -> { if (!item.stageCode().isEmpty() && !codes.contains(item.stageCode())) fail("UNKNOWN_STAGE","里程碑或任务引用了不存在的阶段编码"); });
        unique(definition.stages().stream().map(TemplateDefinition.Stage::name).toList());
        unique(definition.milestones().stream().map(TemplateDefinition.PlanItem::name).toList());
        unique(definition.tasks().stream().map(TemplateDefinition.PlanItem::name).toList());
        unique(definition.indicators().stream().map(TemplateDefinition.Indicator::name).toList());
        unique(definition.materials().stream().map(TemplateDefinition.Material::name).toList());
        unique(definition.executionTypes().stream().map(TemplateDefinition.ExecutionType::name).toList());
    }
    private static void unique(List<String> names) {
        Set<String> seen=new HashSet<>();
        for (String name:names) if (!seen.add(name.trim().toLowerCase(Locale.ROOT))) fail("DUPLICATE_PRESET","同一类预设的名称不能重复");
    }
    /** 新模板引用须指向存在的启用类别，历史发布快照不受类别后续停用影响。 */
    private void validateMaterialCategories(TemplateDefinition definition) {
        var materials=new ArrayList<>(definition.materials());
        definition.executionTypes().forEach(type -> { unique(type.materials().stream().map(TemplateDefinition.Material::name).toList()); materials.addAll(type.materials()); });
        for (var material:materials) {
            if (Set.of(".","..").contains(material.directoryName().trim()) || material.directoryName().trim().endsWith(".")) fail("INVALID_MATERIAL_DIRECTORY","归档目录不能使用相对路径或以点结尾");
            if (material.categoryId()!=null && !Objects.equals(jdbc.queryForObject("SELECT count(*) FROM material_category WHERE id=? AND status='ACTIVE'",Long.class,material.categoryId()),1L))
                fail("MATERIAL_CATEGORY_DISABLED","模板材料须选择启用的类别");
        }
    }
    private Map<String,Object> require(String table, UUID id) {
        // 表名仅来自本类固定常量；回收类型禁止继续编辑、建模板或发布，历史快照不受影响。
        var rows=jdbc.queryForList("SELECT * FROM "+table+" WHERE id=?"+("project_type".equals(table)?" AND deleted_at IS NULL":""),id);
        if (rows.isEmpty()) throw new ApiException("TEMPLATE_NOT_FOUND","项目类型或模板不存在",HttpStatus.NOT_FOUND);
        var row=rows.getFirst();
        if (row.containsKey("definition")) row.put("definition",read(row.get("definition").toString()));
        return row;
    }
    static void revision(Map<String,Object> row, Long revision) {
        if (revision==null || ((Number)row.get("revision")).longValue()!=revision)
            throw new ApiException("REVISION_CONFLICT","记录已被其他人修改，请刷新后核对再提交",HttpStatus.CONFLICT);
    }
    static void fail(String code,String message) { throw new ApiException(code,message,HttpStatus.BAD_REQUEST); }
    private String json(Object value) { try { return mapper.writeValueAsString(value); } catch(JsonProcessingException e) { throw new IllegalStateException("模板序列化失败",e); } }
    private Object read(String value) { try { return mapper.readTree(value); } catch(JsonProcessingException e) { throw new IllegalStateException("模板数据格式异常",e); } }
}
