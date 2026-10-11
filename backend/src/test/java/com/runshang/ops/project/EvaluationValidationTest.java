package com.runshang.ops.project;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowableOfType;
import static org.mockito.Mockito.mock;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.identity.management.ProjectDirectory;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;

/** 答卷校验明确返回对应题号；录入人员无需回到表单顶部猜测哪一道题填写错误。 */
class EvaluationValidationTest {
    private final ObjectMapper mapper = new ObjectMapper();
    private final EvaluationService service = new EvaluationService(mock(JdbcTemplate.class), mock(ModuleAccess.class),
            mock(ProjectDirectory.class), mock(ProjectAudit.class), mapper);

    @Test void requiredQuestionPointsToItsAnswerControl() throws Exception {
        var questions = mapper.readTree("[{\"code\":\"service\",\"title\":\"服务评价\",\"type\":\"TEXT\",\"required\":true}]");
        var error = catchThrowableOfType(() -> service.validateAnswers(questions, Map.of()), ApiException.class);
        assertThat(error.code()).isEqualTo("EVALUATION_REQUIRED");
        assertThat(error.fields()).containsExactly(Map.entry("answers[service]", "请填写此题"));
    }

    @Test void invalidScorePointsToItsQuestionAndDoesNotExposeSubmittedValue() throws Exception {
        var questions = mapper.readTree("[{\"code\":\"score\",\"title\":\"评分\",\"type\":\"SCORE\",\"required\":true}]");
        var invalid = mapper.readTree("999");
        var error = catchThrowableOfType(() -> service.validateAnswers(questions, Map.of("score", invalid)), ApiException.class);
        assertThat(error.code()).isEqualTo("EVALUATION_ANSWER");
        assertThat(error.fields()).containsKey("answers[score]");
        assertThat(error.fields().toString()).doesNotContain("999");
        service.validateAnswers(questions, Map.of("score", mapper.readTree("5")));
    }
}
