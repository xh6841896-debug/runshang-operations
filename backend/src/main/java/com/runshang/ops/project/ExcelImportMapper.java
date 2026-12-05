package com.runshang.ops.project;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.*;
import jakarta.validation.Validator;
import java.time.OffsetDateTime;
import java.util.*;
import org.springframework.stereotype.Component;

/** 规范字段导入契约（可配置标题在预览阶段映射），题目编码即评价列映射；所有行进入业务服务前再次执行 Bean Validation。 */
@Component
public class ExcelImportMapper {
    private final ObjectMapper mapper; private final Validator validator;
    public ExcelImportMapper(ObjectMapper mapper,Validator validator) { this.mapper=mapper; this.validator=validator; }
    // 共享主档类型不使用活动上下文，模板、预览和提交共用白名单。
    static boolean sharedResource(String kind) { return Set.of("ENTERPRISE","LECTURER","VENUE").contains(kind); }
    public Object input(String kind,Map<String,String> row,boolean duplicates,String reason,JsonNode questions) {
        Object value=switch(kind) {
            case "ENTERPRISE" -> new ResourceService.Input(ResourceService.Kind.ENTERPRISE,text(row,"企业名称"),text(row,"地区"),text(row,"信用代码"),
                    new ResourceService.Profile(text(row,"联系人"),text(row,"联系电话"),"",text(row,"行业"),text(row,"经营及外贸状态"),"","","",0,"","",""),"ACTIVE",0L,duplicates,reason);
            case "LECTURER" -> new ResourceService.Input(ResourceService.Kind.LECTURER,text(row,"姓名"),text(row,"地区"),"",
                    new ResourceService.Profile(text(row,"联系人"),text(row,"联系电话"),"","","",text(row,"擅长领域"),
                            text(row,"机构名称"),text(row,"讲师类型"),0,"","","",text(row,"讲师本人电话"),text(row,"职务")),"ACTIVE",0L,duplicates,reason);
            case "VENUE" -> new ResourceService.Input(ResourceService.Kind.VENUE,text(row,"场地名称"),text(row,"地区"),"",
                    new ResourceService.Profile(text(row,"联系人"),text(row,"联系电话"),text(row,"场地地址"),"","","","",
                            text(row,"场地类型"),text(row,"容纳人数").isBlank()?0:Integer.parseInt(text(row,"容纳人数")),
                            text(row,"设施及适用活动"),"",""),"ACTIVE",0L,duplicates,reason);
            case "ROSTER" -> new ActivityRequests.Roster(text(row,"姓名"),text(row,"手机号"),uuid(row,"企业ID"),text(row,"企业名称"),text(row,"职务"),text(row,"来源"),0L,duplicates,reason);
            case "ONLINE" -> new OnlineParticipationService.Input(text(row,"姓名"),text(row,"手机号"),text(row,"企业名称"),text(row,"会议账号"),OffsetDateTime.parse(text(row,"进入时间")),OffsetDateTime.parse(text(row,"退出时间")),Integer.parseInt(text(row,"观看分钟")),reason);
            case "ATTENDANCE" -> new ActivityRequests.Attendance(Set.of(requiredUuid(row,"名单ID")),status(text(row,"状态")),true,reason);
            case "EVALUATION" -> new EvaluationRequests.Response(text(row,"姓名"),text(row,"手机号"),uuid(row,"名单ID"),answers(row,questions),duplicates,reason);
            default -> throw new IllegalArgumentException("不支持的导入类型");
        };
        var violations=validator.validate(value);
        if (!violations.isEmpty()) throw new IllegalArgumentException("必填字段、长度或格式无效："+violations.iterator().next().getPropertyPath());
        if (value instanceof ResourceService.Input resource) ResourceService.validateProfile(resource);
        return value;
    }
    private Map<String,JsonNode> answers(Map<String,String> row,JsonNode questions) {
        Map<String,JsonNode> answers=new LinkedHashMap<>();
        for (JsonNode question:questions) {
            String code=question.path("code").asText(),value=text(row,code); if (value.isBlank()) continue;
            answers.put(code,switch(question.path("type").asText()) {
                case "SCORE" -> IntNode.valueOf(Integer.parseInt(value));
                case "MULTI" -> mapper.valueToTree(Arrays.stream(value.split("[;；]",-1)).map(String::trim).filter(v -> !v.isEmpty()).toList());
                default -> TextNode.valueOf(value);
            });
        }
        return answers;
    }
    public static List<String> headers(String kind,JsonNode questions) {
        return switch(kind) {
            case "ENTERPRISE" -> List.of("企业名称","地区","信用代码","联系人","联系电话","行业","经营及外贸状态");
            case "LECTURER" -> List.of("姓名","讲师类型","机构名称","职务","地区","讲师本人电话","联系人","联系电话","擅长领域");
            case "VENUE" -> List.of("场地名称","场地类型","场地地址","地区","容纳人数","联系人","联系电话","设施及适用活动");
            case "ROSTER" -> List.of("姓名","手机号","企业ID","企业名称","职务","来源");
            case "ONLINE" -> List.of("姓名","手机号","企业名称","会议账号","进入时间","退出时间","观看分钟");
            case "ATTENDANCE" -> List.of("名单ID","姓名","状态");
            case "EVALUATION" -> { var headers=new ArrayList<>(List.of("姓名","手机号","名单ID")); questions.forEach(q -> headers.add(q.path("code").asText())); yield headers; }
            default -> throw new IllegalArgumentException("导入类型无效");
        };
    }
    private String text(Map<String,String> row,String key) { return row.getOrDefault(key,"").trim(); }
    private UUID uuid(Map<String,String> row,String key) { String value=text(row,key); return value.isBlank()?null:UUID.fromString(value); }
    private UUID requiredUuid(Map<String,String> row,String key) { UUID id=uuid(row,key); if (id==null) throw new IllegalArgumentException("缺少名单标识"); return id; }
    private String status(String text) { return Map.of("正常","PRESENT","迟到","LATE","早退","EARLY","请假","LEAVE","缺席","ABSENT","补签","MAKEUP").getOrDefault(text,text); }
}
