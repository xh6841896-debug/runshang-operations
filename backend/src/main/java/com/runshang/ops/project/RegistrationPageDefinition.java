package com.runshang.ops.project;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.runshang.ops.common.exception.ApiException;
import java.time.LocalDate;
import java.util.HashSet;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.http.HttpStatus;

/** 报名字段白名单校验；限制结构、大小与公开字段，不接收任意脚本。 */
final class RegistrationPageDefinition {
    static final Set<String> CORE = Set.of("enterpriseName", "name", "phone", "position");
    static final Set<String> TYPES = Set.of("TEXT", "TEXTAREA", "PHONE", "EMAIL", "NUMBER", "SELECT", "RADIO", "CHECKBOX", "DATE");

    private RegistrationPageDefinition() {
    }

    static JsonNode defaults(ObjectMapper mapper) {
        try {
            return mapper.readTree(
                "{\"schemaVersion\":1,\"title\":\"\",\"intro\":\"\",\"notice\":\"报名资料仅用于本次活动，请填写准确的参会信息。\",\"successMessage\":\"报名已提交，工作人员将核验参会资料。\",\n \"primaryColor\":\"#1267a7\",\"backgroundColor\":\"#f3f7fa\",\"coverColor\":\"#eaf3fa\",\"radius\":12,\"fontSize\":15,\"layout\":\"card\",\"showLogo\":true,\"showEventInfo\":true,\"fields\":[\n  {\"id\":\"enterpriseName\",\"scope\":\"ENTERPRISE\",\"type\":\"TEXT\",\"label\":\"企业名称\",\"required\":true,\"placeholder\":\"请输入企业名称\",\"options\":[]},\n  {\"id\":\"name\",\"scope\":\"PERSON\",\"type\":\"TEXT\",\"label\":\"姓名\",\"required\":true,\"placeholder\":\"请输入参会人姓名\",\"options\":[]},\n  {\"id\":\"phone\",\"scope\":\"PERSON\",\"type\":\"PHONE\",\"label\":\"手机号\",\"required\":true,\"placeholder\":\"请输入手机号\",\"options\":[]},\n  {\"id\":\"position\",\"scope\":\"PERSON\",\"type\":\"TEXT\",\"label\":\"职务\",\"required\":false,\"placeholder\":\"选填\",\"options\":[]}]}\n"
            );
        } catch (Exception e) {
            throw new IllegalStateException("默认报名配置损坏", e);
        }
    }

    static JsonNode validate(JsonNode value) {
        if (value == null || !value.isObject() || value.toString().length() > 64000 || value.path("schemaVersion").asInt() != 1) {
            fail("报名页面配置格式不正确");
        }

        for (String key : List.of("title", "intro", "notice", "successMessage")) {
            text(value, key, key.equals("title") ? 160 : 2000);
        }

        for (String key : List.of("primaryColor", "backgroundColor", "coverColor")) {
            if (!value.path(key).asText().matches("#[0-9a-fA-F]{6}")) {
                fail("请选择有效的页面颜色");
            }
        }

        if (!value.path("radius").isIntegralNumber()
            || value.path("radius").asInt() < 0
            || value.path("radius").asInt() > 24
            || !value.path("fontSize").isIntegralNumber()
            || value.path("fontSize").asInt() < 14
            || value.path("fontSize").asInt() > 20
            || !Set.of("card", "plain").contains(value.path("layout").asText())
            || !value.path("showLogo").isBoolean()
            || !value.path("showEventInfo").isBoolean()) {
            fail("页面样式超出允许范围");
        }

        JsonNode fields = value.path("fields");
        if (!fields.isArray() || fields.size() < 3 || fields.size() > 40) {
            fail("报名字段须为 3 至 40 项");
        }

        HashSet<String> ids = new HashSet<>();

        for (JsonNode field : fields) {
            String id = field.path("id").asText();
            String scope = field.path("scope").asText();
            String type = field.path("type").asText();
            if (!CORE.contains(id) && !id.matches("custom_[a-z0-9]{8,48}")
                || !ids.add(id)
                || !Set.of("ENTERPRISE", "PERSON").contains(scope)
                || !TYPES.contains(type)) {
                fail("报名字段标识、分组或类型不正确");
            }

            text(field, "label", 80);
            text(field, "placeholder", 160);
            if (field.path("label").asText().isBlank() || !field.path("required").isBoolean()) {
                fail("请填写字段名称与必填规则");
            }

            JsonNode options = field.path("options");
            if (!options.isArray() || options.size() > 30) {
                fail("选项最多支持 30 项");
            }

            HashSet<String> unique = new HashSet<>();

            for (JsonNode option : options) {
                if (!option.isTextual() || option.asText().isBlank() || option.asText().length() > 80 || !unique.add(option.asText())) {
                    fail("字段选项不能为空或重复");
                }
            }

            if (Set.of("SELECT", "RADIO", "CHECKBOX").contains(type) && options.isEmpty()) {
                fail("选择字段至少需要一个选项");
            }

            if (CORE.contains(id)
                && (!(id.equals("enterpriseName") ? "ENTERPRISE" : "PERSON").equals(scope) || !(id.equals("phone") ? "PHONE" : "TEXT").equals(type))) {
                fail("基础身份字段不能改变分组或类型");
            }

            if (Set.of("enterpriseName", "name", "phone").contains(id) && !field.path("required").asBoolean()) {
                fail("企业名称、姓名和手机号必须保留为必填");
            }
        }

        if (!ids.containsAll(Set.of("enterpriseName", "name", "phone"))) {
            fail("请保留企业名称、姓名和手机号");
        }

        return value.deepCopy();
    }

