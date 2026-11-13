package com.runshang.ops.project;

import com.runshang.ops.project.files.PrivateObjectStore;
import java.io.IOException;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/** 成功图片永久保留；仅回收30天前失败暂存，以及7天前且所有可恢复记录均未引用的素材。 */
@Component
public class VenueStorageRetention {
    private final JdbcTemplate jdbc;private final VenueRenderPending pending;private final PrivateObjectStore store;private final TransactionTemplate transaction;
    private static final org.slf4j.Logger log=org.slf4j.LoggerFactory.getLogger(VenueStorageRetention.class);
    public VenueStorageRetention(JdbcTemplate jdbc,VenueRenderPending pending,PrivateObjectStore store,PlatformTransactionManager manager){this.jdbc=jdbc;this.pending=pending;this.store=store;this.transaction=new TransactionTemplate(manager);}
    @Scheduled(initialDelay=300000,fixedDelay=3600000)
    void clean(){
        try{
            transaction.executeWithoutResult(tx->{
                // 正式保存、模板、个人草稿、恢复任务与回收串行，避免“查无引用”后又写入旧素材。
                if(!Boolean.TRUE.equals(jdbc.queryForObject("SELECT pg_try_advisory_xact_lock(712091008)",Boolean.class)))return;
                jdbc.execute("SELECT pg_advisory_xact_lock(712091055)");
                for(var row:jdbc.queryForList("SELECT id FROM venue_render_job WHERE status='FAILED' AND finished_at<now()-interval '30 days' AND NOT COALESCE((metadata->>'pendingExpired')::boolean,false) ORDER BY finished_at LIMIT 50")){
                    try{pending.remove((UUID)row.get("id"));}catch(IOException failure){throw new IllegalStateException("渲染暂存回收失败",failure);}
                    jdbc.update("UPDATE venue_render_job SET metadata=COALESCE(metadata,'{}'::jsonb)||jsonb_build_object('pendingExpired',true) WHERE id=?",row.get("id"));
                }
                jdbc.update("""
                    UPDATE venue_visual_asset a SET retired_at=now() WHERE a.id IN (
                      SELECT v.id FROM venue_visual_asset v WHERE v.retired_at IS NULL AND v.last_used_at<now()-interval '7 days'
                      AND NOT EXISTS(SELECT 1 FROM venue_layout l WHERE strpos(l.document::text,v.id::text)>0)
                      AND NOT EXISTS(SELECT 1 FROM venue_layout_template t WHERE strpos(t.document::text,v.id::text)>0)
                      AND NOT EXISTS(SELECT 1 FROM activity_venue_layout l WHERE strpos(l.document::text,v.id::text)>0)
                      AND NOT EXISTS(SELECT 1 FROM employee_form_draft d WHERE strpos(d.content::text,v.id::text)>0)
                      AND NOT EXISTS(SELECT 1 FROM venue_render_job j WHERE strpos(j.scene::text,v.id::text)>0)
                      ORDER BY v.created_at LIMIT 50)
                    """);
            });
            // 已退休标记禁止新引用；物理删除失败保留记录，下轮只重试文件清理，不触发GPU。
            for(var row:jdbc.queryForList("SELECT id,object_key FROM venue_visual_asset WHERE retired_at IS NOT NULL ORDER BY retired_at LIMIT 50")){
                store.remove(row.get("object_key").toString());
                transaction.executeWithoutResult(tx->{
                    jdbc.update("INSERT INTO business_audit_log(department_id,project_id,action,resource_type,resource_id,reason,after_data) SELECT e.department_id,v.project_id,'VENUE_VISUAL_RETIRED','venue_visual_asset',v.id::text,'自动回收超过7天且无引用的私有素材','{}'::jsonb FROM venue_visual_asset v JOIN iam_employee e ON e.id=v.created_by WHERE v.id=? AND v.retired_at IS NOT NULL",row.get("id"));
                    jdbc.update("DELETE FROM venue_visual_asset WHERE id=? AND retired_at IS NOT NULL",row.get("id"));
                });
            }
        }catch(RuntimeException failure){log.warn("场地素材回收暂未完成，保留待清理记录，下轮继续处理");}
    }
}
