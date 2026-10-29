package com.runshang.ops.project.files;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.runshang.ops.common.api.ApiResponse;
import com.runshang.ops.common.web.RequestIdFilter;
import jakarta.servlet.*;
import jakarta.servlet.http.*;
import java.io.IOException;
import java.util.Locale;
import java.util.UUID;
import java.util.concurrent.Semaphore;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/** 在 multipart 解析前限制大课件并发，避免同时占用多个 200 MiB 临时文件和扫描/存储字节数组。 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE+50)
public class LargeFileUploadFilter extends OncePerRequestFilter {
    private final Semaphore capacity=new Semaphore(1);
    private final ObjectMapper mapper;
    public LargeFileUploadFilter(ObjectMapper mapper){this.mapper=mapper;}
    @Override protected void doFilterInternal(HttpServletRequest request,HttpServletResponse response,FilterChain chain) throws ServletException,IOException {
        String type=request.getContentType();long length=request.getContentLengthLong();
        boolean large=type!=null && type.toLowerCase(Locale.ROOT).startsWith("multipart/form-data") && (length<0 || length>51L*1024*1024);
        if(!large){chain.doFilter(request,response);return;}
        if(!capacity.tryAcquire()){
            String requestId=UUID.randomUUID().toString();response.setHeader(RequestIdFilter.HEADER_NAME,requestId);
            response.setStatus(429);response.setCharacterEncoding("UTF-8");response.setContentType("application/json");
            mapper.writeValue(response.getOutputStream(),ApiResponse.failure("LARGE_UPLOAD_BUSY","另一个大文件正在处理，请稍后重试。当前文件尚未保存。",null,requestId));return;
        }
        // 额度覆盖解析、扫描、存储及业务保存全过程；认证/CSRF 拒绝和异常同样必须释放。
        try{chain.doFilter(request,response);}finally{capacity.release();}
    }
}
