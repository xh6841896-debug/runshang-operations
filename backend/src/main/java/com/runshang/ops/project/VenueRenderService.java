package com.runshang.ops.project;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.identity.management.ProjectDirectory;
import com.runshang.ops.project.files.*;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/** 按原场地/活动权限保存任务与快照；短事务入队，断开浏览器不会中止后台作业或丢失历史图片。 */
@Service
public class VenueRenderService {
    public record Input(UUID id,UUID venueId,UUID project,UUID activity,JsonNode document,JsonNode camera,String cameraName) {}
    /** 物品上限只反映一次任务的场景规模，与可提交张数分开。 */
    public record Availability(boolean available,String message,int maxObjects) {
        public Availability(boolean available,String message){this(available,message,VenueRenderClient.MAX_RENDER_OBJECTS);}
    }
    private final VenueVisualAssetService visuals;
    private final TransactionTemplate transaction;
    private final JdbcTemplate jdbc;private final ObjectMapper mapper;private final VenueLayoutService layouts;private final ProjectDirectory directory;
    private final ProjectAudit audit;private final VenueRenderClient client;private final FileSafety safety;private final PrivateObjectStore store;private final int limit;private final VenueRenderPending pending;
    public VenueRenderService(JdbcTemplate jdbc,ObjectMapper mapper,VenueLayoutService layouts,ProjectDirectory directory,ProjectAudit audit,VenueRenderClient client,FileSafety safety,PrivateObjectStore store,@Value("${APP_VENUE_RENDER_JOB_LIMIT:1}") int limit,VenueRenderPending pending,VenueVisualAssetService visuals,PlatformTransactionManager manager) {
        this.jdbc=jdbc;this.mapper=mapper;this.layouts=layouts;this.directory=directory;this.audit=audit;this.client=client;this.safety=safety;this.store=store;this.limit=limit;this.pending=pending;this.visuals=visuals;this.transaction=new TransactionTemplate(manager);
    }
    public boolean available(){return client.available() && safety.available() && limit>0;}
    /** 前端始终保留渲染入口，只返回可操作原因；密钥、云地址与内部配置不对员工暴露。 */
    public Availability availability() {
        if(limit<=0)return new Availability(false,"云端渲染已暂停，请管理员核对实际用量后开放任务额度。");
        if(!client.available())return new Availability(false,"云端渲染尚未配置，请联系管理员。");
        if(!safety.available())return new Availability(false,"文件安全服务暂未就绪，请稍后刷新。");
        if(jdbc.queryForObject("SELECT count(*) FROM venue_render_job",Long.class)>=limit)
            return new Availability(false,"当前渲染额度已用完，请管理员核对实际用量后调整额度。");
        return new Availability(true,"已就绪，可提交当前方案生成一张写实效果图。");
    }
    private void read(UUID venue,UUID project,UUID activity) {
        if(venue==null || (project==null)!=(activity==null))throw new ApiException("VENUE_RENDER_SCOPE","场地与活动范围无效",HttpStatus.BAD_REQUEST);
        if(project==null)layouts.get(venue);else layouts.activity(project,activity,venue);
    }
    @Transactional(propagation=Propagation.NOT_SUPPORTED)
    public Map<String,Object> create(Input input) {
        if(input.id()==null || input.venueId()==null)throw new ApiException("VENUE_RENDER_INVALID","任务和场地编号不能为空",HttpStatus.BAD_REQUEST);
        layouts.authorizeModelAnalysis(input.venueId(),input.project(),input.activity());
        if(!available())throw new ApiException("VENUE_RENDER_UNAVAILABLE","云端渲染尚未配置或文件服务未就绪",HttpStatus.SERVICE_UNAVAILABLE);
        var scene=client.scene(input.document(),input.camera());
        if(input.document().path("objects").findValues("visual").size()>0)visuals.attach((com.fasterxml.jackson.databind.node.ObjectNode)scene,input.venueId(),input.project(),input.activity());
        // 读取私有图片时不持有身份或项目锁；收费入队的短事务内重新核验授权和额度。
        return transaction.execute(status->enqueue(input,scene));
    }
    private Map<String,Object> enqueue(Input input,JsonNode scene) {
        directory.lockForWrite();layouts.authorizeModelAnalysis(input.venueId(),input.project(),input.activity());jdbc.execute("SELECT pg_advisory_xact_lock(712091055)");
        var old=jdbc.queryForList("SELECT created_by,scene::text FROM venue_render_job WHERE id=?",input.id());
        if(!old.isEmpty()) {
            if(!old.getFirst().get("created_by").equals(directory.actor().employeeId()) || !parse(old.getFirst().get("scene")).equals(scene))throw new ApiException("VENUE_RENDER_CONFLICT","任务编号已被使用，请重新读取状态",HttpStatus.CONFLICT);
            return get(input.id());
        }
        if(jdbc.queryForObject("SELECT count(*) FROM venue_render_job",Long.class)>=limit)throw new ApiException("VENUE_RENDER_TRIAL_LIMIT","首轮渲染任务额度已用，请先核对阿里云实际CU用量",HttpStatus.CONFLICT);
        String cameraName=Objects.toString(input.cameraName(),"机位").strip();if(cameraName.length()>60)throw new ApiException("VENUE_RENDER_INVALID","机位名称最多60字",HttpStatus.BAD_REQUEST);
        var metadata=mapper.createObjectNode();metadata.put("cameraName",cameraName);
        try{metadata.put("sceneHash",java.util.HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256").digest(scene.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8))));}catch(java.security.NoSuchAlgorithmException impossible){throw new IllegalStateException(impossible);}
        jdbc.update("INSERT INTO venue_render_job(id,venue_id,project_id,activity_id,created_by,status,scene,metadata) VALUES (?,?,?,?,?,'QUEUED',?::jsonb,?::jsonb)",input.id(),input.venueId(),input.project(),input.activity(),directory.actor().employeeId(),scene.toString(),metadata.toString());
        audit.record("VENUE_RENDER_CREATE","venue_render_job",input.id(),input.project(),"提交一张场地写实渲染",null,Map.of("venueId",input.venueId(),"objects",scene.path("document").path("objects").size()));
        return get(input.id());
    }
    /** 员工明确重试的仅是本机扫描保存；沿用原权限和任务编号，不新增收费任务或增加试用计数。 */
    @Transactional
    public Map<String,Object> resume(UUID id) {
        directory.lockForWrite();jdbc.execute("SELECT pg_advisory_xact_lock(712091055)");
        var job=require(id);layouts.authorizeModelAnalysis((UUID)job.get("venue_id"),(UUID)job.get("project_id"),(UUID)job.get("activity_id"));
        if(!pending.has(id))throw new ApiException("VENUE_RENDER_PENDING_MISSING","该任务没有可恢复图片，请先联系管理员核对原任务",HttpStatus.CONFLICT);
        if(!"FAILED".equals(job.get("status")))return get(id);
        safety.requireAvailable();
        jdbc.update("UPDATE venue_render_job SET status='QUEUED',metadata=COALESCE(metadata,'{}'::jsonb)||jsonb_build_object('localOnly',true),message='等待重新扫描并保存，不再次调用云端',started_at=NULL,finished_at=NULL WHERE id=?",id);
        audit.record("VENUE_RENDER_RESUME","venue_render_job",id,(UUID)job.get("project_id"),"重新扫描已返回图片，不调用云端",null,Map.of("cloudInvoked",false));
        return get(id);
    }
    public List<Map<String,Object>> list(UUID venue,UUID project,UUID activity) {
        read(venue,project,activity);
        return jdbc.queryForList("SELECT id,status,message,created_at AS \"createdAt\",finished_at AS \"finishedAt\",metadata,(object_key IS NOT NULL) AS \"imageAvailable\" FROM venue_render_job WHERE venue_id=? AND project_id IS NOT DISTINCT FROM ?::uuid AND activity_id IS NOT DISTINCT FROM ?::uuid ORDER BY created_at DESC LIMIT 20",venue,project,activity).stream().map(this::view).toList();
    }
    public Map<String,Object> get(UUID id) {return view(require(id));}
    /** 统计仅限已授权场地/活动，图片按私有对象键去重计量；历史未记大小的图片单独计数。 */
    public Map<String,Object> storage(UUID venue,UUID project,UUID activity){
        read(venue,project,activity);
        var result=new LinkedHashMap<String,Object>();
        result.putAll(jdbc.queryForMap("SELECT count(*) AS \"assets\",COALESCE(sum(size_bytes),0) AS \"assetBytes\" FROM venue_visual_asset WHERE venue_id=? AND retired_at IS NULL AND (project_id IS NULL OR (project_id=? AND activity_id=?))",venue,project,activity));
        result.putAll(jdbc.queryForMap("SELECT count(*) AS \"images\",COALESCE(sum(bytes),0) AS \"imageBytes\",count(*) FILTER(WHERE bytes IS NULL) AS \"unknownImages\" FROM (SELECT object_key,max((metadata->>'imageBytes')::bigint) AS bytes FROM venue_render_job WHERE venue_id=? AND project_id IS NOT DISTINCT FROM ?::uuid AND activity_id IS NOT DISTINCT FROM ?::uuid AND status='SUCCEEDED' GROUP BY object_key) images",venue,project,activity));
        return result;
    }
    public String image(UUID id) {
        var job=require(id);
        if(!"SUCCEEDED".equals(job.get("status")))throw new ApiException("VENUE_RENDER_PENDING","渲染图片尚未就绪",HttpStatus.CONFLICT);
        return store.preview(job.get("object_key").toString(),"场地效果图-"+id+".png","image/png");
    }
    /** 每次保存重新鉴权并签发附件下载地址，只读取已扫描结果，不创建新任务或再次调用GPU。 */
    public String download(UUID id) {
        var job=require(id);
        if(!"SUCCEEDED".equals(job.get("status")))throw new ApiException("VENUE_RENDER_PENDING","渲染图片尚未就绪",HttpStatus.CONFLICT);
        return store.sign(job.get("object_key").toString(),"场地效果图-"+id+".png");
    }
    private Map<String,Object> require(UUID id) {
        var rows=jdbc.queryForList("SELECT * FROM venue_render_job WHERE id=?",id);
        if(rows.isEmpty())throw new ApiException("VENUE_RENDER_NOT_FOUND","渲染任务不存在或无权访问",HttpStatus.NOT_FOUND);
        var row=rows.getFirst();read((UUID)row.get("venue_id"),(UUID)row.get("project_id"),(UUID)row.get("activity_id"));return row;
    }
    private Map<String,Object> view(Map<String,Object> row) {
        var view=new LinkedHashMap<String,Object>();for(String key:List.of("id","status","message"))view.put(key,row.get(key));
        view.put("createdAt",row.containsKey("createdAt")?row.get("createdAt"):row.get("created_at"));view.put("finishedAt",row.containsKey("finishedAt")?row.get("finishedAt"):row.get("finished_at"));
        view.put("imageAvailable",row.containsKey("imageAvailable")?row.get("imageAvailable"):row.get("object_key")!=null);
        view.put("canResume","FAILED".equals(row.get("status")) && pending.has((UUID)row.get("id")));
        view.put("metadata",row.get("metadata")==null?null:parse(row.get("metadata")));return view;
    }
    private JsonNode parse(Object value){try{return mapper.readTree(value.toString());}catch(java.io.IOException failure){throw new IllegalStateException("渲染任务记录损坏",failure);}}
}
