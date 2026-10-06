package com.runshang.ops.project;

import java.util.UUID;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.transaction.annotation.Transactional;

/** 预览含联系人资料，仅短时暂存；分批清理过期内容，不触碰已导入的正式业务或审计记录。 */
@Configuration
@EnableScheduling
public class ImportRetention {
    private final JdbcTemplate jdbc;
    public ImportRetention(JdbcTemplate jdbc) { this.jdbc=jdbc; }

    /** 多实例跳过已锁批次；先删明细再删批次，整批删除与行提交互斥并在事务内完成。 */
    @Scheduled(initialDelay=60000,fixedDelay=300000)
    @Transactional
    public void purgeExpired() {
        var batches=jdbc.queryForList("SELECT id FROM project_import_batch WHERE expires_at<=now() ORDER BY expires_at,id LIMIT 100 FOR UPDATE SKIP LOCKED",UUID.class);
        for (UUID id:batches) {
            jdbc.update("DELETE FROM project_import_row WHERE batch_id=?",id);
            jdbc.update("DELETE FROM project_import_batch WHERE id=?",id);
        }
    }
}
