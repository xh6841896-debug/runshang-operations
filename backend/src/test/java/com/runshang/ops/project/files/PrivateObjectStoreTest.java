package com.runshang.ops.project.files;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;
import com.sun.net.httpserver.HttpServer;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.Set;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;

/** SDK协议替身只核验地址和安全请求，不将其结果宣称为真实云桶的私有策略验收。 */
class PrivateObjectStoreTest {
    private FileProperties config(String endpoint,boolean pathStyle) {
        return new FileProperties(true,true,1024*1024,Set.of("pdf"),endpoint,"us-east-1","private-files","synthetic-key","synthetic-secret",
                pathStyle,"127.0.0.1",3310,1000,60);
    }
    @Test void downloadSignerUsesConfiguredBucketAddressAndShortLifetime() {
        for(boolean pathStyle:new boolean[]{false,true}) {
            var store=new PrivateObjectStore(config("https://storage.test",pathStyle),mock(FileSafety.class));
            var uri=URI.create(store.sign("materials/opaque-key","材料.pdf"));
            assertThat(uri.getScheme()).isEqualTo("https");
            assertThat(uri.getHost()).isEqualTo(pathStyle?"storage.test":"private-files.storage.test");
            assertThat(uri.getPath()).isEqualTo(pathStyle?"/private-files/materials/opaque-key":"/materials/opaque-key");
            assertThat(uri.getRawQuery()).contains("X-Amz-Expires=60","response-content-disposition=");
        }
    }
    @Test void uploadRequiresEncryptionAndNoOverwriteWithoutSendingLegacyAcl() throws Exception {
        var captured=new AtomicReference<com.sun.net.httpserver.Headers>();
        var body=new AtomicReference<byte[]>();
        var server=HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(),0),0);
        server.createContext("/",exchange->{
            captured.set(exchange.getRequestHeaders());body.set(exchange.getRequestBody().readAllBytes());
            exchange.getResponseHeaders().set("ETag","\"synthetic\"");
            exchange.getResponseHeaders().set("x-amz-server-side-encryption","AES256");
            exchange.sendResponseHeaders(200,-1);exchange.close();
        });
        server.start();
        try {
            var store=new PrivateObjectStore(config("http://127.0.0.1:"+server.getAddress().getPort(),true),mock(FileSafety.class));
            byte[] content="%PDF-1.4 synthetic".getBytes(StandardCharsets.US_ASCII);
            store.put("materials/opaque-key",content,"application/pdf");
            assertThat(captured.get().getFirst("x-amz-server-side-encryption")).isEqualTo("AES256");
            assertThat(captured.get().getFirst("If-None-Match")).isEqualTo("*");
            assertThat(captured.get().getFirst("x-amz-acl")).isNull();
            assertThat(body.get()).contains(content);
        } finally {server.stop(0);}
    }
}
