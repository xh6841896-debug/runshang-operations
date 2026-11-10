package com.runshang.ops.project;

import static org.assertj.core.api.Assertions.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Test;

/** 动态页面不能移除身份校验，扩展字段必须经过服务器发布快照验证。 */
class RegistrationPageDefinitionTest {
    final ObjectMapper mapper=new ObjectMapper();
    @Test void defaultsRetainRequiredIdentityFields() { assertThat(RegistrationPageDefinition.validate(RegistrationPageDefinition.defaults(mapper)).path("fields").size()).isEqualTo(4); }
    @Test void fullBatchWithIndividuallyValidLongAnswersIsAccepted() throws Exception {
        // 20 人填 7 项各 1000 字，超过旧聚合阈值，但各项都在页面允许范围内。
        var page=(com.fasterxml.jackson.databind.node.ObjectNode)RegistrationPageDefinition.defaults(mapper);
        var fields=(com.fasterxml.jackson.databind.node.ArrayNode)page.path("fields");
        var person=mapper.createObjectNode();
        for (int i=0;i<7;i++) {
            String id="custom_notes00"+i;
            fields.add(mapper.readTree("""
                {"id":"%s","scope":"PERSON","type":"TEXTAREA","label":"补充资料","required":true,"placeholder":"","options":[]}
                """.formatted(id)));
            person.put(id,"测".repeat(1000));
        }
        var data=mapper.createObjectNode();
        data.putObject("enterprise");
        var participants=data.putArray("participants");
        for (int i=0;i<20;i++) participants.add(person);
        assertThat(RegistrationPageDefinition.answers(RegistrationPageDefinition.validate(page),data,20,mapper)).isEqualTo(data);
    }
    @Test void coreFieldsCannotBeRemovedOrReassigned() {
        var page=RegistrationPageDefinition.defaults(mapper); ((ObjectNode)page.path("fields").get(1)).put("scope","ENTERPRISE");
        assertThatThrownBy(()->RegistrationPageDefinition.validate(page)).hasMessageContaining("基础身份字段");
    }
    @Test void requiredCustomValuesAreValidatedAgainstPublishedOptions() throws Exception {
        var page=RegistrationPageDefinition.defaults(mapper);
        ((com.fasterxml.jackson.databind.node.ArrayNode)page.path("fields")).add(mapper.readTree("""
            {"id":"custom_12345678","scope":"ENTERPRISE","type":"SELECT","label":"参会类别","required":true,"placeholder":"","options":["培训","会展"]}
            """));
        assertThatThrownBy(()->RegistrationPageDefinition.answers(page,null,1,mapper)).hasMessageContaining("请填写参会类别");
        assertThatThrownBy(()->RegistrationPageDefinition.answers(page,mapper.readTree("{\"enterprise\":{\"custom_12345678\":\"未发布选项\"},\"participants\":[{}]}"),1,mapper)).hasMessageContaining("无效选项");
        assertThat(RegistrationPageDefinition.answers(page,mapper.readTree("{\"enterprise\":{\"custom_12345678\":\"培训\"},\"participants\":[{}]}"),1,mapper).path("enterprise").path("custom_12345678").asText()).isEqualTo("培训");
    }
    @Test void unknownValuesAndInvalidThemeAreRejected() throws Exception {
        var page=RegistrationPageDefinition.defaults(mapper);
        assertThatThrownBy(()->RegistrationPageDefinition.answers(page,mapper.readTree("{\"enterprise\":{\"employeeId\":\"x\"},\"participants\":[{}]}"),1,mapper)).hasMessageContaining("未发布的字段");
        ((ObjectNode)page).put("primaryColor","url(javascript:alert(1))");
        assertThatThrownBy(()->RegistrationPageDefinition.validate(page)).hasMessageContaining("颜色");
    }
}
