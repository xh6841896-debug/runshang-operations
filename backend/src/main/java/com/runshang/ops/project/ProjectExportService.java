package com.runshang.ops.project;

import static com.runshang.ops.project.TemplateCatalogService.*;
import com.fasterxml.jackson.databind.*;
import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.identity.management.ProjectDirectory;
import java.io.*;
import java.time.Instant;
import java.util.*;
import org.apache.poi.xssf.streaming.SXSSFWorkbook;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 导出当前授权和筛选范围，Excel 写为文本防公式注入；报名附表按名单 ID 保留历史字段和答案。 */
@Service
@Transactional
@PreAuthorize("hasAuthority('project:read')")
public class ProjectExportService {
    private final JdbcTemplate jdbc; private final ModuleAccess access; private final ProjectService projects; private final ProjectDirectory directory; private final ProjectAudit audit; private final ObjectMapper mapper; private final SpreadsheetLayoutService layouts;
    public ProjectExportService(JdbcTemplate jdbc,ModuleAccess access,ProjectService projects,ProjectDirectory directory,ProjectAudit audit,ObjectMapper mapper,SpreadsheetLayoutService layouts) { this.jdbc=jdbc; this.access=access; this.projects=projects; this.directory=directory; this.audit=audit; this.mapper=mapper; this.layouts=layouts; }
    public byte[] export(UUID project,UUID activity,String kind,UUID subject,boolean template,String search,String status) {
        directory.lockForProjectWrite(); jdbc.queryForList("SELECT id FROM project_record WHERE id=? FOR UPDATE",project); projects.require(project);projects.requireAction(project,"project:export",false);
        if (search.length()>100 || !Set.of("","PENDING","FORMAL","WAITLIST","REJECTED","CANCELLED").contains(status)) fail("EXPORT_FILTER","导出筛选无效");
        JsonNode questions=mapper.createArrayNode(); Iterable<Map<String,Object>> rows; List<String> headers;
        if (Set.of("ROSTER","ATTENDANCE","ONLINE","EVALUATION").contains(kind)) {
            access.read(project,ExcelImportService.module(kind)); access.activity(project,activity);
            if (kind.equals("ATTENDANCE") && Objects.requireNonNull(jdbc.queryForObject("SELECT count(*) FROM attendance_node WHERE project_id=? AND activity_id=? AND id=?",Long.class,project,activity,subject))!=1) fail("EXPORT_NODE","请选择当前活动的签到节点");
            if (kind.equals("EVALUATION")) {
                var surveys=jdbc.queryForList("SELECT questions::text FROM activity_survey WHERE project_id=? AND activity_id=? AND id=?",project,activity,subject);
                if (surveys.isEmpty()) fail("SURVEY_NOT_FOUND","请选择当前活动问卷");
                try { questions=mapper.readTree((String)surveys.getFirst().get("questions")); } catch (IOException e) { throw new IllegalStateException(e); }
            }
            headers=ExcelImportMapper.headers(kind,questions);
            String pattern="%"+search.replace("!","!!").replace("%","!%").replace("_","!_")+"%";
            if (template) rows=List.of();
            else rows=switch(kind) {
                case "ROSTER" -> exportRows("SELECT name AS \"姓名\",phone AS \"手机号\",enterprise_id AS \"企业ID\",enterprise_name AS \"企业名称\",position AS \"职务\",source AS \"来源\",status AS \"名单状态\",id AS \"名单ID\",registration_data::text FROM activity_roster WHERE project_id=? AND activity_id=? AND (?='' OR status=?) AND (name ILIKE ? ESCAPE '!' OR phone ILIKE ? ESCAPE '!') ORDER BY created_at,id ",project,activity,status,status,pattern,pattern);
                // 签到只统计正式名单，并与当前状态筛选取交集，防止导出或归档扩大当前范围。
                case "ATTENDANCE" -> exportRows("""
                    SELECT r.id AS "名单ID",r.name AS "姓名",coalesce(a.status,'未登记') AS "状态",a.reason AS "登记原因"
                    FROM activity_roster r LEFT JOIN attendance_record a ON a.roster_id=r.id AND a.node_id=?
                    WHERE r.project_id=? AND r.activity_id=? AND r.status='FORMAL' AND (?='' OR r.status=?) AND (r.name ILIKE ? ESCAPE '!' OR r.phone ILIKE ? ESCAPE '!')
                    ORDER BY r.created_at,r.id
                    """,subject,project,activity,status,status,pattern,pattern);
                case "ONLINE" -> exportRows("SELECT name AS \"姓名\",phone AS \"手机号\",enterprise_name AS \"企业名称\",meeting_account AS \"会议账号\",entered_at AS \"进入时间\",left_at AS \"退出时间\",minutes AS \"观看分钟\",roster_id AS \"名单ID\" FROM online_participation WHERE project_id=? AND activity_id=? ORDER BY created_at,id ",project,activity);
                case "EVALUATION" -> evaluationRows(project,activity,subject);
                default -> throw new IllegalStateException();
            };
            if (!template) { headers=new ArrayList<>(headers); if (kind.equals("ROSTER")) headers.addAll(List.of("名单状态","名单ID")); if (kind.equals("ATTENDANCE")) headers.add("登记原因"); if (kind.equals("ONLINE")) headers.add("名单ID"); }
        } else if (kind.equals("INDICATORS")) {
            headers=List.of("指标","单位","目标","实际","口径","依据"); rows=exportRows("SELECT name AS \"指标\",unit AS \"单位\",target AS \"目标\",actual AS \"实际\",calculation AS \"口径\",explanation AS \"依据\" FROM project_indicator WHERE project_id=? ORDER BY created_at,id",project);
        } else if (kind.equals("SERVICES")) {
            access.read(project,"enterpriseService"); headers=List.of("名称","类型","状态","现状","问题","诊断","建议","反馈","结果"); rows=exportRows("SELECT name AS \"名称\",service_type AS \"类型\",status AS \"状态\",situation AS \"现状\",problem AS \"问题\",diagnosis AS \"诊断\",advice AS \"建议\",feedback AS \"反馈\",result AS \"结果\" FROM enterprise_service WHERE project_id=? ORDER BY created_at,id ",project);
        } else throw new ApiException("EXPORT_KIND","不支持的导出类型",HttpStatus.BAD_REQUEST);
        try (var workbook=new SXSSFWorkbook(100); var bytes=new ByteArrayOutputStream()) {
            workbook.setCompressTempFiles(true);
            // OOXML 继续走严格 ZIP/扫描校验；按需 ZIP64 避免默认描述符与 JDK 流式解析不兼容。
            workbook.setZip64Mode(org.apache.commons.compress.archivers.zip.Zip64Mode.AsNeeded);
            var preferences=layouts.get(kind).configuration(); var columns=layouts.columns(kind,headers,template,questions);
            var style=new SpreadsheetStyle(workbook,preferences.rowHeight());
            var sheet=workbook.createSheet(template?"导入模板":"数据"); style.header(sheet,columns,preferences.headerHeight());
            var answerColumns=SpreadsheetStyle.columns("名单ID","报名版本","资料归属","字段ID","字段名称","报名答案");
            org.apache.poi.ss.usermodel.Sheet answerSheet=null;
            int answerPage=0, answerRow=1;
            int count=0, sheetRow=1, sheetNumber=1;
            for (var values:rows) {
                if (sheetRow==1_048_576) { style.finish(sheet,columns);sheet=workbook.createSheet("数据"+(++sheetNumber)); style.header(sheet,columns,preferences.headerHeight()); sheetRow=1; }
                style.row(sheet,sheetRow++,columns,values);
                for (var answer:registrationAnswers(values)) {
                    if (answerSheet==null || answerRow==1_048_576) {
                        if (answerSheet!=null) style.finish(answerSheet,answerColumns);
                        answerSheet=workbook.createSheet(++answerPage==1?"报名补充资料":"报名补充资料"+answerPage);
                        style.header(answerSheet,answerColumns,preferences.headerHeight());
                        answerRow=1;
                    }
                    style.row(answerSheet,answerRow++,answerColumns,answer);
                }
                count++;
            }
            style.finish(sheet,columns);
            if (answerSheet!=null) style.finish(answerSheet,answerColumns);
            if (!template) {
                var info=workbook.createSheet("导出说明");var notes=SpreadsheetStyle.columns("项目","内容");style.header(info,notes,34);
                var lines=List.of(Map.<String,Object>of("项目","生成时间","内容",Instant.now().toString()),Map.<String,Object>of("项目","项目范围","内容",project.toString()),Map.<String,Object>of("项目","导出类型","内容",kind),Map.<String,Object>of("项目","筛选关键词","内容",search),Map.<String,Object>of("项目","名单状态","内容",status),Map.<String,Object>of("项目","统计口径","内容","当前授权范围内的业务明细；签到仅正式名单，未匹配线上记录不计出勤"));
                for(int i=0;i<lines.size();i++)style.row(info,i+1,notes,lines.get(i));info.setColumnWidth(0,22*256);info.setColumnWidth(1,80*256);style.finish(info,notes);
            }
            if(kind.equals("EVALUATION")){
                var description=workbook.createSheet("问卷题目");var descriptionColumns=SpreadsheetStyle.columns("题号","题目","题型","必答","选项");style.header(description,descriptionColumns,34);int line=1;
                for(JsonNode question:questions){var options=new ArrayList<String>();question.path("options").forEach(option->options.add(option.asText()));style.row(description,line++,descriptionColumns,Map.of("题号",question.path("code").asText(),"题目",question.path("title").asText(),"题型",switch(question.path("type").asText()){case "SCORE"->"评分";case "SINGLE"->"单选";case "MULTI"->"多选";default->"文本";},"必答",question.path("required").asBoolean()?"是":"否","选项",String.join("；",options)));}
                style.finish(description,descriptionColumns);
            }
            workbook.write(bytes); audit.record("PROJECT_EXPORT","project",project,project,template?"下载导入模板":"导出业务明细",null,Map.of("kind",kind,"rows",count)); return bytes.toByteArray();
        } catch (IOException e) { throw new ApiException("EXPORT_FAILED","导出失败，请稍后重试",HttpStatus.SERVICE_UNAVAILABLE); }
    }
    /** 与主表同一批记录生成附表，按版本和字段 ID 保留重名、删除和改名的字段，多选保留无歧义的 JSON 数组。 */
    private List<Map<String,Object>> registrationAnswers(Map<String,Object> row) {
        if (!(row.get("registration_data") instanceof String json) || json.equals("{}")) return List.of();
        try {
            JsonNode snapshot=mapper.readTree(json);
            var answers=new ArrayList<Map<String,Object>>();
            for (var field:snapshot.path("fields")) {
                String id=field.path("id").asText();
                if (!id.startsWith("custom_")) continue;
                boolean enterprise=field.path("scope").asText().equals("ENTERPRISE");
                var answer=snapshot.path(enterprise?"enterprise":"person").path(id);
                answers.add(Map.of("名单ID",row.get("名单ID"),"报名版本",snapshot.path("version").asInt(),
                    "资料归属",enterprise?"企业":"参会人","字段ID",id,"字段名称",field.path("label").asText(),
                    "报名答案",answer.isArray()?answer.toString():answer.asText("")));
            }
            return answers;
        } catch (IOException exception) { throw new IllegalStateException("报名资料解析失败",exception); }
    }
    private Iterable<Map<String,Object>> evaluationRows(UUID project,UUID activity,UUID survey) {
        var rows=exportRows("SELECT respondent_name AS \"姓名\",phone AS \"手机号\",roster_id AS \"名单ID\",answers::text FROM evaluation_response WHERE project_id=? AND activity_id=? AND survey_id=? ORDER BY created_at,id ",project,activity,survey);
        return () -> new Iterator<>() {
            private final Iterator<Map<String,Object>> source=rows.iterator();
            public boolean hasNext() { return source.hasNext(); }
            public Map<String,Object> next() {
            var row=source.next(); try { JsonNode answers=mapper.readTree((String)row.remove("answers")); answers.fields().forEachRemaining(entry -> { JsonNode value=entry.getValue(); row.put(entry.getKey(),value.isArray()?String.join(";",mapper.convertValue(value,new com.fasterxml.jackson.core.type.TypeReference<List<String>>() {})):value.asText()); }); } catch (IOException e) { throw new IllegalStateException(e); }
            return row;
            }
        };
    }
    /** 每批至多 1000 行，项目行锁和唯一 ID 排序保证全量导出不漏行、不重复。 */
    private Iterable<Map<String,Object>> exportRows(String sql,Object... args) {
        return () -> new Iterator<>() {
            private int offset=0, index=0;
            private List<Map<String,Object>> batch=List.of();
            private boolean finished=false;
            public boolean hasNext() {
                if (index<batch.size()) return true;
                if (finished) return false;
                Object[] parameters=Arrays.copyOf(args,args.length+1); parameters[args.length]=offset;
                batch=jdbc.queryForList(sql+" LIMIT 1000 OFFSET ?",parameters); index=0; offset+=batch.size();
                finished=batch.size()<1000;
                return !batch.isEmpty();
            }
            public Map<String,Object> next() { if (!hasNext()) throw new NoSuchElementException(); return batch.get(index++); }
        };
    }

}
