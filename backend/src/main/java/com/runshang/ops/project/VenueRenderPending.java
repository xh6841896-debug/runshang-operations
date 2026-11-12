package com.runshang.ops.project;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.nio.file.*;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/** 已收费返回的图片先暂存于服务器专用私有目录；扫描完成前不提供下载或预览，失败不再调用GPU。 */
@Component
public class VenueRenderPending {
    private final ObjectMapper mapper;private final Path directory;
    public VenueRenderPending(ObjectMapper mapper,@Value("${APP_VENUE_RENDER_PENDING_DIRECTORY:}") String directory) {
        this.mapper=mapper;this.directory=directory.isBlank()?null:Path.of(directory).toAbsolutePath().normalize();
    }
    /** 部署方预先建立仅服务账号可访问的目录；配置错误在收费调用之前阻止任务。 */
    void checkReady() throws IOException {
        if(directory!=null && (!Files.isDirectory(directory) || !Files.isWritable(directory)))throw new IOException("Pending directory unavailable");
    }
    boolean has(UUID id){return directory!=null && Files.isRegularFile(path(id));}
    VenueRenderClient.Result read(UUID id)throws IOException {
        if(!has(id))return null;
        // 原响应最多12MB，Base64和白名单元数据合计不超过此上限，避免损坏暂存文件无限占用内存。
        try(var input=Files.newInputStream(path(id))) {
            byte[] bytes=input.readNBytes(16_100_001);if(bytes.length>16_100_000)throw new IOException("Pending image too large");
            return mapper.readValue(bytes,VenueRenderClient.Result.class);
        }
    }
    void save(UUID id,VenueRenderClient.Result result)throws IOException {
        if(directory!=null)Files.write(path(id),mapper.writeValueAsBytes(result),StandardOpenOption.CREATE_NEW);
    }
    void remove(UUID id)throws IOException {if(directory!=null)Files.deleteIfExists(path(id));}
    private Path path(UUID id){return directory.resolve(id+".json");}
}
