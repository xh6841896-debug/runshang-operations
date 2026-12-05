package com.runshang.ops.project;

import static org.assertj.core.api.Assertions.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Test;

/** 真实场地校验和渲染白名单边界：保留几何和开口，拒绝把个人桌签、估算比例或越界镜头送上云。 */
class VenueRenderClientTest {
    final ObjectMapper mapper=new ObjectMapper();
    final VenueRenderClient client=new VenueRenderClient(mapper,"https://renderer.example.invalid/render","a".repeat(32),"test-key-id","test-key-secret","");
    ObjectNode document() throws Exception {
        return (ObjectNode)mapper.readTree("""
          {"schemaVersion":1,"name":"私有项目名称","room":{"width":12,"length":18,"height":6,"estimated":false,"grid":0.1,
          "geometry":{"outline":[{"x":0,"y":0},{"x":12,"y":0},{"x":12,"y":18},{"x":0,"y":18}],
          "walls":[{"start":{"x":0,"y":0},"end":{"x":5,"y":0},"thickness":0.2},{"start":{"x":7,"y":0},"end":{"x":12,"y":0},"thickness":0.2}]}},
          "objects":[{"id":"table","type":"TABLE","label":"内部姓名","groupId":"","locked":false,"color":"#abcdef","x":3,"y":4,"width":1.8,"length":0.6,"height":0.75,"rotation":30,"seats":0}]}
          """);
    }
    @Test void preservesInputGeometryAndRotationWithoutPrivateText() throws Exception {
        var result=client.scene(document(),null);
        assertThat(result.path("document").path("room").path("geometry").path("walls").size()).isEqualTo(2);
        assertThat(result.path("document").path("room").path("height").asInt()).isEqualTo(6);
        assertThat(result.path("document").path("objects").path(0).path("rotation").asInt()).isEqualTo(30);
        assertThat(result.toString()).doesNotContain("内部姓名","私有项目名称","tableId","rosterId");
    }
    /** 独立桌签不发给渲染器，超过实际可渲染物品上限时在入队前拒绝。 */
    @Test void countsOnlyRenderableObjectsAndRejectsTheNextItem() throws Exception {
        var doc=document();
        var objects=doc.withArray("objects");
        var table=(ObjectNode)objects.get(0);
        objects.removeAll();
        for(int index=0;index<600;index++)objects.add(table.deepCopy().put("id","table-"+index));
        objects.add(table.deepCopy().put("id","desk-label").put("type","NAMEPLATE").put("label","个人桌签"));
        var result=client.scene(doc,null).path("document").path("objects");
        assertThat(result.size()).isEqualTo(600);
        assertThat(result.toString()).doesNotContain("NAMEPLATE","个人桌签");

        objects.add(table.deepCopy().put("id","overflow"));
        assertThatThrownBy(()->client.scene(doc,null)).hasMessageContaining("600 件可渲染物品");
    }
    /** 屏幕弧度从方案保留到渲染输入，并且遵守角度上限与弯曲后的占地边界。 */
    @Test void curvedScreenSurvivesSaveAndRenderValidation() throws Exception {
        var doc=document();
        var screen=(ObjectNode)doc.withArray("objects").get(0);
        screen.put("type","SCREEN").put("screenCurve",-60).put("width",4).put("length",.15).put("rotation",0);
        assertThat(VenueLayoutDocument.validate(doc).at("/objects/0/screenCurve").asInt()).isEqualTo(-60);
        assertThat(client.scene(doc,null).at("/document/objects/0/screenCurve").asInt()).isEqualTo(-60);

        screen.put("type","TABLE");
        assertThatThrownBy(()->VenueLayoutDocument.validate(doc)).hasMessageContaining("只有屏幕");
        screen.put("type","SCREEN").put("screenCurve",121);
        assertThatThrownBy(()->VenueLayoutDocument.validate(doc)).hasMessageContaining("screenCurve");

        screen.put("screenCurve",0).put("y",.2);
        assertThat(VenueLayoutDocument.validate(doc).at("/objects/0/screenCurve").asInt()).isZero();
        screen.put("screenCurve",120);
        assertThatThrownBy(()->VenueLayoutDocument.validate(doc)).hasMessageContaining("超出场地");
    }
    @Test void refusesUncalibratedOrOutsideCameraBeforeNetwork() throws Exception {
        var doc=document();((ObjectNode)doc.path("room")).put("estimated",true);
        assertThatThrownBy(()->client.scene(doc,null)).hasMessageContaining("校准");
        var camera=mapper.readTree("{\"x\":13,\"y\":1,\"targetX\":5,\"targetY\":6,\"eyeHeight\":1.6}");
        assertThatThrownBy(()->client.scene(document(),camera)).hasMessageContaining("镜头");
    }
    @Test void onlyConfiguredHttpsEndpointCanReceiveScenes() {
        assertThat(client.available()).isTrue();
        assertThat(new VenueRenderClient(mapper,"http://example.invalid/render","a".repeat(32),"id","secret","").available()).isFalse();
        assertThat(new VenueRenderClient(mapper,"https://example.invalid/render?token=secret","a".repeat(32),"id","secret","").available()).isFalse();
        assertThat(new VenueRenderClient(mapper,"https://example.invalid/render","","id","secret","").available()).isFalse();
        assertThat(new VenueRenderClient(mapper,"https://example.invalid/render","a".repeat(32),"","","").available()).isFalse();
    }
    @Test void signsActualSceneAndKeepsApplicationTokenSeparateFromRamAuthorization() throws Exception {
        // 仅使用虚构凭证检查真实请求构造，不调用FC或消耗试用额度。
        var stsClient=new VenueRenderClient(mapper,"https://renderer.example.invalid/render","a".repeat(32),"test-key-id","test-key-secret","test-sts-token");
        var scene=client.scene(document(),null);var request=stsClient.request(scene);var headers=request.headers();
        assertThat(request.method()).isEqualTo("POST");
        assertThat(headers.firstValue("X-Venue-Render-Token")).contains("a".repeat(32));
        assertThat(headers.firstValue("Authorization").orElseThrow()).startsWith("ACS3-HMAC-SHA256 Credential=test-key-id,")
            .contains("SignedHeaders=content-type;host;x-acs-content-sha256;x-acs-date;x-acs-security-token;x-acs-signature-nonce,")
            .doesNotContain("test-key-secret","test-sts-token","a".repeat(32));
        var expectedHash=java.util.HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256").digest(mapper.writeValueAsBytes(scene)));
        assertThat(headers.firstValue("x-acs-content-sha256")).contains(expectedHash);
        assertThat(headers.firstValue("x-acs-security-token")).contains("test-sts-token");
        assertThat(client.request(scene).headers().firstValue("x-acs-security-token")).isEmpty();
    }
}
