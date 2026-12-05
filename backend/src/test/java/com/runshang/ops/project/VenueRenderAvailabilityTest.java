package com.runshang.ops.project;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.runshang.ops.identity.management.ProjectDirectory;
import com.runshang.ops.project.files.FileSafety;
import com.runshang.ops.project.files.PrivateObjectStore;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;

/** 只替代数据库和外部服务边界，暂停、配置和额度的不同原因应直接呈现给员工，不发起云端任务。 */
class VenueRenderAvailabilityTest {
    private final JdbcTemplate jdbc=mock(JdbcTemplate.class);
    private final VenueRenderClient client=mock(VenueRenderClient.class);
    private final FileSafety safety=mock(FileSafety.class);

    private final VenueLayoutService layouts=mock(VenueLayoutService.class);
    private final VenueRenderPending pending=mock(VenueRenderPending.class);
    private final ProjectDirectory directory=mock(ProjectDirectory.class);
    private final PrivateObjectStore store=mock(PrivateObjectStore.class);
    private final VenueVisualAssetService visuals=mock(VenueVisualAssetService.class);
    private final org.springframework.transaction.PlatformTransactionManager manager=mock(org.springframework.transaction.PlatformTransactionManager.class);
    private VenueRenderService service(int limit) {
        when(manager.getTransaction(any())).thenReturn(new org.springframework.transaction.support.SimpleTransactionStatus());
        return new VenueRenderService(jdbc,new ObjectMapper(),layouts,
                directory,mock(ProjectAudit.class),client,safety,store,limit,pending,visuals,manager);
    }
    /** 图片读取结束后权限已撤销时，短事务必须拒绝入队，不能继续计费或写入任务。 */
    @Test void revokedAccessAfterVisualFetchNeverCreatesPaidJob(){
        var mapper=new ObjectMapper();var doc=mapper.createObjectNode();doc.putArray("objects").addObject().putObject("visual").put("assetId","asset");var scene=mapper.createObjectNode();scene.set("document",doc);
        var venue=java.util.UUID.randomUUID();when(client.available()).thenReturn(true);when(safety.available()).thenReturn(true);when(client.scene(doc,null)).thenReturn(scene);
        doAnswer(call->{doThrow(new org.springframework.security.access.AccessDeniedException("revoked")).when(layouts).authorizeModelAnalysis(venue,null,null);return null;}).when(visuals).attach(scene,venue,null,null);
        org.assertj.core.api.Assertions.assertThatThrownBy(()->service(10).create(new VenueRenderService.Input(java.util.UUID.randomUUID(),venue,null,null,doc,null,"主舞台"))).isInstanceOf(org.springframework.security.access.AccessDeniedException.class);
        verify(layouts,times(2)).authorizeModelAnalysis(venue,null,null);verifyNoInteractions(jdbc);verify(client,never()).render(any());verify(manager).rollback(any());
    }

    @Test void pausedBudgetIsVisibleWithoutCallingCloudOrDatabase() {
        var status=service(0).availability();
        assertThat(status.available()).isFalse();assertThat(status.message()).contains("已暂停");
        // 暂停任务时仍返回单场景规则，供员工检查现有方案数量。
        assertThat(status.maxObjects()).isEqualTo(VenueRenderClient.MAX_RENDER_OBJECTS);
        verifyNoInteractions(client,safety,jdbc);
    }

    @Test void configurationAndFileServiceFailuresHaveSpecificReasons() {
        assertThat(service(1).availability().message()).contains("尚未配置");
        when(client.available()).thenReturn(true);
        assertThat(service(1).availability().message()).contains("文件安全服务");
        verifyNoInteractions(jdbc);
    }

