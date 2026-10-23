package com.runshang.ops.project;

import static org.assertj.core.api.Assertions.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.runshang.ops.common.exception.ApiException;
import java.util.List;
import org.junit.jupiter.api.Test;

/** 线上新版的关键文档边界：报名保留身份字段、答案只接收已发布字段，场地按旋转外框校验。 */
class OnlineVersionRulesTest {
    private final ObjectMapper mapper=new ObjectMapper();

    @Test void registrationDefaultsRemainValidAndValidationReturnsIndependentSnapshot() {
        var original=RegistrationPageDefinition.defaults(mapper);
        var snapshot=RegistrationPageDefinition.validate(original);
        ((ObjectNode)original).put("title","后来修改的草稿");
        assertThat(snapshot.path("title").asText()).isEmpty();
        assertThat(snapshot.path("fields")).hasSize(4);
    }
    @Test void registrationCannotRemoveRequiredIdentityOrUseArbitraryCss() {
        var page=RegistrationPageDefinition.defaults(mapper);
        ((ObjectNode)page.path("fields").get(2)).put("required",false);
        assertThatThrownBy(()->RegistrationPageDefinition.validate(page)).isInstanceOf(ApiException.class).hasMessageContaining("必须保留");
        var invalid=RegistrationPageDefinition.defaults(mapper);
        ((ObjectNode)invalid).put("primaryColor","url(https://example.invalid)");
        assertThatThrownBy(()->RegistrationPageDefinition.validate(invalid)).isInstanceOf(ApiException.class).hasMessageContaining("颜色");
    }
    @Test void registrationAnswersRejectUnpublishedFieldsAndInvalidChoice() {
        var page=RegistrationPageDefinition.defaults(mapper);
        var field=((com.fasterxml.jackson.databind.node.ArrayNode)page.path("fields")).addObject();
        field.put("id","custom_abcdefgh").put("scope","PERSON").put("type","SELECT").put("label","餐食").put("placeholder","").put("required",true).putArray("options").add("普通餐");
        RegistrationPageDefinition.validate(page);
        var answers=mapper.createObjectNode();
        answers.putObject("enterprise");
        var person=answers.putArray("participants").addObject();
        person.put("custom_abcdefgh","普通餐");
        assertThat(RegistrationPageDefinition.answers(page,answers,1,mapper)).isEqualTo(answers);
        person.put("custom_abcdefgh","未配置的选项");
        assertThatThrownBy(()->RegistrationPageDefinition.answers(page,answers,1,mapper)).hasMessageContaining("无效选项");
        person.removeAll().put("custom_unlisted","非法扩展");
        assertThatThrownBy(()->RegistrationPageDefinition.answers(page,answers,1,mapper)).hasMessageContaining("未发布");
    }
    @Test void venueRotationAndHeightCannotPlaceObjectsOutsideTheRoom() {
        var doc=VenueLayoutDocument.defaults(mapper,"培训场地");
        var item=((com.fasterxml.jackson.databind.node.ArrayNode)doc.path("objects")).addObject();
        item.put("id","table_1").put("type","TABLE").put("label","课桌").put("groupId","").put("locked",false).put("color","#cccccc")
            .put("x",1).put("y",2).put("width",1.8).put("length",.6).put("height",.75).put("rotation",0).put("seats",3);
        assertThat(VenueLayoutDocument.validate(doc)).isEqualTo(doc);
        item.put("x",.4).put("rotation",45);
        assertThatThrownBy(()->VenueLayoutDocument.validate(doc)).hasMessageContaining("超出场地");
        item.put("x",3).put("height",4);
        assertThatThrownBy(()->VenueLayoutDocument.validate(doc)).hasMessageContaining("超过层高");
    }
    @Test void venueRejectsOversizedRooms() {
        var doc=VenueLayoutDocument.defaults(mapper,"场地");
        ((ObjectNode)doc.path("room")).put("width",301);
        assertThatThrownBy(()->VenueLayoutDocument.validate(doc)).isInstanceOf(ApiException.class).hasMessageContaining("有效范围");
    }
    @Test void spreadsheetKeepsRequiredImportColumnsAndNewDynamicFields() {
        var columns=List.of(new SpreadsheetLayoutService.Column("姓名","参会人员",28,true),new SpreadsheetLayoutService.Column("手机号","手机号",20,false));
        var configuration=new SpreadsheetLayoutService.Configuration(30,34,columns);
        var resolved=SpreadsheetLayoutService.resolve(List.of("姓名","手机号","新增问题"),configuration,List.of("姓名"));
        assertThat(resolved).extracting(SpreadsheetLayoutService.Column::label).containsExactly("参会人员","新增问题");
        var invalid=new SpreadsheetLayoutService.Configuration(30,34,List.of(new SpreadsheetLayoutService.Column("姓名","姓名",28,false)));
        assertThatThrownBy(()->SpreadsheetLayoutService.resolve(List.of("姓名"),invalid,List.of("姓名"))).hasMessageContaining("必须保留");
    }
}
