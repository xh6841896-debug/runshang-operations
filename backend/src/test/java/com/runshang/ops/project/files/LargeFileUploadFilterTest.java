package com.runshang.ops.project.files;

import static org.assertj.core.api.Assertions.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.ServletException;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicBoolean;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.*;

/** 通过实际过滤链并发验证额度，不分配巨型数组，也不绕过应用中的认证或扫描校验。 */
class LargeFileUploadFilterTest {
    private final LargeFileUploadFilter filter=new LargeFileUploadFilter(new ObjectMapper().findAndRegisterModules());
    private MockHttpServletRequest request(long size){
        var request=new MockHttpServletRequest(){@Override public long getContentLengthLong(){return size;}};
        request.setMethod("POST");request.setContentType("multipart/form-data; boundary=probe");return request;
    }
    @Test void concurrentLargeUploadIsRejectedButSmallUploadStillRuns() throws Exception {
        var entered=new CountDownLatch(1);var release=new CountDownLatch(1);
        try(var executor=Executors.newSingleThreadExecutor()){
            // 首次 JSON 序列化会初始化 Jackson 模块；夹具等待留出冷启动时间，不把机器负载误判为并发错误。
            var first=executor.submit(()->{try{filter.doFilter(request(200L*1024*1024),new MockHttpServletResponse(),(req,res)->{entered.countDown();try{if(!release.await(30,TimeUnit.SECONDS))throw new ServletException("夹具未释放");}catch(InterruptedException error){Thread.currentThread().interrupt();throw new ServletException(error);}});}catch(Exception error){throw new RuntimeException(error);}});
            try{
                assertThat(entered.await(5,TimeUnit.SECONDS)).isTrue();var rejected=new MockHttpServletResponse();
                filter.doFilter(request(-1),rejected,(req,res)->{throw new AssertionError("第二个大文件不能进入解析链");});
                assertThat(rejected.getStatus()).isEqualTo(429);assertThat(rejected.getContentAsString()).contains("LARGE_UPLOAD_BUSY","当前文件尚未保存");
                var small=new AtomicBoolean();filter.doFilter(request(1024),new MockHttpServletResponse(),(req,res)->small.set(true));assertThat(small).isTrue();
            }finally{release.countDown();}
            first.get(5,TimeUnit.SECONDS);
        }
        var next=new AtomicBoolean();filter.doFilter(request(200L*1024*1024),new MockHttpServletResponse(),(req,res)->next.set(true));assertThat(next).isTrue();
    }
    @Test void failureReleasesLargeUploadBudget() throws Exception {
        assertThatThrownBy(()->filter.doFilter(request(200L*1024*1024),new MockHttpServletResponse(),(req,res)->{throw new ServletException("合成失败");})).isInstanceOf(ServletException.class);
        var next=new AtomicBoolean();filter.doFilter(request(200L*1024*1024),new MockHttpServletResponse(),(req,res)->next.set(true));assertThat(next).isTrue();
    }
}
