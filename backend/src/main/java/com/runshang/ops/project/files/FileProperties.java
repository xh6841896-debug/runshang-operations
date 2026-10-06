package com.runshang.ops.project.files;

import java.util.Set;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/** 上传默认关闭；正式允许类型、容量及受维护私有存储审批必须由部署配置显式提供。 */
@ConfigurationProperties("app.files")
public record FileProperties(@DefaultValue("false") boolean enabled,
        @DefaultValue("false") boolean storageApproved,
        @DefaultValue("0") long maxBytes,@DefaultValue Set<String> allowedExtensions,
        @DefaultValue("") String endpoint,@DefaultValue("") String region,@DefaultValue("") String bucket,
        @DefaultValue("") String accessKey,@DefaultValue("") String secretKey,
        // 托管 S3 默认使用虚拟主机地址；本机兼容服务必须显式选择路径式，客户端与签名器保持一致。
        @DefaultValue("false") boolean pathStyleAccess,
        @DefaultValue("") String scanHost,@DefaultValue("3310") int scanPort,
        @DefaultValue("15000") int scanTimeoutMillis,@DefaultValue("60") int downloadSeconds) {}
