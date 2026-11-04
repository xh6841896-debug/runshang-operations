package com.runshang.ops.project;

import static com.runshang.ops.project.TemplateCatalogService.*;
import jakarta.validation.constraints.*;
import jakarta.validation.Valid;
import com.runshang.ops.identity.management.ProjectDirectory;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.*;
import com.runshang.ops.project.TemplateDefinition.Module;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 项目模块配置与来源模板分离；存在业务数据的模块不能关闭，防止用隐藏菜单规避关闭检查。 */
@Service
@Transactional
@PreAuthorize("hasAuthority('project:read') and (hasAuthority('project:manage') or hasAuthority('project:assigned-manage'))")
public class ProjectModuleService {
    public record Input(@NotNull @Size(max=6) Set<@NotNull Module> modules,@NotNull @PositiveOrZero Long revision,@Size(max=1000) String reason,
            @Size(max=20) List<@NotNull @Valid CustomMaterialModule> customModules) {}
    private final JdbcTemplate jdbc; private final ProjectService projects; private final ProjectDirectory directory; private final ProjectAudit audit; private final ObjectMapper mapper;
    public ProjectModuleService(JdbcTemplate jdbc,ProjectService projects,ProjectDirectory directory,ProjectAudit audit,ObjectMapper mapper) { this.jdbc=jdbc; this.projects=projects; this.directory=directory; this.audit=audit; this.mapper=mapper; }
    public void save(UUID project,Input input) {
        directory.lockForProjectWrite(); jdbc.queryForList("SELECT id FROM project_record WHERE id=? FOR UPDATE",project); var p=projects.require(project); projects.requireManage(p); revision(p,input.revision());
        if (!Set.of("DRAFT","ACTIVE").contains(p.get("status"))) fail("PROJECT_READ_ONLY_STATE","当前状态不允许调整模块");
        var modules=input.modules();
        if (!modules.contains(TemplateDefinition.Module.activities) && modules.stream().anyMatch(m -> Set.of(TemplateDefinition.Module.lecturers,TemplateDefinition.Module.roster,TemplateDefinition.Module.attendance,TemplateDefinition.Module.evaluation).contains(m))) fail("MODULE_DEPENDENCY","讲师、名单、签到和评价依赖活动模块");
        if (modules.contains(TemplateDefinition.Module.attendance) && !modules.contains(TemplateDefinition.Module.roster)) fail("MODULE_DEPENDENCY","签到依赖名单模块");
        for (JsonNode old:(JsonNode)p.get("enabledModules")) if (modules.stream().noneMatch(m -> m.name().equals(old.asText()))) {
            String query=switch(old.asText()) {
                case "activities" -> "SELECT count(*) FROM project_activity WHERE project_id=?";
                case "lecturers" -> "SELECT count(*) FROM activity_agenda WHERE project_id=? AND lecturer_id IS NOT NULL";
                case "roster" -> "SELECT count(*) FROM activity_roster WHERE project_id=?";
                case "attendance" -> "SELECT (SELECT count(*) FROM attendance_node WHERE project_id=p.id)+(SELECT count(*) FROM online_participation WHERE project_id=p.id) FROM project_record p WHERE p.id=?";
                case "evaluation" -> "SELECT count(*) FROM activity_survey WHERE project_id=?";
                case "enterpriseService" -> "SELECT count(*) FROM enterprise_service WHERE project_id=?";
                default -> throw new IllegalStateException("未知项目模块");
            };
            if (Objects.requireNonNull(jdbc.queryForObject(query,Long.class,project))>0) fail("MODULE_HAS_DATA","模块已有业务数据，不能关闭或隐藏，请保留历史记录");
        }
        // 移除已有材料的模块会隐藏入口，因此必须先保留；改名按稳定编号关联材料。
        if(input.customModules()!=null) {
            CustomMaterialModule.validate(input.customModules());
            var retained=input.customModules().stream().map(CustomMaterialModule::id).collect(java.util.stream.Collectors.toSet());
            for(JsonNode old:(JsonNode)p.get("customModules")) if(!retained.contains(UUID.fromString(old.path("id").asText()))
                    && jdbc.queryForObject("SELECT count(*) FROM project_material WHERE project_id=? AND custom_module_id=?",Long.class,project,UUID.fromString(old.path("id").asText()))>0)
                fail("MODULE_HAS_DATA","资料模块已有材料，不能移除，请保留历史记录");
            try { jdbc.update("UPDATE project_record SET custom_modules=?::jsonb WHERE id=?",mapper.writeValueAsString(input.customModules()),project); }
            catch(com.fasterxml.jackson.core.JsonProcessingException e){throw new IllegalStateException(e);}
        }
        String json; try { json=mapper.writeValueAsString(modules); } catch (com.fasterxml.jackson.core.JsonProcessingException e) { throw new IllegalStateException(e); }
        jdbc.update("UPDATE project_record SET enabled_modules=?::jsonb,revision=revision+1,updated_at=now() WHERE id=?",json,project);
        audit.record("PROJECT_MODULES_CHANGE","project",project,project,input.reason(),Map.of("modules",p.get("enabledModules"),"customModules",p.get("customModules")),
                Map.of("modules",modules,"customModules",input.customModules()==null?p.get("customModules"):input.customModules()));
    }
}
