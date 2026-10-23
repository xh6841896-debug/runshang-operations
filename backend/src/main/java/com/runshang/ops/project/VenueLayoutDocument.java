package com.runshang.ops.project;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.runshang.ops.common.exception.ApiException;
import java.util.HashSet;
import java.util.Set;
import org.springframework.http.HttpStatus;

/** 场地布局的几何及内容边界校验，拒绝超限文档并规范化元素。 */
final class VenueLayoutDocument {
    static final Set<String> TYPES = Set.of(
        "TABLE", "ROUND_TABLE", "CHAIR", "STAGE", "LECTERN", "SCREEN", "BOOTH", "CHECKIN", "NAMEPLATE", "OBSTACLE", "DOOR", "EXIT"
    );

    private VenueLayoutDocument() {
    }

    static JsonNode defaults(ObjectMapper mapper, String name) {
        ObjectNode doc = mapper.createObjectNode();
        doc.put("schemaVersion", 1);
        doc.put("name", name);
        ObjectNode room = doc.putObject("room");
        room.put("width", 12);
        room.put("length", 18);
        room.put("height", 3.5);
        room.put("estimated", true);
        room.put("grid", 0.1);
        doc.putArray("objects");
        return doc;
    }

    static JsonNode validate(JsonNode doc) {
        if (doc == null || !doc.isObject() || doc.toString().length() > 2000000 || doc.path("schemaVersion").asInt() != 1) {
            fail("场地文档格式无效");
        }

        text(doc, "name", 160, false);
        JsonNode room = doc.path("room");
        if (!room.isObject() || !room.path("estimated").isBoolean()) {
            fail("请设置场地尺寸和尺寸来源");
        }

        number(room, "width", 1.0, 300.0);
        number(room, "length", 1.0, 300.0);
        number(room, "height", 1.0, 50.0);
        number(room, "grid", 0.01, 1.0);
        JsonNode objects = doc.path("objects");
        if (!objects.isArray() || objects.size() > 2000) {
            fail("场地最多容纳2000个物品");
        }

        HashSet<String> ids = new HashSet<>();

        for (JsonNode item : objects) {
            text(item, "id", 64, false);
            if (!item.path("id").asText().matches("[a-zA-Z0-9_-]{1,64}") || !ids.add(item.path("id").asText())) {
                fail("物品编号无效或重复");
            }

            if (!TYPES.contains(item.path("type").asText())) {
                fail("物品类型无效");
            }

            text(item, "label", 160, true);
            text(item, "groupId", 64, true);
            if (!item.path("locked").isBoolean() || !item.path("color").asText().matches("#[0-9a-fA-F]{6}")) {
                fail("物品属性无效");
            }

            number(item, "x", 0.0, 300.0);
            number(item, "y", 0.0, 300.0);
            number(item, "width", 0.02, 300.0);
            number(item, "length", 0.02, 300.0);
            number(item, "height", 0.01, 50.0);
            number(item, "rotation", -360.0, 360.0);
            if (!item.path("seats").isIntegralNumber() || item.path("seats").asInt() < 0 || item.path("seats").asInt() > 100) {
                fail("座位数应为0至100");
            }

            double radians = Math.toRadians(item.path("rotation").asDouble());
            double halfX = (Math.abs(Math.cos(radians)) * item.path("width").asDouble() + Math.abs(Math.sin(radians)) * item.path("length").asDouble()) / 2.0;
            double halfY = (Math.abs(Math.sin(radians)) * item.path("width").asDouble() + Math.abs(Math.cos(radians)) * item.path("length").asDouble()) / 2.0;
            double x = item.path("x").asDouble();
            double y = item.path("y").asDouble();
            if (x - halfX < -0.001
                || y - halfY < -0.001
                || x + halfX > room.path("width").asDouble() + 0.001
                || y + halfY > room.path("length").asDouble() + 0.001) {
                fail("物品“" + item.path("label").asText() + "”超出场地，请调整位置或尺寸");
            }

            if (item.path("height").asDouble() > room.path("height").asDouble()) {
                fail("物品高度超过层高");
            }
        }

        return doc.deepCopy();
    }

    private static void number(JsonNode node, String key, double min, double max) {
        JsonNode value = node.path(key);
        if (!value.isNumber() || !Double.isFinite(value.asDouble()) || value.asDouble() < min || value.asDouble() > max) {
            fail("尺寸或坐标超出有效范围：" + key);
        }
    }

    private static void text(JsonNode node, String key, int max, boolean empty) {
        JsonNode value = node.path(key);
        if (!value.isTextual() || value.asText().length() > max || !empty && value.asText().isBlank()) {
            fail("场地文本无效：" + key);
        }
    }

    private static void fail(String message) {
        throw new ApiException("VENUE_LAYOUT_INVALID", message, HttpStatus.BAD_REQUEST);
    }
}
