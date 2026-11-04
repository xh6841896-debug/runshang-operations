package com.runshang.ops.project;

import com.fasterxml.jackson.databind.*;
import com.runshang.ops.common.exception.ApiException;
import jakarta.validation.constraints.*;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.runshang.ops.identity.management.ProjectDirectory;

/** 公开入口只发布题目与接收匿名答卷；内部发布仍验证项目范围、模块和修订号。 */
@Service @Transactional
public class PublicSurveyService {
 public record Publication(@NotNull @PositiveOrZero Long revision,@NotNull Boolean enabled) {}
 public record Submission(@NotNull UUID submissionId,@NotNull @PositiveOrZero Long revision,
        @NotNull @Size(max=50) Map<@NotBlank @Size(max=32) String,@NotNull JsonNode> answers) {}
 private final JdbcTemplate jdbc;private final ModuleAccess access;private final ProjectService projects;private final PublicEntryLinks links;
 private final ProjectDirectory directory;private final ProjectAudit audit;private final ObjectMapper mapper;
 public PublicSurveyService(JdbcTemplate jdbc,ModuleAccess access,ProjectService projects,PublicEntryLinks links,ProjectDirectory directory,ProjectAudit audit,ObjectMapper mapper){this.jdbc=jdbc;this.access=access;this.projects=projects;this.links=links;this.directory=directory;this.audit=audit;this.mapper=mapper;}
 @PreAuthorize("hasAuthority('project:read')") @Transactional(readOnly=true)
 public Map<String,Object> publication(UUID project,UUID activity,UUID survey){
  projects.requireManage(access.read(project,"evaluation"));access.activity(project,activity);var row=survey(project,activity,survey);
  var found=jdbc.queryForList("SELECT token,enabled FROM activity_survey_link WHERE survey_id=?",survey);
  String base="";try{base=links.base();}catch(ApiException unavailable){if(!unavailable.code().equals("REGISTRATION_ADDRESS"))throw unavailable;}
  boolean enabled=!found.isEmpty()&&Boolean.TRUE.equals(found.getFirst().get("enabled"));
  String url=enabled&&!base.isEmpty()?base+"/survey/"+found.getFirst().get("token"):"";
  boolean accepting=enabled&&available((String)found.getFirst().get("token"));
  return Map.of("enabled",enabled,"accepting",accepting,"configured",!base.isEmpty(),"url",url,"qr",url.isEmpty()?"":links.qr(url),"revision",row.get("revision"));
 }
 @PreAuthorize("hasAuthority('project:read')")
 public Map<String,Object> publish(UUID project,UUID activity,UUID survey,Publication input){
  access.write(project,"evaluation");access.activity(project,activity);var row=survey(project,activity,survey);TemplateCatalogService.revision(row,input.revision());
  if(input.enabled()){
   links.base();if(!Boolean.TRUE.equals(row.get("enabled")))TemplateCatalogService.fail("SURVEY_DISABLED","请先启用问卷再发布");
   jdbc.update("INSERT INTO activity_survey_link(survey_id,token,created_by) VALUES (?,?,?) ON CONFLICT(survey_id) DO UPDATE SET enabled=true,updated_at=now()",survey,links.token(),directory.actor().employeeId());
  }else jdbc.update("UPDATE activity_survey_link SET enabled=false,updated_at=now() WHERE survey_id=?",survey);
  jdbc.update("UPDATE activity_survey SET revision=revision+1 WHERE id=?",survey);
  if(input.enabled()&&!available((String)jdbc.queryForMap("SELECT token FROM activity_survey_link WHERE survey_id=?",survey).get("token")))TemplateCatalogService.fail("SURVEY_UNAVAILABLE","当前活动或评价对象不能发布问卷");
  audit.record(input.enabled()?"SURVEY_PUBLIC_OPEN":"SURVEY_PUBLIC_CLOSE","activity_survey",survey,project,input.enabled()?"发布扫码问卷":"暂停扫码收集",null,Map.of("enabled",input.enabled()));
  return publication(project,activity,survey);
 }
 @PreAuthorize("permitAll()") @Transactional(readOnly=true)
 public Map<String,Object> info(String token){var row=context(token);return Map.of("id",row.get("id"),"name",row.get("name"),"activityName",row.get("activity_name"),"revision",row.get("revision"),"questions",read((String)row.get("question_text")));}
 @PreAuthorize("permitAll()")
 public void submit(String token,Submission input){
  var initial=context(token);UUID project=(UUID)initial.get("project_id"),survey=(UUID)initial.get("id");
  // 与结项、改题、暂停发布共用项目行锁；锁后重查公开条件，不能写入已冻结业务。
  jdbc.queryForList("SELECT id FROM project_record WHERE id=? FOR UPDATE",project);var row=context(token);
  if(jdbc.queryForObject("SELECT count(*) FROM evaluation_response WHERE survey_id=? AND public_submission_id=?",Long.class,survey,input.submissionId())>0)return;
  if(((Number)row.get("revision")).longValue()!=input.revision())throw new ApiException("SURVEY_CHANGED","问卷已更新，请刷新问卷后重新填写",HttpStatus.CONFLICT);
  EvaluationAnswerValidator.validate(read((String)row.get("question_text")),input.answers());
  if(jdbc.queryForObject("SELECT count(*) FROM evaluation_response WHERE survey_id=?",Long.class,survey)>=20000)TemplateCatalogService.fail("EVALUATION_LIMIT","当前问卷已达到收集上限");
  UUID response=UUID.randomUUID();
  try{jdbc.update("INSERT INTO evaluation_response(id,project_id,activity_id,survey_id,respondent_name,phone,answers,actor_id,public_submission_id) VALUES (?,?,?,?,'','',?::jsonb,NULL,?)",response,project,row.get("activity_id"),survey,mapper.writeValueAsString(input.answers()),input.submissionId());}
  catch(com.fasterxml.jackson.core.JsonProcessingException failure){throw new IllegalStateException(failure);}
  audit.externalSurvey((UUID)row.get("department_id"),project,survey,response);
 }
 private Map<String,Object> survey(UUID project,UUID activity,UUID id){var rows=jdbc.queryForList("SELECT id,enabled,revision FROM activity_survey WHERE id=? AND project_id=? AND activity_id=?",id,project,activity);if(rows.isEmpty())unavailable();return rows.getFirst();}
 private static final String PUBLIC_CONTEXT="""
  SELECT s.id,s.project_id,p.department_id,s.activity_id,s.name,s.revision,s.questions::text AS question_text,a.name AS activity_name
  FROM activity_survey_link l JOIN activity_survey s ON s.id=l.survey_id JOIN project_record p ON p.id=s.project_id
  JOIN project_activity a ON a.id=s.activity_id AND a.project_id=p.id LEFT JOIN activity_agenda g ON g.id=s.agenda_id AND g.activity_id=a.id
  WHERE l.token=? AND l.enabled AND s.enabled AND p.deleted_at IS NULL AND p.status='ACTIVE' AND a.status<>'CANCELLED'
   AND jsonb_exists(coalesce(p.enabled_modules,p.template_snapshot->'definition'->'modules'),'evaluation')
   AND (s.target_kind='ACTIVITY' OR (g.id IS NOT NULL AND NOT g.cancelled))
   AND (s.target_kind<>'LECTURER' OR (g.lecturer_id IS NOT NULL AND jsonb_exists(coalesce(p.enabled_modules,p.template_snapshot->'definition'->'modules'),'lecturers')))
  """;
 private boolean available(String token){return !jdbc.queryForList(PUBLIC_CONTEXT,token).isEmpty();}
 private Map<String,Object> context(String token){if(token==null||!token.matches("[A-Za-z0-9_-]{43}"))unavailable();var rows=jdbc.queryForList(PUBLIC_CONTEXT,token);if(rows.isEmpty())unavailable();return rows.getFirst();}
 private JsonNode read(String value){try{return mapper.readTree(value);}catch(com.fasterxml.jackson.core.JsonProcessingException failure){throw new IllegalStateException(failure);}}
 private static void unavailable(){throw new ApiException("SURVEY_UNAVAILABLE","问卷未发布、已停收或暂不可用",HttpStatus.NOT_FOUND);}
}
