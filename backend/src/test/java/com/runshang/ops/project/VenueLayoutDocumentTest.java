package com.runshang.ops.project;

import static org.assertj.core.api.Assertions.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Test;

/** 覆盖真实尺寸边界、旋转越界及不可信组件，验证规则而非模拟三维输出。 */
class VenueLayoutDocumentTest {
    private final ObjectMapper mapper=new ObjectMapper();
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
    /** 自定义网格必须有界；桌签关联必须指向本文档真实桌位，不允许任意远程模型。 */
    @Test void customGeometryAndNameplateReferencesAreValidatedAndCopied() throws Exception {
        var doc=VenueLayoutDocument.defaults(mapper,"自定义场地");var objects=(com.fasterxml.jackson.databind.node.ArrayNode)doc.path("objects");
        var item=object();item.put("type","CUSTOM").put("definitionName","特殊音响").put("shape","box");item.set("model",mapper.readTree("{\"vertices\":[-0.5,0,-0.5,0.5,0,-0.5,0,1,0.5,0,0,0],\"indices\":[0,1,2]}"));objects.add(item);
        var copy=VenueLayoutDocument.validate(doc);item.put("label","修改物品库");assertThat(copy.path("objects").get(0).path("label").asText()).isEqualTo("主桌");
        ((com.fasterxml.jackson.databind.node.ArrayNode)item.path("model").path("indices")).set(0,mapper.getNodeFactory().numberNode(999));assertThatThrownBy(()->VenueLayoutDocument.validate(doc)).hasMessageContaining("索引");
        item.remove("model");item.put("type","NAMEPLATE").put("tableId","missing");assertThatThrownBy(()->VenueLayoutDocument.validate(doc)).hasMessageContaining("不存在");
    }
}
