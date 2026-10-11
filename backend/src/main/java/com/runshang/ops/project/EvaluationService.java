package com.runshang.ops.project;

import static com.runshang.ops.project.TemplateCatalogService.*;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.*;
import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.identity.management.ProjectDirectory;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 评价按场次及对象隔离；改题不能重新解释历史答卷，疑似实名重复只提示不覆盖。 */
@Service
@Transactional
@PreAuthorize("hasAuthority('project:read')")
public class EvaluationService {
    private final JdbcTemplate jdbc; private final ModuleAccess access; private final ProjectDirectory directory; private final ProjectAudit audit; private final ObjectMapper mapper;
    public EvaluationService(JdbcTemplate jdbc,ModuleAccess access,ProjectDirectory directory,ProjectAudit audit,ObjectMapper mapper) { this.jdbc=jdbc; this.access=access; this.directory=directory; this.audit=audit; this.mapper=mapper; }
    @Transactional(readOnly=true)
    public Map<String,Object> list(UUID project,UUID activity) {
        var p=access.read(project,"evaluation"); access.activity(project,activity);
        var rows=jdbc.queryForList("SELECT *,questions::text AS question_text FROM activity_survey WHERE project_id=? AND activity_id=? ORDER BY name,id",project,activity);
        rows.forEach(row -> { row.put("questions",read((String)row.remove("question_text"))); });
        return Map.of("items",rows,"templateQuestions",((JsonNode)p.get("snapshot")).path("definition").path("evaluationQuestions"));
    }
    public UUID survey(UUID project,UUID activity,UUID id,EvaluationRequests.Survey input) {
        access.write(project,"evaluation");
        if ("CANCELLED".equals(access.activity(project,activity).get("status"))) fail("ACTIVITY_CANCELLED","已取消活动不能维护评价问卷");
        validateQuestions(input.questions());
        if (input.targetKind().equals("ACTIVITY") && input.agendaId()!=null) fail("SURVEY_TARGET","活动评价不能关联课程");
        if (!input.targetKind().equals("ACTIVITY")) {
            if (input.agendaId()==null || count("SELECT count(*) FROM activity_agenda WHERE project_id=? AND activity_id=? AND id=? AND kind='COURSE' AND NOT cancelled",project,activity,input.agendaId())!=1) fail("SURVEY_TARGET","请选择当前活动的课程议程");
            if (input.targetKind().equals("LECTURER")) { access.read(project,"lecturers"); if (count("SELECT count(*) FROM activity_agenda WHERE id=? AND lecturer_id IS NOT NULL",input.agendaId())!=1) fail("SURVEY_LECTURER","此课程尚未安排讲师"); }
        }
        Map<String,Object> before=null;
        if (id!=null) {
            before=require(project,activity,id); revision(before,input.revision());
            if (count("SELECT count(*) FROM evaluation_response WHERE survey_id=?",id)>0
                    && (!read((String)before.get("questions")).equals(mapper.valueToTree(input.questions())) || !input.targetKind().equals(before.get("target_kind")) || !Objects.equals(input.agendaId(),before.get("agenda_id")))) fail("SURVEY_HAS_RESPONSES","已有答卷，不能更改题目或评价对象；请新建问卷");
        }
        if (id==null) { id=UUID.randomUUID(); jdbc.update("INSERT INTO activity_survey(id,project_id,activity_id,name,target_kind,agenda_id,questions,enabled) VALUES (?,?,?,?,?,?,?::jsonb,?)",id,project,activity,input.name().trim(),input.targetKind(),input.agendaId(),json(input.questions()),input.enabled()); }
        else jdbc.update("UPDATE activity_survey SET name=?,target_kind=?,agenda_id=?,questions=?::jsonb,enabled=?,revision=revision+1 WHERE id=?",input.name().trim(),input.targetKind(),input.agendaId(),json(input.questions()),input.enabled(),id);
        audit.record("EVALUATION_SURVEY_SAVE","activity_survey",id,project,input.reason(),before,require(project,activity,id)); return id;
    }
    static void validateQuestions(List<EvaluationRequests.Question> questions) {
        Set<String> codes=new HashSet<>();
        for (var q:questions) {
            if (!codes.add(q.code())) fail("QUESTION_DUPLICATE","题目编码不能重复");
            if (Set.of("SINGLE","MULTI").contains(q.type())) { if (q.options().size()<2 || new HashSet<>(q.options()).size()!=q.options().size()) fail("QUESTION_OPTIONS","选择题至少两个不重复选项"); }
            else if (!q.options().isEmpty()) fail("QUESTION_OPTIONS","评分和文本题不接受选项，评分统一为 1 至 5 分");
        }
    }
    public UUID response(UUID project,UUID activity,UUID survey,EvaluationRequests.Response input) {
        access.write(project,"evaluation"); var questionnaire=require(project,activity,survey);
        if ("CANCELLED".equals(access.activity(project,activity).get("status"))) fail("ACTIVITY_CANCELLED","已取消活动不能录入评价");
        if (!Boolean.TRUE.equals(questionnaire.get("enabled"))) fail("SURVEY_DISABLED","当前问卷已关闭录入");
        if (input.rosterId()!=null) { access.read(project,"roster"); if (count("SELECT count(*) FROM activity_roster WHERE project_id=? AND activity_id=? AND id=?",project,activity,input.rosterId())!=1) fail("SURVEY_ROSTER_SCOPE","关联人员必须来自当前活动名单"); }
        String phone=input.phone().replace(" ","").replace("-","");
        if (!input.duplicateAcknowledged() && count("""
            SELECT count(*) FROM evaluation_response WHERE survey_id=? AND
                ((?<>'' AND phone=?) OR (?::uuid IS NOT NULL AND roster_id=?) OR (?<>'' AND respondent_name=?))
            """,survey,phone,phone,input.rosterId(),input.rosterId(),input.respondentName().trim(),input.respondentName().trim())>0) fail("EVALUATION_DUPLICATE","可能存在重复实名评价，请核对后明确选择保留；系统不会覆盖原答卷");
        validateAnswers(read((String)questionnaire.get("questions")),input.answers());
        if (count("SELECT count(*) FROM evaluation_response WHERE survey_id=?",survey)>=20000) fail("EVALUATION_LIMIT","单问卷最多 20000 份答卷");
        UUID id=UUID.randomUUID(); jdbc.update("INSERT INTO evaluation_response(id,project_id,activity_id,survey_id,respondent_name,phone,roster_id,answers,actor_id) VALUES (?,?,?,?,?,?,?,?::jsonb,?)",id,project,activity,survey,input.respondentName().trim(),phone,input.rosterId(),json(input.answers()),directory.actor().employeeId());
        audit.record("EVALUATION_RESPONSE_CREATE","evaluation_response",id,project,input.reason(),null,Map.of("surveyId",survey,"anonymous",input.respondentName().isBlank() && phone.isBlank() && input.rosterId()==null,"duplicateAcknowledged",input.duplicateAcknowledged())); return id;
    }
    /** 不执行客户端公式，逐题验证答案类型与选项；未知题号拒绝，防止偷偷增加不可见数据。 */
    void validateAnswers(JsonNode questions,Map<String,JsonNode> answers) {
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
                case "MULTI" -> answer.isArray() && answer.size()<=20 && java.util.stream.StreamSupport.stream(answer.spliterator(),false).allMatch(a -> a.isTextual() && contains(question.path("options"),a.asText())) && new HashSet<>(mapper.convertValue(answer,List.class)).size()==answer.size();
                default -> false;
            };
            if (!valid) throw new ApiException("EVALUATION_ANSWER","答案格式或取值无效："+question.path("title").asText(),HttpStatus.BAD_REQUEST,Map.of("answers["+code+"]","答案格式或取值无效，请检查此题"));
        }
        if (!known.containsAll(answers.keySet())) fail("EVALUATION_UNKNOWN_QUESTION","答卷包含未知题目");
    }
    @Transactional(readOnly=true)
    public Map<String,Object> results(UUID project,UUID activity,UUID survey,int page) {
        access.read(project,"evaluation"); var questionnaire=require(project,activity,survey);
        if (page<0 || page>100000) fail("INVALID_PAGE","页码超出范围");
        var rows=jdbc.queryForList("SELECT id,respondent_name,roster_id,answers::text,created_at FROM evaluation_response WHERE survey_id=? ORDER BY created_at DESC,id LIMIT 25 OFFSET ?",survey,page*25);
        rows.forEach(row -> row.put("answers",read((String)row.get("answers"))));
        // 分数统计直接展开已校验答案，匿名和实名都按独立明细计数，不按姓名去重。
        var scores=jdbc.queryForList("""
            SELECT a.key AS code,count(*) AS count,avg((a.value::text)::numeric) AS average
            FROM evaluation_response r CROSS JOIN LATERAL jsonb_each(r.answers) a
            WHERE r.survey_id=? AND jsonb_typeof(a.value)='number' GROUP BY a.key ORDER BY a.key
            """,survey);
        // 选择题按选项统计选择次数；多选同一答卷可贡献多个选项，不把选择次数当答卷总数。
        var choices=jdbc.queryForList("""
            SELECT q.value->>'code' AS code,o.option,count(r.id) AS count
            FROM activity_survey s CROSS JOIN LATERAL jsonb_array_elements(s.questions) q
            CROSS JOIN LATERAL jsonb_array_elements_text(q.value->'options') o(option)
            LEFT JOIN evaluation_response r ON r.survey_id=s.id AND
              ((q.value->>'type'='SINGLE' AND r.answers->>(q.value->>'code')=o.option)
               OR (q.value->>'type'='MULTI' AND jsonb_exists(r.answers->(q.value->>'code'),o.option)))
            WHERE s.id=? AND q.value->>'type' IN ('SINGLE','MULTI')
            GROUP BY q.value->>'code',o.option ORDER BY code,o.option
            """,survey);
        return Map.of("items",rows,"total",count("SELECT count(*) FROM evaluation_response WHERE survey_id=?",survey),"page",page,"scores",scores,"choices",choices,"questions",read((String)questionnaire.get("questions")),
                "feedback",jdbc.queryForList("SELECT feedback_date,channel,notes,created_at FROM evaluation_feedback WHERE survey_id=? ORDER BY created_at DESC,id",survey));
    }
    public void feedback(UUID project,UUID activity,UUID survey,EvaluationRequests.Feedback input) {
        access.write(project,"evaluation"); require(project,activity,survey); UUID id=UUID.randomUUID();
        if (input.feedbackDate().isAfter(java.time.LocalDate.now(java.time.ZoneId.of("Asia/Shanghai")))) fail("FEEDBACK_DATE","反馈日期不能晚于今天");
        jdbc.update("INSERT INTO evaluation_feedback(id,project_id,activity_id,survey_id,feedback_date,channel,notes,actor_id) VALUES (?,?,?,?,?,?,?,?)",id,project,activity,survey,input.feedbackDate(),input.channel().trim(),input.notes().trim(),directory.actor().employeeId());
        audit.record("EVALUATION_FEEDBACK","evaluation_feedback",id,project,input.reason(),null,input);
    }
    private boolean contains(JsonNode options,String value) { for (JsonNode option:options) if (value.equals(option.asText())) return true; return false; }
    private Map<String,Object> require(UUID project,UUID activity,UUID survey) { var rows=jdbc.queryForList("SELECT id,name,target_kind,agenda_id,questions::text,enabled,revision FROM activity_survey WHERE project_id=? AND activity_id=? AND id=?",project,activity,survey); if (rows.isEmpty()) throw new ApiException("SURVEY_NOT_FOUND","问卷不存在或无权访问",HttpStatus.NOT_FOUND); return rows.getFirst(); }
    private long count(String sql,Object... args) { return Objects.requireNonNull(jdbc.queryForObject(sql,Long.class,args)); }
    private JsonNode read(String text) { try { return mapper.readTree(text); } catch (JsonProcessingException e) { throw new IllegalStateException(e); } }
    private String json(Object value) { try { return mapper.writeValueAsString(value); } catch (JsonProcessingException e) { throw new IllegalStateException(e); } }
}
