package com.runshang.ops.deployment;

import com.runshang.ops.project.files.*;
import java.io.*;
import java.net.URI;
import java.net.http.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.util.*;
import org.springframework.web.multipart.MultipartFile;

/** 目标私有桶的实际验收入口；只上传无业务资料的探针，签名地址和访问密钥绝不写入日志。 */
public final class ProductionFileProbe {
    private ProductionFileProbe() {}
    public static void main(String[] args) throws Exception {
        var config=new FileProperties(true,Boolean.parseBoolean(env("APP_FILES_STORAGE_APPROVED")),
                Long.parseLong(env("APP_FILES_MAX_BYTES")),Set.of(env("APP_FILES_ALLOWED_EXTENSIONS").split(",")),
                env("APP_FILES_ENDPOINT"),env("APP_FILES_REGION"),env("APP_FILES_BUCKET"),env("APP_FILES_ACCESS_KEY"),env("APP_FILES_SECRET_KEY"),
                Boolean.parseBoolean(env("APP_FILES_PATH_STYLE_ACCESS","false")),env("APP_FILES_SCAN_HOST"),3310,30000,
                Integer.parseInt(env("APP_FILES_DOWNLOAD_SECONDS","60")));
        var safety=new FileSafety(config);
        safety.requireAvailable();
        byte[] original="%PDF-1.4\n% synthetic release probe\n%%EOF".getBytes(StandardCharsets.US_ASCII);
        var clean=safety.prepare(new ProbeFile(original));
        var store=new PrivateObjectStore(config,safety);
        var http=HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
        String signed=null;
        for(String prefix:List.of("materials","resources")) {
            // 探针固定在业务前缀下独立目录，可配置生命周期清理；不请求应用账号的删除权限。
            String key=prefix+"/release-probes/"+UUID.randomUUID()+".pdf";
            store.put(key,clean.bytes(),clean.type());
            if(!Arrays.equals(store.read(key,config.maxBytes()),clean.bytes())) fail("私有读取内容不一致");
            signed=store.sign(key,"发布探针.pdf");
            var r=fetch(http,URI.create(signed));
            if(r.statusCode()!=200 || !Arrays.equals(r.body(),clean.bytes())) fail("签名下载内容不一致");
            if(!"AES256".equals(r.headers().firstValue("x-amz-server-side-encryption").orElse("")))
                fail("目标存储未证明AES256服务端加密；须核对该厂商的S3兼容能力");
            var unsigned=new URI(URI.create(signed).getScheme(),null,URI.create(signed).getHost(),URI.create(signed).getPort(),URI.create(signed).getPath(),null,null);
            int anonymous=fetch(http,unsigned).statusCode();
            if(!Set.of(401,403,404).contains(anonymous)) fail("匿名请求未被明确拒绝");
        }
        System.out.println("PASS: 扫描、两个业务前缀的私有读写、匿名拒绝及服务端加密");
        // 真正等待短期签名过期后再请求；不通过修改客户端时间伪造过期测试结果。
        Thread.sleep(Duration.ofSeconds(config.downloadSeconds()+3L).toMillis());
        if(!Set.of(401,403,404).contains(fetch(http,URI.create(signed)).statusCode())) fail("过期签名仍可下载");
        String hash=HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(clean.bytes()));
        System.out.println("{\"status\":\"PASS\",\"privatePrefixes\":2,\"scanAndDownloadIntegrity\":true,\"anonymousRejected\":true,\"serverSideEncryption\":\"AES256\",\"expiredSignatureRejected\":true,\"probeSha256\":\""+hash+"\"}");
    }
    private static HttpResponse<byte[]> fetch(HttpClient client,URI url) throws Exception {
        return client.send(HttpRequest.newBuilder(url).timeout(Duration.ofSeconds(15)).GET().build(),HttpResponse.BodyHandlers.ofByteArray());
    }
    private static String env(String name) {return ProductionMigration.required(name);}
    private static String env(String name,String fallback) {return Optional.ofNullable(System.getenv(name)).filter(v->!v.isBlank()).orElse(fallback);}
    private static void fail(String message) {throw new IllegalStateException(message);}
    /** 固定只读内存样本适配正式上传流程，禁止本探针把内容写到任意服务器路径。 */
    private record ProbeFile(byte[] bytes) implements MultipartFile {
        public String getName(){return "file";}
        public String getOriginalFilename(){return "发布探针.pdf";}
        public String getContentType(){return "application/pdf";}
        public boolean isEmpty(){return bytes.length==0;}
        public long getSize(){return bytes.length;}
        public byte[] getBytes(){return bytes.clone();}
        public InputStream getInputStream(){return new ByteArrayInputStream(bytes);}
        public void transferTo(File target){throw new UnsupportedOperationException("探针禁止落盘");}
    }
}
