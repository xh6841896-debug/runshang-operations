package com.runshang.ops.race;

import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.identity.management.ProjectDirectory;
import com.runshang.ops.project.files.*;
import java.security.MessageDigest;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.multipart.MultipartFile;

/** 两侧主视觉各自保存；上传复用统一扫描与图片重编码，播放端经场次授权后取得短时私有预览地址。 */
@Service
@PreAuthorize("hasAuthority('race:read')")
public class RaceFileService {
    private final RaceService races;
    private final ProjectDirectory directory;
    private final JdbcTemplate jdbc;
    private final FileSafety safety;
    private final PrivateObjectStore store;
    private final FileProperties properties;
    private final TransactionTemplate transactions;
    public RaceFileService(RaceService races,ProjectDirectory directory,JdbcTemplate jdbc,FileSafety safety,PrivateObjectStore store,FileProperties properties,PlatformTransactionManager manager) {
        this.races=races; this.directory=directory; this.jdbc=jdbc; this.safety=safety; this.store=store; this.properties=properties; this.transactions=new TransactionTemplate(manager);
    }
    public Map<String,Object> policy() { return safety.publicPolicy(); }
    @PreAuthorize("hasAuthority('race:read') and hasAuthority('race:manage')")
    public Map<String,Object> upload(UUID race,String screen,long revision,MultipartFile file) {
        if (!Set.of("left","right").contains(screen)) throw new ApiException("RACE_SCREEN","请选择 1 或 3 号屏",HttpStatus.BAD_REQUEST);
        if (!Set.of("image/png","image/jpeg").contains(Objects.toString(file.getContentType(),""))) throw new ApiException("RACE_IMAGE_TYPE","主视觉请选择 PNG 或 JPG 图片",HttpStatus.BAD_REQUEST);
        transactions.executeWithoutResult(tx->races.lockManage(race));
        // 扫描和存储在数据库短事务外执行，发布引用前再复核修订号，不能覆盖扫描期间的计分。
        // 复用既有 resources/* 私有存储授权，在独立子目录隔离赛事图片，避免扩大全桶权限。
        var clean=safety.prepare(file); UUID id=UUID.randomUUID(); String key="resources/races/"+race+"/"+id;
        store.put(key,clean.bytes(),clean.type());
        return transactions.execute(tx->{
            races.lockManage(race);
            jdbc.update("INSERT INTO race_background(id,race_id,screen,object_key,filename,content_type,size_bytes,sha256,uploaded_by) VALUES (?,?,?,?,?,?,?,?,?)",id,race,screen,key,clean.name(),clean.type(),clean.bytes().length,hash(clean.bytes()),directory.actor().employeeId());
            return races.background(race,screen,id,revision);
        });
    }
    public Map<String,Object> preview(UUID race,UUID file) {
        races.detail(race);
        var rows=jdbc.queryForList("SELECT object_key,filename,content_type FROM race_background WHERE id=? AND race_id=?",file,race);
        if (rows.isEmpty()) throw new ApiException("RACE_BACKGROUND_NOT_FOUND","背景文件不存在",HttpStatus.NOT_FOUND);
        var row=rows.getFirst();
        return Map.of("url",store.preview((String)row.get("object_key"),(String)row.get("filename"),(String)row.get("content_type")),"expiresIn",properties.downloadSeconds());
    }
    private String hash(byte[] bytes) { try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes)); } catch (java.security.NoSuchAlgorithmException e) { throw new IllegalStateException(e); } }
}
