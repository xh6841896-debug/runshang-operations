package com.runshang.ops.project;

import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.runshang.ops.project.files.*;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.SimpleTransactionStatus;

/** 检查真实处理器的阶段顺序；云端、存储和扫描均为边界替身，不产生付费任务。 */
class VenueRenderProgressTest {
    @Test void durablePhasesFollowActualWorkAndSuccessKeepsOneCloudCall()throws Exception{
        var jdbc=mock(JdbcTemplate.class);var client=mock(VenueRenderClient.class);var safety=mock(FileSafety.class);
        var store=mock(PrivateObjectStore.class);var pending=mock(VenueRenderPending.class);var manager=mock(PlatformTransactionManager.class);
        when(manager.getTransaction(any())).thenReturn(new SimpleTransactionStatus());
        UUID id=UUID.randomUUID(),employee=UUID.randomUUID();
        when(client.available()).thenReturn(true);when(safety.available()).thenReturn(true);
        when(jdbc.queryForObject(contains("pg_try_advisory"),eq(Boolean.class))).thenReturn(true);
        when(jdbc.queryForObject(contains("status='RUNNING'"),eq(Long.class))).thenReturn(0L);
        when(jdbc.queryForObject(contains("iam_employee"),eq(Long.class),eq(employee))).thenReturn(1L);
        when(jdbc.queryForList(contains("status='QUEUED'"))).thenReturn(List.of(Map.of("id",id,"created_by",employee,"scene","{}","metadata","{}")));
        when(client.render(any())).thenReturn(new VenueRenderClient.Result(new byte[]{1,2,3},Map.of()));
        when(safety.prepare(any())).thenReturn(new FileSafety.CleanFile("render.png","image/png",new byte[]{1,2,3}));
        var worker=new VenueRenderWorker(jdbc,new ObjectMapper(),client,safety,store,manager,pending);worker.tick();worker.stop();
        var order=inOrder(jdbc,client,safety,store);
        order.verify(jdbc).update(contains("SET metadata="),eq("{\"phase\":\"CLOUD\"}"),eq(id));
        order.verify(client).render(any());
        order.verify(jdbc).update(contains("SET metadata="),eq("{\"phase\":\"SCAN\"}"),eq(id));
        order.verify(safety).prepare(any());
        order.verify(jdbc).update(contains("SET metadata="),eq("{\"phase\":\"STORE\"}"),eq(id));
        order.verify(store).put(anyString(),any(byte[].class),eq("image/png"));
        verify(jdbc).update(contains("SET status='SUCCEEDED'"),anyString(),anyString(),contains("\"phase\":\"DONE\""),eq(id));
        verify(client,times(1)).render(any());
    }
}
