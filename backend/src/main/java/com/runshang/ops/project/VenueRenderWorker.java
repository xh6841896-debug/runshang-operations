package com.runshang.ops.project;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.runshang.ops.project.files.*;
import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import java.io.*;
import java.nio.file.Files;
import java.security.MessageDigest;
import java.util.*;
import java.util.concurrent.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.multipart.MultipartFile;

/** 专用单线程只处理持久化队列；短事务领取、事务外等待FC，重启或超时不自动重投收费任务。 */
@Component
public class VenueRenderWorker {
    private final JdbcTemplate jdbc;private final ObjectMapper mapper;private final VenueRenderClient client;private final FileSafety safety;private final PrivateObjectStore store;private final VenueRenderPending pending;
    private final TransactionTemplate transaction;private final ScheduledExecutorService worker=Executors.newSingleThreadScheduledExecutor(r->{var thread=new Thread(r,"venue-render-worker");thread.setDaemon(true);return thread;});
    private static final org.slf4j.Logger log=org.slf4j.LoggerFactory.getLogger(VenueRenderWorker.class);
    public VenueRenderWorker(JdbcTemplate jdbc,ObjectMapper mapper,VenueRenderClient client,FileSafety safety,PrivateObjectStore store,PlatformTransactionManager manager,VenueRenderPending pending){this.jdbc=jdbc;this.mapper=mapper;this.client=client;this.safety=safety;this.store=store;this.pending=pending;this.transaction=new TransactionTemplate(manager);}
    @PostConstruct void start(){worker.scheduleWithFixedDelay(()->{try{tick();}catch(RuntimeException failure){log.warn("场地渲染队列暂不可读取，请检查数据库和文件服务");}},3,3,TimeUnit.SECONDS);}
    @PreDestroy void stop(){worker.shutdownNow();}
    void tick() {
        if(!client.available() || !safety.available())return;
        var job=transaction.execute(status->{
            if(!Boolean.TRUE.equals(jdbc.queryForObject("SELECT pg_try_advisory_xact_lock(712091055)",Boolean.class)))return null;
            // 网络结果不确定时宁可人工核对FC记录，绝不能恢复后自动产生第二张收费渲染。
            jdbc.update("UPDATE venue_render_job SET status='FAILED',message='任务结果未确认，请核对FC记录后再重试',finished_at=now() WHERE status='RUNNING' AND started_at<now()-interval '8 minutes'");
            if(jdbc.queryForObject("SELECT count(*) FROM venue_render_job WHERE status='RUNNING'",Long.class)>0)return null;
            var jobs=jdbc.queryForList("SELECT id,created_by,scene::text,metadata::text FROM venue_render_job WHERE status='QUEUED' ORDER BY created_at,id LIMIT 1 FOR UPDATE");
            if(jobs.isEmpty())return null;
            var selected=jobs.getFirst();jdbc.update("UPDATE venue_render_job SET status='RUNNING',started_at=now() WHERE id=?",selected.get("id"));return selected;
        });
        if(job==null)return;
        UUID id=(UUID)job.get("id");
        String phase="PREPARE";var evidence=new LinkedHashMap<String,Object>();
        try {
            progress(id,"PREPARE");
            // 保留机位名和不可变场景版本，图片历史可区分拍摄位置与修改前后的方案。
            if(job.get("metadata")!=null){var metadata=mapper.readTree(job.get("metadata").toString());for(String key:List.of("cameraName","sceneHash"))if(metadata.has(key))evidence.put(key,metadata.path(key).asText());}
            if(jdbc.queryForObject("SELECT count(*) FROM iam_employee e JOIN iam_department d ON d.id=e.department_id WHERE e.id=? AND e.status='ACTIVE' AND d.status='ACTIVE'",Long.class,job.get("created_by"))!=1)throw new IllegalStateException("提交者已停用，未调用云端渲染");
            boolean localOnly=job.get("metadata")!=null && mapper.readTree(job.get("metadata").toString()).path("localOnly").asBoolean();
            var result=pending.read(id);
            // 本机恢复任务即使暂存被移动或配置失效，也绝不退回收费渲染。
            if(localOnly && result==null)throw new IOException("Pending image missing");
            if(result==null) {
                pending.checkReady();phase="CLOUD";progress(id,phase);result=client.render(mapper.readTree(job.get("scene").toString()));
                evidence.putAll(result.metadata());phase="CACHE";progress(id,phase);pending.save(id,result);
            } else evidence.putAll(result.metadata());
            phase="SCAN";progress(id,phase);
            var clean=safety.prepare(new GeneratedPng(result.png()));
            String hash=HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(clean.bytes()));
            // 仅在同一场地/活动范围内复用已扫描的相同图片，历史任务和成功图片继续保留。
            var duplicate=jdbc.queryForList("SELECT old.object_key FROM venue_render_job old JOIN venue_render_job submitted ON submitted.id=? AND old.venue_id=submitted.venue_id AND old.project_id IS NOT DISTINCT FROM submitted.project_id AND old.activity_id IS NOT DISTINCT FROM submitted.activity_id WHERE old.status='SUCCEEDED' AND old.image_sha256=? ORDER BY old.created_at,old.id LIMIT 1",id,hash);
            String key=duplicate.isEmpty()?"resources/venue-renders/"+id+".png":duplicate.getFirst().get("object_key").toString();
            phase="STORE";progress(id,phase);if(duplicate.isEmpty())store.put(key,clean.bytes(),clean.type());
            evidence.put("imageBytes",clean.bytes().length);
            phase="SAVE";progress(id,phase);evidence.put("phase","DONE");transaction.executeWithoutResult(status->{
                jdbc.update("UPDATE venue_render_job SET status='SUCCEEDED',message='',object_key=?,image_sha256=?,metadata=?::jsonb,finished_at=now() WHERE id=? AND status='RUNNING'",key,hash,json(evidence),id);
                audit(id,"VENUE_RENDER_COMPLETE","后台完成渲染并保存私有图片",json(Map.of("imageSha256",hash)));
            });
            try{pending.remove(id);}catch(IOException cleanup){log.warn("场地渲染已保存，暂存清理待处理 job={}",id);}
        }catch(Exception failure){
            // 区分已发生的云端、扫描和存储失败；仅保留白名单元数据，不把异常正文、凭据或场地内容暴露给员工。
            String message=switch(phase) {
                case "PREPARE" -> "本机暂存图片或目录不可用，请联系管理员检查后重试本机处理。";
                case "CACHE" -> "云端已返回图片，但暂存失败；请联系管理员核对存储空间，勿重复提交渲染。";
                case "SCAN" -> "云端已返回图片，文件安全扫描未完成；请检查本机扫描服务，勿重复提交渲染。";
                case "STORE" -> "云端已返回图片，私有图片保存失败；请检查文件存储服务，勿重复提交渲染。";
                case "SAVE" -> "图片处理后任务状态保存失败；请联系管理员核对记录，勿重复提交渲染。";
                default -> "云端未返回可用图片，请核对FC调用记录、GPU兼容性和实际用量后再重试。";
            };
            String failedPhase=phase;
            // 仅记录稳定业务错误码，不输出第三方异常正文、图像或凭据。
            String code=failure instanceof com.runshang.ops.common.exception.ApiException api?api.code():failure.getClass().getSimpleName();
            evidence.put("failureCode",code);evidence.put("phase",phase);
            log.warn("场地渲染失败 job={} phase={} code={}",id,phase,code);
            transaction.executeWithoutResult(status->{jdbc.update("UPDATE venue_render_job SET status='FAILED',message=?,metadata=COALESCE(metadata,'{}'::jsonb)||?::jsonb,finished_at=now() WHERE id=? AND status='RUNNING'",message,json(evidence),id);audit(id,"VENUE_RENDER_FAILED","渲染未完成，未自动重试",json(Map.of("phase",failedPhase)));});
        }
    }
    /** 持久化实际阶段供轮询展示，保留已有元数据；进度写入不会重投任务或扩大权限。 */
    private void progress(UUID id,String phase){jdbc.update("UPDATE venue_render_job SET metadata=COALESCE(metadata,'{}'::jsonb)||?::jsonb WHERE id=? AND status='RUNNING'",json(Map.of("phase",phase)),id);}
    private String json(Object value){try{return mapper.writeValueAsString(value);}catch(java.io.IOException failure){throw new IllegalStateException("渲染元数据无效",failure);}}
    private void audit(UUID id,String action,String reason,String after) {
        jdbc.update("INSERT INTO business_audit_log(department_id,project_id,action,resource_type,resource_id,request_id,reason,after_data) SELECT e.department_id,j.project_id,?,'venue_render_job',j.id::text,j.id::text,?,?::jsonb FROM venue_render_job j JOIN iam_employee e ON e.id=j.created_by WHERE j.id=?",action,reason,after,id);
    }
    /** 生成图片仍经过现有恶意内容扫描和图片重编码，再进入加密私有桶。 */
    private record GeneratedPng(byte[] bytes) implements MultipartFile {
        public String getName(){return "render";}public String getOriginalFilename(){return "render.png";}public String getContentType(){return "image/png";}
        public boolean isEmpty(){return bytes.length==0;}public long getSize(){return bytes.length;}public byte[] getBytes(){return bytes;}
        public InputStream getInputStream(){return new ByteArrayInputStream(bytes);}public void transferTo(File target)throws IOException{Files.write(target.toPath(),bytes);}
    }
}