    static JsonNode answers(JsonNode definition, JsonNode input, int participantCount, ObjectMapper mapper) {
        ObjectNode empty = mapper.createObjectNode();
        empty.set("enterprise", mapper.createObjectNode());
        ArrayNode people = mapper.createArrayNode();

        for (int i = 0; i < participantCount; i++) {
            people.addObject();
        }

        empty.set("participants", people);
        JsonNode data = (JsonNode)(input != null && !input.isNull() ? input : empty);
        if (!data.isObject()
            || data.toString().length() > 128000
            || !data.path("enterprise").isObject()
            || !data.path("participants").isArray()
            || data.path("participants").size() != participantCount) {
            fail("报名扩展资料格式不正确");
        }

        LinkedHashMap<String, JsonNode> company = new LinkedHashMap<>();
        LinkedHashMap<String, JsonNode> person = new LinkedHashMap<>();

        for (JsonNode field : definition.path("fields")) {
            if (!CORE.contains(field.path("id").asText())) {
                (field.path("scope").asText().equals("ENTERPRISE") ? company : person).put(field.path("id").asText(), field);
            }
        }

        validateValues(data.path("enterprise"), company);

        for (JsonNode values : data.path("participants")) {
            validateValues(values, person);
        }

        return data.deepCopy();
    }

    private static void validateValues(JsonNode values, Map<String, JsonNode> fields) {
        if (!values.isObject()) {
            fail("参会人扩展资料格式不正确");
        }

        Iterator<String> names = values.fieldNames();

        while (names.hasNext()) {
            if (!fields.containsKey(names.next())) {
                fail("报名资料包含未发布的字段，请刷新页面");
            }
        }

        fields.forEach((id, field) -> {
            JsonNode value = values.get(id);
            boolean absent = value == null || value.isNull() || value.isTextual() && value.asText().isBlank() || value.isArray() && value.isEmpty();
            if (absent) {
                if (field.path("required").asBoolean()) {
                    fail("请填写" + field.path("label").asText());
                }
            } else {
                String type = field.path("type").asText();
                HashSet<String> allowed = new HashSet<>();
                field.path("options").forEach(optionx -> allowed.add(optionx.asText()));
                if (type.equals("CHECKBOX")) {
                    if (!value.isArray() || value.size() > 30) {
                        fail("多选资料格式不正确");
                    }

                    HashSet<String> chosen = new HashSet<>();

                    for (JsonNode option : value) {
                        if (!option.isTextual() || !allowed.contains(option.asText()) || !chosen.add(option.asText())) {
                            fail("多选资料含无效选项");
                        }
                    }
                } else {
                    if (!value.isTextual() || value.asText().length() > 1000) {
                        fail("报名字段内容过长或格式不正确");
                    }

                    String text = value.asText();
                    if (Set.of("SELECT", "RADIO").contains(type) && !allowed.contains(text)) {
                        fail("报名资料含无效选项");
                    }

                    if (type.equals("PHONE") && !text.matches("1[3-9][0-9]{9}")) {
                        fail("请填写有效手机号");
                    }

                    if (type.equals("EMAIL") && !text.matches("[^\\s@]+@[^\\s@]+\\.[^\\s@]+")) {
                        fail("请填写有效邮箱");
                    }

                    if (type.equals("NUMBER")) {
                        try {
                            if (!Double.isFinite(Double.parseDouble(text))) {
                                fail("请填写有效数字");
                            }
                        } catch (NumberFormatException e) {
                            fail("请填写有效数字");
                        }
                    }

                    if (type.equals("DATE")) {
                        try {
                            LocalDate.parse(text);
                        } catch (Exception e) {
                            fail("请填写有效日期");
                        }
                    }
                }
            }
        });
    }

    private static void text(JsonNode value, String key, int max) {
        if (!value.path(key).isTextual() || value.path(key).asText().length() > max) {
            fail("页面文字超出允许范围");
        }
    }

    static void fail(String message) {
        throw new ApiException("REGISTRATION_PAGE_INVALID", message, HttpStatus.BAD_REQUEST);
    }
}
