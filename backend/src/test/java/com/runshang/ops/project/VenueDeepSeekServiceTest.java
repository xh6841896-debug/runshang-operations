package com.runshang.ops.project;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.runshang.ops.common.exception.ApiException;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;

/** 替换外部网络，验证场地图纸和返回草稿的安全边界，无需真实密钥。 */
class VenueDeepSeekServiceTest {
    private static final String OUTLINE = """
        {"outline":[{"x":5,"y":10},{"x":95,"y":10},{"x":95,"y":90},{"x":5,"y":90}],
         "walls":[
           {"kind":"WALL","start":{"x":5,"y":10},"end":{"x":45,"y":10},"thickness":0.4},
           {"kind":"WALL","start":{"x":55,"y":10},"end":{"x":95,"y":10},"thickness":0.4},
           {"kind":"WALL","start":{"x":95,"y":10},"end":{"x":95,"y":90},"thickness":0.4}],
         "dimensions":[{"start":{"x":5,"y":5},"end":{"x":95,"y":5},"metres":49.3,"text":"49.3米","scope":"总跨度"}],
         "height":{"metres":8.9,"text":"层高8.9米"},"uncertain":[]}
        """;
    private final ObjectMapper mapper = new ObjectMapper();
    private final HttpClient client = mock(HttpClient.class);
    private HttpRequest lastRequest;

    @Test void nativeOpeningsKeepEndpointsAndDoNotInventHeights() throws Exception {
        var drawing=(com.fasterxml.jackson.databind.node.ObjectNode)mapper.readTree(OUTLINE);
        var opening=drawing.putArray("openings").addObject().put("kind","door").putNull("height").putNull("bottom");
        opening.set("start",mapper.readTree("{\"x\":45,\"y\":10}"));opening.set("end",mapper.readTree("{\"x\":55,\"y\":10}"));respond(drawing.toString());
        var result=new VenueDeepSeekService(mapper,"test-token",client).analyze(png()).path("openings").get(0);
        assertThat(result.path("kind").asText()).isEqualTo("door");assertThat(result.path("height").isNull()).isTrue();assertThat(result.path("end").path("x").asDouble()).isEqualTo(55);
        opening.put("kind","script");respond(drawing.toString());assertThatThrownBy(()->new VenueDeepSeekService(mapper,"test-token",client).analyze(png())).isInstanceOf(ApiException.class);
    }

    @Test
    void fixedColumnsAreValidatedAndMissingColumnsStayCompatible() throws Exception {
        var drawing=(com.fasterxml.jackson.databind.node.ObjectNode)mapper.readTree(OUTLINE);
        var column=drawing.putArray("columns").addObject().put("width",.8).put("length",1.2);
        column.set("center",mapper.readTree("{\"x\":20,\"y\":40}"));
        respond(drawing.toString());
        var result=new VenueDeepSeekService(mapper,"test-token",client).analyze(png());
        assertThat(result.path("columns").size()).isEqualTo(1);
        assertThat(result.path("columns").path(0).path("center").path("y").asDouble()).isEqualTo(40);
        // 不接受模型返回负尺寸；旧响应没有柱字段时也不凭空编造柱子。
        column.put("width",-1);respond(drawing.toString());
        assertThatThrownBy(()->new VenueDeepSeekService(mapper,"test-token",client).analyze(png())).isInstanceOf(ApiException.class);
        respond(OUTLINE);assertThat(new VenueDeepSeekService(mapper,"test-token",client).analyze(png()).path("columns").isEmpty()).isTrue();
    }

    @Test
    void complexFloorplanKeepsEnoughOutputBudgetForReasoningAndGeometry() throws Exception {
        // 真实合成密集图在旧10000预算处被截断；推理与几何共用输出预算，不能靠放宽轮廓校验接受残缺结果。
        respond(OUTLINE);
        new VenueDeepSeekService(mapper,"test-token",client).analyze(png());
        var subscriber=HttpResponse.BodySubscribers.ofString(java.nio.charset.StandardCharsets.UTF_8);
        lastRequest.bodyPublisher().orElseThrow().subscribe(new java.util.concurrent.Flow.Subscriber<java.nio.ByteBuffer>() {
            public void onSubscribe(java.util.concurrent.Flow.Subscription value) {subscriber.onSubscribe(value);}
            public void onNext(java.nio.ByteBuffer value) {subscriber.onNext(java.util.List.of(value));}
            public void onError(Throwable failure) {subscriber.onError(failure);}
            public void onComplete() {subscriber.onComplete();}
        });
        var body=mapper.readTree(subscriber.getBody().toCompletableFuture().get());
        assertThat(body.path("max_tokens").asInt()).isEqualTo(24000);
        assertThat(lastRequest.timeout()).contains(java.time.Duration.ofSeconds(180));
    }

