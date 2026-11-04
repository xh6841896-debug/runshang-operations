package com.runshang.ops.project;

import static com.runshang.ops.project.TemplateCatalogService.fail;
import com.fasterxml.jackson.databind.JsonNode;
import com.runshang.ops.common.exception.ApiException;
import java.util.*;
import org.springframework.http.HttpStatus;

/** 内部录入和公开填答共用答案校验；不携带员工授权或公开访问能力。 */
final class EvaluationAnswerValidator {
 private EvaluationAnswerValidator(){}
 static void validate(JsonNode questions,Map<String,JsonNode> answers) {
        Set<String> known=new HashSet<>();
        for (JsonNode question:questions) {
            String code=question.path("code").asText(),type=question.path("type").asText(); known.add(code); JsonNode answer=answers.get(code);
            boolean empty=answer==null || answer.isNull() || (answer.isTextual() && answer.asText().isBlank()) || (answer.isArray() && answer.isEmpty());
            if (empty) { if (question.path("required").asBoolean()) throw new ApiException("EVALUATION_REQUIRED","必答题未填写："+question.path("title").asText(),HttpStatus.BAD_REQUEST,Map.of("answers["+code+"]","请填写此题")); continue; }
            boolean valid=switch(type) {
                // 先确认不会发生整数截断，再校验评分；持久化的原值必须也在 1 至 5 内。
                case "SCORE" -> answer.isIntegralNumber() && answer.canConvertToInt() && answer.intValue()>=1 && answer.intValue()<=5;
                case "TEXT" -> answer.isTextual() && answer.asText().length()<=2000;
                case "SINGLE" -> answer.isTextual() && contains(question.path("options"),answer.asText());
                case "MULTI" -> answer.isArray() && answer.size()<=20 && java.util.stream.StreamSupport.stream(answer.spliterator(),false).allMatch(a -> a.isTextual() && contains(question.path("options"),a.asText())) && java.util.stream.StreamSupport.stream(answer.spliterator(),false).map(JsonNode::asText).collect(java.util.stream.Collectors.toSet()).size()==answer.size();
                default -> false;
            };
            if (!valid) throw new ApiException("EVALUATION_ANSWER","答案格式或取值无效："+question.path("title").asText(),HttpStatus.BAD_REQUEST,Map.of("answers["+code+"]","答案格式或取值无效，请检查此题"));
        }
        if (!known.containsAll(answers.keySet())) fail("EVALUATION_UNKNOWN_QUESTION","答卷包含未知题目");
    }
 private static boolean contains(JsonNode options,String value){for(JsonNode option:options)if(value.equals(option.asText()))return true;return false;}
}