    @Test void exhaustedQuotaIsReportedAndReadyQuotaAllowsSubmission() {
        when(client.available()).thenReturn(true);when(safety.available()).thenReturn(true);
        when(jdbc.queryForObject("SELECT count(*) FROM venue_render_job",Long.class)).thenReturn(1L,0L);
        assertThat(service(1).availability().message()).contains("额度已用完");
        assertThat(service(1).availability().available()).isTrue();
    }
    /** 已有图片的本机恢复沿用编辑权限，且不受新增收费任务的额度限制。 */
    @Test void resumeReusesExistingTaskWithoutInsertingOrInvokingCloud() {
        var id=java.util.UUID.randomUUID();var venue=java.util.UUID.randomUUID();var job=new java.util.HashMap<String,Object>();
        job.put("id",id);job.put("venue_id",venue);job.put("status","FAILED");
        when(jdbc.queryForList("SELECT * FROM venue_render_job WHERE id=?",id)).thenReturn(java.util.List.of(job));when(pending.has(id)).thenReturn(true);
        doAnswer(call->{job.put("status","QUEUED");return 1;}).when(jdbc).update(org.mockito.ArgumentMatchers.startsWith("UPDATE venue_render_job SET status='QUEUED'"),org.mockito.ArgumentMatchers.eq(id));
        assertThat(service(0).resume(id).get("status")).isEqualTo("QUEUED");
        verify(layouts).authorizeModelAnalysis(venue,null,null);verifyNoInteractions(client);
        verify(jdbc,never()).update(org.mockito.ArgumentMatchers.startsWith("INSERT INTO venue_render_job"),org.mockito.ArgumentMatchers.any(Object[].class));
    }
    @Test void readOnlyScopeCannotResumeOrInspectPrivatePendingImage() {
        var id=java.util.UUID.randomUUID();var venue=java.util.UUID.randomUUID();
        when(jdbc.queryForList("SELECT * FROM venue_render_job WHERE id=?",id)).thenReturn(java.util.List.of(java.util.Map.of("id",id,"venue_id",venue,"status","FAILED")));
        doThrow(new org.springframework.security.access.AccessDeniedException("denied")).when(layouts).authorizeModelAnalysis(venue,null,null);
        org.assertj.core.api.Assertions.assertThatThrownBy(()->service(10).resume(id)).isInstanceOf(org.springframework.security.access.AccessDeniedException.class);
        verifyNoInteractions(pending,client);verify(jdbc,never()).update(org.mockito.ArgumentMatchers.anyString(),org.mockito.ArgumentMatchers.any(Object[].class));
    }

    /** 下载只签发已有安全图片，不受新任务额度影响，也不调用渲染客户端。 */
    @Test void completedImageCanBeDownloadedWithoutAnotherRender() {
        var id=java.util.UUID.randomUUID();var venue=java.util.UUID.randomUUID();
        when(jdbc.queryForList("SELECT * FROM venue_render_job WHERE id=?",id)).thenReturn(java.util.List.of(java.util.Map.of("id",id,"venue_id",venue,"status","SUCCEEDED","object_key","venues/render/safe.png")));
        when(store.sign("venues/render/safe.png","场地效果图-"+id+".png")).thenReturn("https://private.example/download");
        assertThat(service(0).download(id)).isEqualTo("https://private.example/download");verify(layouts).get(venue);verifyNoInteractions(client);
    }
    @Test void unfinishedAndUnauthorizedImagesCannotGetDownloadLinks() {
        var id=java.util.UUID.randomUUID();var venue=java.util.UUID.randomUUID();
        when(jdbc.queryForList("SELECT * FROM venue_render_job WHERE id=?",id)).thenReturn(java.util.List.of(java.util.Map.of("id",id,"venue_id",venue,"status","RUNNING")));
        org.assertj.core.api.Assertions.assertThatThrownBy(()->service(1).download(id)).isInstanceOf(com.runshang.ops.common.exception.ApiException.class);
        doThrow(new org.springframework.security.access.AccessDeniedException("denied")).when(layouts).get(venue);
        org.assertj.core.api.Assertions.assertThatThrownBy(()->service(1).download(id)).isInstanceOf(org.springframework.security.access.AccessDeniedException.class);verifyNoInteractions(store,client);
    }

}