    @Test
    @SuppressWarnings("unchecked")
    void truncatedOutputHasActionableReasonWithoutAcceptingPartialGeometry() throws Exception {
        HttpResponse<String> response=mock(HttpResponse.class);
        when(response.statusCode()).thenReturn(200);
        when(response.body()).thenReturn("{\"choices\":[{\"finish_reason\":\"length\",\"message\":{\"content\":\"{\\\"outline\\\":[\"}}]}");
        when(client.send(any(HttpRequest.class),any(HttpResponse.BodyHandler.class))).thenReturn(response);
        assertThatThrownBy(()->new VenueDeepSeekService(mapper,"test-token",client).analyze(png()))
                .isInstanceOf(ApiException.class).hasMessageContaining("结果被截断");
    }

    @Test
    void validatesModelGeometryAndKeepsOpening() throws Exception {
        var service = new VenueDeepSeekService(mapper, "test-token", client);
        respond(OUTLINE);
        var result = service.analyze(png());
        var geometry = result.path("geometry");
        assertThat(geometry.path("outline").size()).isEqualTo(4);
        assertThat(geometry.path("walls").path(0).path("end").path("x").asInt()).isEqualTo(45);
        assertThat(geometry.path("walls").path(1).path("start").path("x").asInt()).isEqualTo(55);
        assertThat(result.path("dimensions").path(0).path("metres").asDouble()).isEqualTo(49.3);
        assertThat(result.path("height").path("metres").asDouble()).isEqualTo(8.9);

        respond(OUTLINE.replace("\"x\":95", "\"x\":110"));
        assertThatThrownBy(() -> service.analyze(png())).isInstanceOf(ApiException.class)
                .hasMessageContaining("未返回有效");
    }

    @Test
    void dimensionArrowOrUnconfirmedPartitionNeverBecomesSolidWall() throws Exception {
        // 模型把带尺寸的贯通线误放进墙段时，以标注证据为准，转入待确认而非生成实体墙。
        var drawing = mapper.readTree(OUTLINE);
        ((com.fasterxml.jackson.databind.node.ArrayNode) drawing.path("dimensions")).addObject()
                .put("metres", 23.7).put("text", "23.7米").put("scope", "厅内进深")
                .set("start", mapper.readTree("{\"x\":95,\"y\":10}"));
        ((com.fasterxml.jackson.databind.node.ObjectNode) drawing.path("dimensions").path(1))
                .set("end", mapper.readTree("{\"x\":95,\"y\":90}"));
        ((com.fasterxml.jackson.databind.node.ObjectNode) drawing.path("walls").path(0)).put("kind", "PARTITION");
        respond(drawing.toString());
        var result = new VenueDeepSeekService(mapper, "test-token", client).analyze(png());
        assertThat(result.path("geometry").path("walls").size()).isEqualTo(1);
        assertThat(result.path("uncertain").size()).isEqualTo(2);
    }

    @Test
    void missingHeightIsNotInventedAndInvalidMeasurementsAreRejected() throws Exception {
        var service = new VenueDeepSeekService(mapper, "test-token", client);
        var drawing = (com.fasterxml.jackson.databind.node.ObjectNode) mapper.readTree(OUTLINE);
        drawing.putNull("height");
        respond(drawing.toString());
        assertThat(service.analyze(png()).path("height").isNull()).isTrue();
        ((com.fasterxml.jackson.databind.node.ObjectNode) drawing.path("dimensions").path(0)).put("metres", -49.3);
        respond(drawing.toString());
        assertThatThrownBy(() -> service.analyze(png())).isInstanceOf(ApiException.class);
    }

    @Test
    void rejectsInvalidImageOrMissingConfigurationBeforeNetwork() {
        var invalid = new MockMultipartFile("drawing", "fake.png", "image/png", new byte[]{1, 2, 3});
        assertThatThrownBy(() -> new VenueDeepSeekService(mapper, "test-token", client).analyze(invalid))
                .hasMessageContaining("图纸预览");
        assertThatThrownBy(() -> new VenueDeepSeekService(mapper, "", client).analyze(invalid))
                .hasMessageContaining("尚未配置");
        verifyNoInteractions(client);
    }

    @SuppressWarnings("unchecked")
    private void respond(String content) throws Exception {
        HttpResponse<String> response = mock(HttpResponse.class);
        var body = mapper.createObjectNode();
        body.putArray("choices").addObject().put("finish_reason", "stop")
                .putObject("message").put("content", content);
        when(response.statusCode()).thenReturn(200);
        when(response.body()).thenReturn(body.toString());
        doAnswer(invocation -> {
            HttpRequest request = invocation.getArgument(0);
            lastRequest=request;
            assertThat(request.uri().toString()).isEqualTo("https://api.deepseek.com/chat/completions");
            assertThat(request.headers().firstValue("Authorization")).contains("Bearer test-token");
            return response;
        }).when(client).send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class));
    }

    private static MockMultipartFile png() throws Exception {
        var bytes = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(64, 64, BufferedImage.TYPE_INT_RGB), "png", bytes);
        return new MockMultipartFile("drawing", "drawing.png", "image/png", bytes.toByteArray());
    }
}
