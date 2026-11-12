package com.runshang.ops.project;

import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.runshang.ops.project.files.*;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionStatus;

/** 真实队列领取与失败持久化流程，只替代数据库、云端和文件边界，不提交收费任务。 */
class VenueRenderWorkerTest {
    @Test void keepsCloudEvidenceWhenPrivateImageCannotBeSaved() throws Exception { failed("STORE"); }
    @Test void scanningFailureNeverWritesAnUnscannedImage() throws Exception { failed("SCAN"); }
    @Test void cloudFailureDoesNotStartLocalImageProcessing() throws Exception { failed("CLOUD"); }
    private void failed(String phase) throws Exception {
        var jdbc=mock(JdbcTemplate.class);var client=mock(VenueRenderClient.class);var safety=mock(FileSafety.class);var store=mock(PrivateObjectStore.class);
        var manager=mock(PlatformTransactionManager.class);when(manager.getTransaction(any())).thenReturn(mock(TransactionStatus.class));
        var id=UUID.randomUUID();var actor=UUID.randomUUID();
        when(client.available()).thenReturn(true);when(safety.available()).thenReturn(true);
        when(jdbc.queryForObject(contains("pg_try_advisory"),eq(Boolean.class))).thenReturn(true);
        when(jdbc.queryForObject(contains("status='RUNNING'"),eq(Long.class))).thenReturn(0L);
        when(jdbc.queryForObject(contains("iam_employee"),eq(Long.class),eq(actor))).thenReturn(1L);
        when(jdbc.queryForList(startsWith("SELECT id,created_by"))).thenReturn(List.of(Map.of("id",id,"created_by",actor,"scene","{}")));
        var png=new byte[]{1,2,3};when(client.render(any())).thenReturn(new VenueRenderClient.Result(png,Map.of("x-fc-request-id","test-fc-request")));
        when(safety.prepare(any())).thenReturn(new FileSafety.CleanFile("render.png","image/png",png));
        if(phase.equals("CLOUD"))when(client.render(any())).thenThrow(new IllegalStateException("private-provider-body"));
        if(phase.equals("SCAN"))when(safety.prepare(any())).thenThrow(new IllegalStateException("private-scanner-detail"));
        if(phase.equals("STORE"))doThrow(new IllegalStateException("private-storage-detail")).when(store).put(anyString(),any(),anyString());
        var worker=new VenueRenderWorker(jdbc,new ObjectMapper(),client,safety,store,manager);worker.tick();worker.stop();
        // 员工只看到固定且可操作的失败阶段；云端已完成时仍保留FC编号以核对用量，不再次调用。
        String text=phase.equals("STORE")?"云端已返回图片，私有图片保存失败；请检查文件存储服务，勿重复提交渲染。":phase.equals("SCAN")?"云端已返回图片，文件安全扫描未完成；请检查本机扫描服务，勿重复提交渲染。":"云端未返回可用图片，请核对FC调用记录、GPU兼容性和实际用量后再重试。";
        verify(jdbc).update(contains("SET status='FAILED',message=?"),eq(text),eq(phase.equals("CLOUD")?"{}":"{\"x-fc-request-id\":\"test-fc-request\"}"),eq(id));
        verify(client,times(1)).render(any());
        if(!phase.equals("STORE"))verifyNoInteractions(store);
        if(phase.equals("CLOUD"))verify(safety,never()).prepare(any());
    }
}
