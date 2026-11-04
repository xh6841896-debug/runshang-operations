package com.runshang.ops.project;

import jakarta.servlet.*;
import jakarta.servlet.http.*;
import java.io.*;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/** 公开答卷在 JSON 解析前限制为 512 KiB；分块传输同样计数，防止大请求占满内存。 */
@Component @Order(20)
public class PublicSurveyBodyFilter extends OncePerRequestFilter {
 private static final int LIMIT=512*1024;
 @Override protected boolean shouldNotFilter(HttpServletRequest request){return !request.getMethod().equals("POST")||!request.getRequestURI().startsWith("/api/v1/public/surveys/");}
 @Override protected void doFilterInternal(HttpServletRequest request,HttpServletResponse response,FilterChain chain) throws ServletException,IOException {
  if(request.getContentLengthLong()>LIMIT){response.setStatus(413);response.setContentType("application/json;charset=UTF-8");response.getWriter().write("{\"code\":\"SURVEY_BODY_LIMIT\",\"message\":\"答卷内容过大，请缩短文本后重试\"}");return;}
  chain.doFilter(new HttpServletRequestWrapper(request){
   private ServletInputStream limited;
   @Override public ServletInputStream getInputStream() throws IOException {
    if(limited==null){var source=super.getInputStream();limited=new ServletInputStream(){
     private int received;
     private void count(int size) throws IOException{if(size>0&&(received+=size)>LIMIT)throw new IOException("答卷超过允许大小");}
     @Override public int read() throws IOException{int value=source.read();if(value>=0)count(1);return value;}
     @Override public int read(byte[] bytes,int offset,int length) throws IOException{int size=source.read(bytes,offset,Math.min(length,LIMIT-received+1));count(size);return size;}
     @Override public boolean isFinished(){return source.isFinished();}
     @Override public boolean isReady(){return source.isReady();}
     @Override public void setReadListener(ReadListener listener){source.setReadListener(listener);}
    };}return limited;
   }
   @Override public BufferedReader getReader() throws IOException{return new BufferedReader(new InputStreamReader(getInputStream(),java.nio.charset.StandardCharsets.UTF_8));}
  },response);
 }
}
