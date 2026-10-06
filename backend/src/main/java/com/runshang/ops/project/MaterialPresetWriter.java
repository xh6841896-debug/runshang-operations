package com.runshang.ops.project;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/** 从不可变项目快照复制独立事项材料；与事项创建共用事务，后续变更不覆盖已收集要求。 */
@Component
public class MaterialPresetWriter {
    private final JdbcTemplate jdbc;
    public MaterialPresetWriter(JdbcTemplate jdbc) { this.jdbc=jdbc; }
    void execution(UUID project,UUID work,String type,JsonNode definition) {
        for (JsonNode item:definition.path("executionTypes")) if (type.equals(item.path("name").asText())) {
            int index=0;
            for (JsonNode material:item.path("materials")) {
                String category=material.path("categoryId").asText("");
                jdbc.update("""
                    INSERT INTO project_material(project_id,work_id,name,description,required,category_id,directory_name,work_preset_index)
                    VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(project_id,work_id,work_preset_index) DO NOTHING
                    """,project,work,material.path("name").asText(),material.path("description").asText(),material.path("required").asBoolean(),
                        category.isBlank()?null:UUID.fromString(category),material.path("directoryName").asText("事项材料"),++index);
            }
        }
    }
}
