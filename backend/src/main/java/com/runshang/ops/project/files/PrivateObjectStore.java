package com.runshang.ops.project.files;

import com.runshang.ops.common.exception.ApiException;
import java.net.URI;
import java.time.Duration;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.S3Configuration;
import software.amazon.awssdk.services.s3.model.*;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;
import software.amazon.awssdk.services.s3.presigner.model.GetObjectPresignRequest;

/** S3 对象只使用服务端随机键，签名不入日志；ACL、HTTPS 和加密不能替代部署时的桶策略复核。 */
@Component
public class PrivateObjectStore {
    private final FileProperties config;
    private final FileSafety safety;
    public PrivateObjectStore(FileProperties config,FileSafety safety) { this.config=config; this.safety=safety; }
    private StaticCredentialsProvider credentials() { return StaticCredentialsProvider.create(AwsBasicCredentials.create(config.accessKey(),config.secretKey())); }
    private S3Client sharedClient;
    private S3Presigner sharedSigner;
    // 复用连接池和签名器，避免逐文件重建 HTTP/TLS 连接；容器关闭时统一释放。
    private synchronized S3Client client() {
        safety.requireAvailable();
        if(sharedClient==null) sharedClient=S3Client.builder().endpointOverride(URI.create(config.endpoint())).region(Region.of(config.region())).credentialsProvider(credentials())
                .serviceConfiguration(S3Configuration.builder().pathStyleAccessEnabled(config.pathStyleAccess()).build())
                .overrideConfiguration(c -> c.apiCallTimeout(Duration.ofSeconds(30)).apiCallAttemptTimeout(Duration.ofSeconds(15))).build();
        return sharedClient;
    }
    private synchronized S3Presigner signer() {
        if(sharedSigner==null) sharedSigner=S3Presigner.builder().endpointOverride(URI.create(config.endpoint())).region(Region.of(config.region())).credentialsProvider(credentials())
            .serviceConfiguration(S3Configuration.builder().pathStyleAccessEnabled(config.pathStyleAccess()).build()).build();
        return sharedSigner;
    }
    @jakarta.annotation.PreDestroy
    synchronized void close(){if(sharedClient!=null)sharedClient.close();if(sharedSigner!=null)sharedSigner.close();}
    public void put(String key,byte[] bytes,String type) {
        try {
            client().putObject(PutObjectRequest.builder().bucket(config.bucket()).key(key).contentType(type)
                    // 桶策略承担私有边界；不发送对象 ACL，兼容已禁用 ACL 的托管桶，同时要求加密且禁止覆盖随机键。
                    .serverSideEncryption(ServerSideEncryption.AES256).ifNoneMatch("*").build(),RequestBody.fromBytes(bytes));
        } catch (software.amazon.awssdk.core.exception.SdkException e) { unavailable(); }
    }
    public byte[] read(String key,long maximum) {
        try (var input=client().getObject(GetObjectRequest.builder().bucket(config.bucket()).key(key).build())) {
            byte[] bytes=input.readNBytes((int)maximum+1);
            if (bytes.length>maximum) throw new ApiException("ARCHIVE_SIZE_LIMIT","材料包超过允许大小，请拆分导出",HttpStatus.BAD_REQUEST);
            return bytes;
        } catch (java.io.IOException | software.amazon.awssdk.core.exception.SdkException e) { unavailable(); return new byte[0]; }
    }
    /** 只能使用服务端回收记录的对象键；调用方确认没有其他可恢复引用后才物理释放。 */
    public void remove(String key) {
        try { client().deleteObject(DeleteObjectRequest.builder().bucket(config.bucket()).key(key).build()); }
        catch (software.amazon.awssdk.core.exception.SdkException e) { unavailable(); }
    }
    public String sign(String key,String filename) { return signed(key,filename,"application/octet-stream",false); }
    /** 仅已扫描并重新编码的 PNG/JPEG 可内联预览，文档与其他格式仍强制下载。 */
    public String preview(String key,String filename,String type) {
        if (!java.util.Set.of("image/png","image/jpeg").contains(type))
            throw new ApiException("PREVIEW_UNSUPPORTED","该文件请下载查看",HttpStatus.BAD_REQUEST);
        return signed(key,filename,type,true);
    }
    private String signed(String key,String filename,String type,boolean inline) {
        safety.requireAvailable();
        try {
            return signer().presignGetObject(GetObjectPresignRequest.builder().signatureDuration(Duration.ofSeconds(config.downloadSeconds()))
                    .getObjectRequest(GetObjectRequest.builder().bucket(config.bucket()).key(key).responseContentType(type)
                        .responseContentDisposition((inline ? ContentDisposition.inline() : ContentDisposition.attachment()).filename(filename,java.nio.charset.StandardCharsets.UTF_8).build().toString()).build()).build()).url().toString();
        } catch (software.amazon.awssdk.core.exception.SdkException e) { unavailable(); return ""; }
    }
    private void unavailable() { throw new ApiException("OBJECT_STORE_UNAVAILABLE","私有文件服务暂不可用，请稍后重试",HttpStatus.SERVICE_UNAVAILABLE); }
}
