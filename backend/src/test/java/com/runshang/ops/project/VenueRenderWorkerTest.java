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
    @Test void missingPendingFileDoesNotTriggerCloud() throws Exception { failed("MISSING"); }
    @Test void cachedImageCanFinishAndClearPendingWithoutCloud() throws Exception { failed("SUCCESS"); }
    @Test void cachedImageIsRescannedWithoutASecondCloudCall() throws Exception { failed("RESUME"); }
    @Test void cloudFailureDoesNotStartLocalImageProcessing() throws Exception { failed("CLOUD"); }
    private void failed(String phase) throws Exception {
        var jdbc=mock(JdbcTemplate.class);var client=mock(VenueRenderClient.class);var safety=mock(FileSafety.class);var store=mock(PrivateObjectStore.class);
        var pending=mock(VenueRenderPending.class);var manager=mock(PlatformTransactionManager.class);when(manager.getTransaction(any())).thenReturn(mock(TransactionStatus.class));
        var id=UUID.randomUUID();var actor=UUID.randomUUID();
        when(client.available()).thenReturn(true);when(safety.available()).thenReturn(true);
        when(jdbc.queryForObject(contains("pg_try_advisory"),eq(Boolean.class))).thenReturn(true);
        when(jdbc.queryForObject(contains("status='RUNNING'"),eq(Long.class))).thenReturn(0L);
        when(jdbc.queryForObject(contains("iam_employee"),eq(Long.class),eq(actor))).thenReturn(1L);
        var job=new HashMap<String,Object>(Map.of("id",id,"created_by",actor,"scene","{}"));if(phase.equals("MISSING"))job.put("metadata","{\"localOnly\":true}");
        when(jdbc.queryForList(startsWith("SELECT id,created_by"))).thenReturn(List.of(job));
        var png=new byte[]{1,2,3};when(client.render(any())).thenReturn(new VenueRenderClient.Result(png,Map.of("x-fc-request-id","test-fc-request")));
        when(safety.prepare(any())).thenReturn(new FileSafety.CleanFile("render.png","image/png",png));
        if(phase.equals("CLOUD"))when(client.render(any())).thenThrow(new IllegalStateException("private-provider-body"));
        if(phase.equals("RESUME") || phase.equals("SUCCESS"))when(pending.read(id)).thenReturn(new VenueRenderClient.Result(png,Map.of("x-fc-request-id","test-fc-request")));
        if(phase.equals("SCAN") || phase.equals("RESUME"))when(safety.prepare(any())).thenThrow(new IllegalStateException("private-scanner-detail"));
        if(phase.equals("STORE"))doThrow(new IllegalStateException("private-storage-detail")).when(store).put(anyString(),any(),anyString());
        var worker=new VenueRenderWorker(jdbc,new ObjectMapper(),client,safety,store,manager,pending);worker.tick();worker.stop();
        if(phase.equals("SUCCESS")) {
            verify(client,never()).render(any());verify(pending,never()).save(any(),any());verify(pending).remove(id);
            verify(jdbc).update(contains("SET status='SUCCEEDED',message=''"),eq("resources/venue-renders/"+id+".png"),anyString(),eq("{\"x-fc-request-id\":\"test-fc-request\",\"imageBytes\":3,\"phase\":\"DONE\"}"),eq(id));return;
        }
        if(phase.equals("SCAN")) {
            var order=inOrder(client,pending,safety);order.verify(pending).read(id);order.verify(pending).checkReady();order.verify(client).render(any());order.verify(pending).save(eq(id),any());order.verify(safety).prepare(any());
        }
        // 员工只看到固定且可操作的失败阶段；云端已完成时仍保留FC编号以核对用量，不再次调用。
        String text=phase.equals("MISSING")?"本机暂存图片或目录不可用，请联系管理员检查后重试本机处理。":phase.equals("STORE")?"云端已返回图片，私有图片保存失败；请检查文件存储服务，勿重复提交渲染。":(phase.equals("SCAN") || phase.equals("RESUME"))?"云端已返回图片，文件安全扫描未完成；请检查本机扫描服务，勿重复提交渲染。":"云端未返回可用图片，请核对FC调用记录、GPU兼容性和实际用量后再重试。";
        // 严格核对持久化的诊断字段，重用暂存图片时也应记录实际失败阶段。
        var expectedEvidence=new java.util.LinkedHashMap<String,Object>();
        if(!phase.equals("MISSING") && !phase.equals("CLOUD")) expectedEvidence.put("x-fc-request-id","test-fc-request");
        expectedEvidence.put("failureCode",phase.equals("MISSING")?"IOException":"IllegalStateException");
        expectedEvidence.put("phase",switch(phase){case "MISSING" -> "PREPARE";case "RESUME" -> "SCAN";default -> phase;});
        verify(jdbc).update(contains("SET status='FAILED',message=?"),eq(text),eq(new ObjectMapper().writeValueAsString(expectedEvidence)),eq(id));
        if(phase.equals("RESUME") || phase.equals("MISSING")){verify(client,never()).render(any());verify(pending,never()).save(any(),any());}else verify(client,times(1)).render(any());
        if(!phase.equals("STORE"))verifyNoInteractions(store);
        if(phase.equals("CLOUD") || phase.equals("MISSING"))verify(safety,never()).prepare(any());
    }
}
