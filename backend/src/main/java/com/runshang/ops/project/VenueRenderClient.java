package com.runshang.ops.project;

import com.aliyun.tea.TeaRequest;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.runshang.ops.common.exception.ApiException;
import java.io.IOException;
import java.net.URI;
import java.net.http.*;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

/** 云端地址和令牌仅来自服务端配置；禁止跳转，不发送原始场地图纸、名单或桌签文字，主视觉由服务端授权后附入。 */
@Component
public class VenueRenderClient {
    private final ObjectMapper mapper;
    private final String endpoint,token,accessKeyId,accessKeySecret,securityToken;
    // 单次提交的物品数与云端 contract.py 对齐，独立于布局编辑上限和可用任务额度。
    static final int MAX_RENDER_OBJECTS=600;
    private final HttpClient client=HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).followRedirects(HttpClient.Redirect.NEVER).build();
    public record Result(byte[] png,Map<String,Object> metadata) {}
    public VenueRenderClient(ObjectMapper mapper,@Value("${APP_VENUE_RENDER_ENDPOINT:}") String endpoint,@Value("${APP_VENUE_RENDER_TOKEN:}") String token,
            @Value("${ALIBABA_CLOUD_ACCESS_KEY_ID:}") String accessKeyId,@Value("${ALIBABA_CLOUD_ACCESS_KEY_SECRET:}") String accessKeySecret,
            @Value("${ALIBABA_CLOUD_SECURITY_TOKEN:}") String securityToken) {
        this.mapper=mapper;this.endpoint=endpoint.strip();this.token=token.strip();
        this.accessKeyId=accessKeyId.strip();this.accessKeySecret=accessKeySecret.strip();this.securityToken=securityToken.strip();
    }
    public boolean available() {
        try {var uri=URI.create(endpoint);return token.length()>=32 && !accessKeyId.isEmpty() && !accessKeySecret.isEmpty() && "https".equals(uri.getScheme()) && uri.getHost()!=null && uri.getUserInfo()==null && uri.getQuery()==null && uri.getFragment()==null && uri.getPath().endsWith("/render");}
        catch(IllegalArgumentException failure){return false;}
    }
    /** 保留实际米制轮廓、墙段、物品与转角，白名单之外的个人资料和任意模型字段不会进入快照。 */
    JsonNode scene(JsonNode document,JsonNode camera) {
        var doc=VenueLayoutDocument.validate(document);
        if(doc.path("room").path("estimated").asBoolean() || !doc.path("room").has("geometry")) throw invalid("请先校准并应用场地底图");
        var result=mapper.createObjectNode();var safe=result.putObject("document");safe.put("schemaVersion",1);
        var room=safe.putObject("room");for(String key:List.of("width","length","height","estimated","geometry","appearance"))if(doc.path("room").has(key))room.set(key,doc.path("room").path(key));
        var objects=safe.putArray("objects");
        for(var item:doc.path("objects")) {
            // 桌签只留在本机方案。按实际进入渲染快照的物品计数，避免把排除的桌签占用额度。
            if(item.path("type").asText().equals("NAMEPLATE"))continue;
            if(objects.size()>=MAX_RENDER_OBJECTS)throw invalid("单次云端写实渲染最多支持 "+MAX_RENDER_OBJECTS+" 件可渲染物品");
            var target=objects.addObject();
            for(String key:List.of("type","shape","model","x","y","width","length","height","rotation","color","bottom","opening","visual","screenCurve"))if(item.has(key))target.set(key,item.path(key));
        }
        result.putNull("camera");
        if(camera!=null && !camera.isNull()) {
            var target=result.putObject("camera");
            for(String key:List.of("x","y","targetX","targetY","eyeHeight")) {
                var value=camera.path(key);double max=key.equals("eyeHeight")?Math.min(2,room.path("height").asDouble()-.1):room.path(key.endsWith("X")||key.equals("x")?"width":"length").asDouble();
                if(!value.isNumber() || !Double.isFinite(value.asDouble()) || value.asDouble()<(key.equals("eyeHeight")?1.2:0) || value.asDouble()>max)throw invalid("人眼镜头参数无效");
                target.set(key,value);
            }
            var polygon=new java.awt.geom.Path2D.Double();boolean first=true;
            for(var point:room.path("geometry").path("outline")){if(first){polygon.moveTo(point.path("x").asDouble(),point.path("y").asDouble());first=false;}else polygon.lineTo(point.path("x").asDouble(),point.path("y").asDouble());}polygon.closePath();
            if(!polygon.contains(camera.path("x").asDouble(),camera.path("y").asDouble()) || !polygon.contains(camera.path("targetX").asDouble(),camera.path("targetY").asDouble()) || Math.hypot(camera.path("x").asDouble()-camera.path("targetX").asDouble(),camera.path("y").asDouble()-camera.path("targetY").asDouble())<.5)throw invalid("镜头和目标须位于场地内且相距至少0.5米");
        }
        return result;
    }
    /** 签名包含实际请求体摘要；Authorization留给FC，应用令牌独立传递且不会暴露给浏览器。 */
    HttpRequest request(JsonNode scene) throws IOException {
        try {
            byte[] body=mapper.writeValueAsBytes(scene);var uri=URI.create(endpoint);
            String hash=com.aliyun.openapiutil.Client.hexEncode(com.aliyun.openapiutil.Client.hash(body,"ACS3-HMAC-SHA256"));
            var headers=new LinkedHashMap<String,String>();
            headers.put("host",uri.getRawAuthority());headers.put("content-type","application/json");
            headers.put("x-acs-date",Instant.now().truncatedTo(ChronoUnit.SECONDS).toString());
            headers.put("x-acs-signature-nonce",UUID.randomUUID().toString());headers.put("x-acs-content-sha256",hash);
            if(!securityToken.isEmpty())headers.put("x-acs-security-token",securityToken);
            var signed=new TeaRequest();signed.method="POST";signed.pathname=uri.getRawPath();signed.query=Map.of();signed.headers=headers;
            String authorization=com.aliyun.openapiutil.Client.getAuthorization(signed,"ACS3-HMAC-SHA256",hash,accessKeyId,accessKeySecret);
            var builder=HttpRequest.newBuilder(uri).timeout(Duration.ofSeconds(210)).header("Authorization",authorization).header("X-Venue-Render-Token",token);
            // Java HTTP客户端自动发送Host，禁止重复设置受限头；签名仍包含同一个目标主机。
            headers.forEach((key,value)->{if(!key.equals("host"))builder.header(key,value);});
            return builder.POST(HttpRequest.BodyPublishers.ofByteArray(body)).build();
        }catch(Exception failure){throw new IOException("Unable to sign FC request");}
    }
    public Result render(JsonNode scene) {
        if(!available())throw new IllegalStateException("云端渲染尚未配置");
        try {
            var response=client.send(request(scene),HttpResponse.BodyHandlers.ofInputStream());
            try(var input=response.body()) {
                if(response.statusCode()!=200 || !response.headers().firstValue("Content-Type").orElse("").startsWith("image/png"))throw new IOException("Cloud render not successful");
                byte[] bytes=input.readNBytes(12_000_001);
                if(bytes.length>12_000_000 || bytes.length<8 || !Arrays.equals(Arrays.copyOf(bytes,8),new byte[]{(byte)137,80,78,71,13,10,26,10}))throw new IOException("Invalid render image");
                var metadata=new LinkedHashMap<String,Object>();
                for(String key:List.of("x-fc-request-id","x-render-device","x-render-seconds","x-render-scene-sha256"))response.headers().firstValue(key).filter(value->value.length()<=200).ifPresent(value->metadata.put(key,value));
                if(!Set.of("OPTIX","CUDA").contains(metadata.get("x-render-device")))throw new IOException("GPU not confirmed");
                // 耗时不是CU；CU只能在阿里云用量明细中按请求时间与FC编号核对。
                return new Result(bytes,metadata);
            }
        }catch(InterruptedException failure){Thread.currentThread().interrupt();throw new IllegalStateException("渲染请求中断，请核对FC记录后再重试");}
        catch(IOException failure){throw new IllegalStateException("云端结果未确认，请核对FC调用记录和实际用量后再重试");}
    }
    private static ApiException invalid(String text){return new ApiException("VENUE_RENDER_INVALID",text,HttpStatus.BAD_REQUEST);}
}
