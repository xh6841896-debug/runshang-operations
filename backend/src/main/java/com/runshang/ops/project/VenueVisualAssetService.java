package com.runshang.ops.project;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.identity.management.ProjectDirectory;
import com.runshang.ops.project.files.FileSafety;
import com.runshang.ops.project.files.PrivateObjectStore;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.multipart.MultipartFile;

/** 主视觉复用现有扫描、EXIF清理和加密私有存储；只接受图片内容，不接受远程URL、路径或脚本。 */
@Service
public class VenueVisualAssetService {
    private final JdbcTemplate jdbc;private final VenueLayoutService layouts;private final ProjectDirectory directory;
    private final FileSafety safety;private final PrivateObjectStore store;private final ProjectAudit audit;private final TransactionTemplate transaction;
    public VenueVisualAssetService(JdbcTemplate jdbc,VenueLayoutService layouts,ProjectDirectory directory,FileSafety safety,PrivateObjectStore store,ProjectAudit audit,PlatformTransactionManager manager){this.jdbc=jdbc;this.layouts=layouts;this.directory=directory;this.safety=safety;this.store=store;this.audit=audit;this.transaction=new TransactionTemplate(manager);}

    public Map<String,Object> upload(UUID venue,UUID project,UUID activity,MultipartFile image) {
        transaction.executeWithoutResult(tx->layouts.authorizeModelAnalysis(venue,project,activity));
        if(image.getSize()>VenueVisualImage.MAX_UPLOAD_BYTES||!Set.of("image/png","image/jpeg").contains(Objects.toString(image.getContentType(),"")))throw invalid("请选择不超过30MB的PNG或JPG主视觉");
        var clean=safety.prepareVenueVisual(image);
        // 上传支持30MB，超大像素图先受控采样；预览和收费场景另取副本，传输预算不作为上传限制。
        if(clean.bytes().length>VenueVisualImage.MAX_UPLOAD_BYTES)throw invalid("主视觉安全处理后超过30MB，请缩小图片尺寸后上传");
        UUID id=UUID.randomUUID();String key="resources/venue-visuals/"+id;
        final String hash;
        try{hash=HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256").digest(clean.bytes()));}catch(java.security.NoSuchAlgorithmException impossible){throw new IllegalStateException(impossible);}
        store.put(key,clean.bytes(),clean.type());
        UUID kept=null;VenueVisualImage.Image preview;
        try{
            // 编码可能耗时，放在最终写事务的权限复核之前，处理期间撤权不能发布私有图片。
            preview=VenueVisualImage.fit(clean.bytes(),clean.type(),VenueVisualImage.PREVIEW_BYTES);
            // 短事务与素材回收共用身份写锁；相同图片仅在完全相同范围复用，不暴露跨活动素材是否存在。
            kept=transaction.execute(tx->{directory.lockForWrite();layouts.authorizeModelAnalysis(venue,project,activity);
                var existing=jdbc.queryForList("SELECT id FROM venue_visual_asset WHERE venue_id=? AND project_id IS NOT DISTINCT FROM ?::uuid AND activity_id IS NOT DISTINCT FROM ?::uuid AND content_sha256=? AND retired_at IS NULL",venue,project,activity,hash);
                if(!existing.isEmpty()){UUID reused=(UUID)existing.getFirst().get("id");jdbc.update("UPDATE venue_visual_asset SET last_used_at=now() WHERE id=?",reused);return reused;}
                jdbc.update("INSERT INTO venue_visual_asset(id,venue_id,project_id,activity_id,object_key,content_type,size_bytes,created_by,content_sha256) VALUES (?,?,?,?,?,?,?,?,?)",id,venue,project,activity,key,clean.type(),clean.bytes().length,directory.actor().employeeId(),hash);
                audit.record("VENUE_VISUAL_UPLOAD","venue_visual_asset",id,project,"上传场地主视觉",null,Map.of("venueId",venue,"bytes",clean.bytes().length));return id;});
        }finally{if(!id.equals(kept))store.remove(key);}
        return Map.of("id",kept,"url","data:"+preview.mime()+";base64,"+Base64.getEncoder().encodeToString(preview.bytes()));
    }
    public Map<String,Object> preview(UUID venue,UUID project,UUID activity,UUID id) {
        read(venue,project,activity);var row=reference(jdbc,id,venue,project,activity);
        byte[] bytes=store.read((String)row.get("object_key"),VenueVisualImage.MAX_UPLOAD_BYTES);
        var preview=VenueVisualImage.fit(bytes,(String)row.get("content_type"),VenueVisualImage.PREVIEW_BYTES);
        // 存储读取和图片编码结束后再核对读取范围，不能在慢操作前完成最后一次授权。
        read(venue,project,activity);reference(jdbc,id,venue,project,activity);
        return Map.of("url","data:"+preview.mime()+";base64,"+Base64.getEncoder().encodeToString(preview.bytes()));
    }
    private void read(UUID venue,UUID project,UUID activity){
        if((project==null)!=(activity==null))throw invalid("活动和项目须同时指定");
        if(project==null){layouts.get(venue);return;}
        if(!venue.equals(layouts.activity(project,activity,null).venueId()))throw missing();
    }
    /** 正式保存和模板复用均检查素材范围，不能通过粘贴ID把其他活动的主视觉带入当前方案。 */
    static void requireReferences(JdbcTemplate jdbc,JsonNode doc,UUID venue,UUID project,UUID activity){
        for(var item:doc.path("objects"))if(item.has("visual"))reference(jdbc,UUID.fromString(item.path("visual").path("assetId").asText()),venue,project,activity);
    }
    static Map<String,Object> reference(JdbcTemplate jdbc,UUID id,UUID venue,UUID project,UUID activity){
        var rows=jdbc.queryForList("SELECT object_key,content_type,size_bytes FROM venue_visual_asset WHERE id=? AND venue_id=? AND retired_at IS NULL AND (project_id IS NULL OR (project_id=? AND activity_id=?))",id,venue,project,activity);
        if(rows.isEmpty())throw missing();return rows.getFirst();
    }
    /** 收费任务固定保存已授权图片字节，后续签名过期或员工换图不会改变已提交场景。 */
    public void attach(ObjectNode scene,UUID venue,UUID project,UUID activity){
        int total=0;var cached=new HashMap<String,JsonNode>();
        for(var item:scene.path("document").path("objects"))if(item.has("visual")){
            var visual=(ObjectNode)item.path("visual");String id=visual.path("assetId").asText();
            if(!cached.containsKey(id)){
                var row=reference(jdbc,UUID.fromString(id),venue,project,activity);byte[] bytes=store.read((String)row.get("object_key"),VenueVisualImage.MAX_UPLOAD_BYTES);
                var render=VenueVisualImage.fit(bytes,(String)row.get("content_type"),VenueVisualImage.RENDER_BYTES);
                var asset=scene.objectNode();asset.put("image",Base64.getEncoder().encodeToString(render.bytes()));asset.put("mime",render.mime());cached.put(id,asset);
            }
            total+=cached.get(id).path("image").asText().length()*3/4;
            if(total>4_000_000)throw invalid("本次主视觉总大小超过4MB，请减少图片或压缩后再提交");
            visual.remove("assetId");visual.setAll((ObjectNode)cached.get(id));
        }
        // 存储可能较慢，收费入队前再次校验当前员工、项目和活动编辑范围。
        layouts.authorizeModelAnalysis(venue,project,activity);
    }
    private static ApiException invalid(String text){return new ApiException("VENUE_VISUAL_INVALID",text,HttpStatus.BAD_REQUEST);}
    private static ApiException missing(){return new ApiException("VENUE_VISUAL_NOT_FOUND","主视觉不存在或不属于当前场地与活动",HttpStatus.NOT_FOUND);}
}
