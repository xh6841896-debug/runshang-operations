package com.runshang.ops.deployment;

import java.net.URI;
import java.net.http.*;
import java.time.Duration;

/** 无 shell 运行镜像使用独立 Java 探针；健康详情和凭据不写入 Docker 健康输出。 */
public final class DeploymentHealthCheck {
    private DeploymentHealthCheck() {}
    public static void main(String[] args) throws Exception {
        var request=HttpRequest.newBuilder(URI.create("http://127.0.0.1:8080/actuator/health")).timeout(Duration.ofSeconds(3)).GET().build();
        var response=HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(2)).build().send(request,HttpResponse.BodyHandlers.discarding());
        if(response.statusCode()!=200) throw new IllegalStateException("业务服务未就绪");
    }
}
