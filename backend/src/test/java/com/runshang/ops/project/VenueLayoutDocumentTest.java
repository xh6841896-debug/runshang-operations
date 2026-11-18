package com.runshang.ops.project;

import static org.assertj.core.api.Assertions.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Test;

/** 覆盖真实尺寸边界、旋转越界及不可信组件，验证规则而非模拟三维输出。 */
class VenueLayoutDocumentTest {
    private final ObjectMapper mapper=new ObjectMapper();
    /** 扩建参考图原点和人工估算标记必须往返保留，同时拒绝伪造字段类型和越界坐标。 */
    @Test void manualBuildingReferenceAndReviewMarkersAreBounded() throws Exception {
        var doc=(ObjectNode)VenueLayoutDocument.defaults(mapper,"手工建模");
        ((ObjectNode)doc.path("room")).put("planScale",2.5);
        var offset=((ObjectNode)doc.path("room")).putObject("planOffset").put("x",3).put("y",-2);
        var item=object().put("needsReview",true);((com.fasterxml.jackson.databind.node.ArrayNode)doc.path("objects")).add(item);
        var saved=VenueLayoutDocument.validate(doc);assertThat(saved.path("room").path("planOffset").path("x").asInt()).isEqualTo(3);assertThat(saved.path("objects").get(0).path("needsReview").asBoolean()).isTrue();
        ((ObjectNode)doc.path("room")).put("planScale",0);assertThatThrownBy(()->VenueLayoutDocument.validate(doc)).hasMessageContaining("planScale");((ObjectNode)doc.path("room")).put("planScale",2.5);
        offset.put("x",301);assertThatThrownBy(()->VenueLayoutDocument.validate(doc)).hasMessageContaining("尺寸或坐标");offset.put("x",3);
        item.put("needsReview","yes");assertThatThrownBy(()->VenueLayoutDocument.validate(doc)).hasMessageContaining("尺寸核实");
    }
    @Test void visualReferencesAndRaisedWindowsAreValidatedBeforeSaving()throws Exception{
        var doc=VenueLayoutDocument.defaults(mapper,"主视觉方案");var item=object();item.put("type","SCREEN");((com.fasterxml.jackson.databind.node.ArrayNode)doc.path("objects")).add(item);
        var visual=item.putObject("visual");visual.put("assetId",java.util.UUID.randomUUID().toString()).put("fit","cover").put("brightness",1);
        assertThatCode(()->VenueLayoutDocument.validate(doc)).doesNotThrowAnyException();
        visual.put("url","https://example.invalid/private.png");assertThatThrownBy(()->VenueLayoutDocument.validate(doc)).hasMessageContaining("主视觉");visual.remove("url");
        item.remove("visual");item.put("type","WINDOW").put("bottom",3);item.putObject("opening").put("kind","window").put("angle",0);
        assertThatThrownBy(()->VenueLayoutDocument.validate(doc)).hasMessageContaining("层高");item.put("bottom",.9);assertThatCode(()->VenueLayoutDocument.validate(doc)).doesNotThrowAnyException();
    }
    private ObjectNode object() throws Exception { return (ObjectNode)mapper.readTree("""
        {"id":"table1","type":"TABLE","x":3,"y":4,"width":2,"length":1,"height":0.75,"rotation":0,"label":"主桌","color":"#b8a48a","locked":false,"groupId":"","seats":0}
        """); }
    @Test void trueScaleAndRotationStayWithinRoom() throws Exception {
        var doc=VenueLayoutDocument.defaults(mapper,"测试场地"); var item=object(); ((com.fasterxml.jackson.databind.node.ArrayNode)doc.path("objects")).add(item);
        assertThat(VenueLayoutDocument.validate(doc).path("objects").size()).isEqualTo(1);
        item.put("x",.6).put("rotation",90); assertThatCode(()->VenueLayoutDocument.validate(doc)).doesNotThrowAnyException();
        item.put("rotation",45); assertThatThrownBy(()->VenueLayoutDocument.validate(doc)).hasMessageContaining("超出场地");
    }
    @Test void unsupportedModelAndInvalidDimensionsAreRejected() throws Exception {
        var doc=VenueLayoutDocument.defaults(mapper,"测试场地"); var item=object(); ((com.fasterxml.jackson.databind.node.ArrayNode)doc.path("objects")).add(item);
        item.put("type","REMOTE_GLTF"); assertThatThrownBy(()->VenueLayoutDocument.validate(doc)).hasMessageContaining("物品类型");
        item.put("type","TABLE").put("color","url(https://invalid)"); assertThatThrownBy(()->VenueLayoutDocument.validate(doc)).hasMessageContaining("物品属性");
        item.put("color","#ffffff").put("height",5); assertThatThrownBy(()->VenueLayoutDocument.validate(doc)).hasMessageContaining("层高");
    }
    @Test void duplicateIdentifiersCannotAmbiguouslyMoveObjects() throws Exception {
        var doc=VenueLayoutDocument.defaults(mapper,"测试场地"); var items=(com.fasterxml.jackson.databind.node.ArrayNode)doc.path("objects"); items.add(object()); items.add(object());
        assertThatThrownBy(()->VenueLayoutDocument.validate(doc)).hasMessageContaining("编号");
    }
    /** 有凹角及门洞的米制模型可保存；自交轮廓、越界墙段和原图引用在服务端被拒绝。 */
    @Test void blueprintGeometryKeepsConcaveFloorAndWallGaps() throws Exception {
        var doc=VenueLayoutDocument.defaults(mapper,"场地图纸");
        var room=(ObjectNode)doc.path("room");
        var model=(ObjectNode)mapper.readTree("""
            {"outline":[{"x":1,"y":1},{"x":11,"y":1},{"x":11,"y":8},{"x":7,"y":8},{"x":7,"y":6},{"x":1,"y":6}],
             "walls":[{"start":{"x":1,"y":1},"end":{"x":5,"y":1},"thickness":0.2},
                      {"start":{"x":6.5,"y":1},"end":{"x":11,"y":1},"thickness":0.2}]}
            """);
        room.set("geometry",model);
        assertThat(VenueLayoutDocument.validate(doc).path("room").path("geometry")).isEqualTo(model);
        model.put("image","https://example.invalid/plan");
        assertThatThrownBy(()->VenueLayoutDocument.validate(doc)).hasMessageContaining("轮廓或墙段");
        model.remove("image");
        var start=(ObjectNode)model.path("walls").get(0).path("start");
        start.put("x",13);
        assertThatThrownBy(()->VenueLayoutDocument.validate(doc)).hasMessageContaining("超出有效范围");
        start.put("x",1);
        model.set("outline",mapper.readTree("""
            [{"x":1,"y":1},{"x":10,"y":7},{"x":1,"y":6},{"x":11,"y":1}]
            """));
        assertThatThrownBy(()->VenueLayoutDocument.validate(doc)).hasMessageContaining("自交");
    }
    /** 自定义网格必须有界；桌签关联必须指向本文档真实桌位，不允许任意远程模型。 */
    @Test void customGeometryAndNameplateReferencesAreValidatedAndCopied() throws Exception {
        var doc=VenueLayoutDocument.defaults(mapper,"自定义场地");var objects=(com.fasterxml.jackson.databind.node.ArrayNode)doc.path("objects");
        var item=object();item.put("type","CUSTOM").put("definitionName","特殊音响").put("shape","box");item.set("model",mapper.readTree("{\"vertices\":[-0.5,0,-0.5,0.5,0,-0.5,0,1,0.5,0,0,0],\"indices\":[0,1,2]}"));objects.add(item);
        var copy=VenueLayoutDocument.validate(doc);item.put("label","修改物品库");assertThat(copy.path("objects").get(0).path("label").asText()).isEqualTo("主桌");
        ((com.fasterxml.jackson.databind.node.ArrayNode)item.path("model").path("indices")).set(0,mapper.getNodeFactory().numberNode(999));assertThatThrownBy(()->VenueLayoutDocument.validate(doc)).hasMessageContaining("索引");
        item.remove("model");item.put("type","NAMEPLATE").put("tableId","missing");assertThatThrownBy(()->VenueLayoutDocument.validate(doc)).hasMessageContaining("不存在");
    }
}
