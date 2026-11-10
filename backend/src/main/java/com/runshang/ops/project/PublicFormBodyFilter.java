package com.runshang.ops.project;

import jakarta.servlet.*;
import jakarta.servlet.http.*;
import java.io.*;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/** 公开表单在解析前限制请求体；报名额度覆盖 20 人、40 字段以及 JSON 转义后的合法上界。 */
@Component @Order(20)
public class PublicFormBodyFilter extends OncePerRequestFilter {
 private static final int SURVEY_LIMIT=512*1024, REGISTRATION_LIMIT=12*1024*1024;
 @Override protected boolean shouldNotFilter(HttpServletRequest request){
  String path=request.getRequestURI();
  return !request.getMethod().equals("POST")||!(path.startsWith("/api/v1/public/surveys/")||path.startsWith("/api/v1/public/registrations/"));
 }
 @Override protected void doFilterInternal(HttpServletRequest request,HttpServletResponse response,FilterChain chain) throws ServletException,IOException {
  boolean registration=request.getRequestURI().startsWith("/api/v1/public/registrations/");
  int limit=registration?(request.getRequestURI().endsWith("/receipt")?1024:REGISTRATION_LIMIT):SURVEY_LIMIT;
  if(request.getContentLengthLong()>limit){
   response.setStatus(413);response.setContentType("application/json;charset=UTF-8");
   response.getWriter().write(registration?"{\"code\":\"REGISTRATION_BODY_LIMIT\",\"message\":\"报名资料超过允许大小，请核对后重试\"}":"{\"code\":\"SURVEY_BODY_LIMIT\",\"message\":\"答卷内容过大，请缩短文本后重试\"}");return;
  }
  chain.doFilter(new HttpServletRequestWrapper(request){
   private ServletInputStream limited;
   @Override public ServletInputStream getInputStream() throws IOException {
    if(limited==null){var source=super.getInputStream();limited=new ServletInputStream(){
     private int received;
     private void count(int size) throws IOException{if(size>0&&(received+=size)>limit)throw new IOException("公开表单超过允许大小");}
     @Override public int read() throws IOException{int value=source.read();if(value>=0)count(1);return value;}
     @Override public int read(byte[] bytes,int offset,int length) throws IOException{int size=source.read(bytes,offset,Math.min(length,limit-received+1));count(size);return size;}
     @Override public boolean isFinished(){return source.isFinished();}
     @Override public boolean isReady(){return source.isReady();}
     @Override public void setReadListener(ReadListener listener){source.setReadListener(listener);}
    };}return limited;
   }
   @Override public BufferedReader getReader() throws IOException{return new BufferedReader(new InputStreamReader(getInputStream(),java.nio.charset.StandardCharsets.UTF_8));}
  },response);
 }
}
