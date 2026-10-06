package com.runshang.ops.project;

import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

/** 提供组织停用前的项目关联计数，组织模块无需理解项目表结构或状态机。 */
@Service
public class ProjectReferences {
    private final JdbcTemplate jdbc;
    public ProjectReferences(JdbcTemplate jdbc) { this.jdbc=jdbc; }
    public long activeInDepartment(UUID department) {
        Long count=jdbc.queryForObject("SELECT count(*) FROM project_record WHERE department_id=? AND status NOT IN ('CLOSED','CANCELLED')",Long.class,department);
        return count==null?0:count;
    }
}
