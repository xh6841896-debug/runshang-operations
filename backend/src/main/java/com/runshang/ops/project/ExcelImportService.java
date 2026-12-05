package com.runshang.ops.project;

import static com.runshang.ops.project.TemplateCatalogService.*;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.*;
import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.identity.management.ProjectDirectory;
import com.runshang.ops.project.files.FileSafety;
import java.io.*;
import java.util.*;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.apache.poi.openxml4j.util.ZipSecureFile;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.multipart.MultipartFile;

/** 扫描后解析 Excel，预览绑定当前员工且限时；提交逐行独立事务，禁止公式和任意题目映射。 */
@Service
@Transactional
@PreAuthorize("hasAuthority('project:read')")
public class ExcelImportService {
    private final TransactionTemplate transactions;
    private final JdbcTemplate jdbc; private final ModuleAccess access; private final FileSafety safety; private final ProjectDirectory directory;
    private final ObjectMapper mapper; private final SpreadsheetLayoutService layouts; private final ExcelImportMapper inputs; private final RosterService roster; private final OnlineParticipationService online; private final EvaluationService evaluation; private final ResourceService resources;
    public ExcelImportService(JdbcTemplate jdbc,ModuleAccess access,FileSafety safety,ProjectDirectory directory,ObjectMapper mapper,ExcelImportMapper inputs,RosterService roster,OnlineParticipationService online,EvaluationService evaluation,ResourceService resources,PlatformTransactionManager transactionManager,SpreadsheetLayoutService layouts) {
        this.jdbc=jdbc; this.access=access; this.safety=safety; this.directory=directory; this.mapper=mapper;this.layouts=layouts; this.inputs=inputs; this.roster=roster; this.online=online; this.evaluation=evaluation; this.resources=resources; this.transactions=new TransactionTemplate(transactionManager);
    }
    @Transactional(propagation=Propagation.NOT_SUPPORTED)
    public Map<String,Object> preview(UUID project,UUID activity,String kind,UUID subject,MultipartFile file) {
        // 杀毒扫描不占用事务；解析与暂存重新校验当前问卷和授权，不能沿用扫描前权限。
        transactions.executeWithoutResult(tx -> { authorize(project,activity,kind); questions(project,activity,kind,subject); });
        var clean=safety.prepare(file);
        return transactions.execute(tx -> previewClean(project,activity,kind,subject,clean));
    }
    private Map<String,Object> previewClean(UUID project,UUID activity,String kind,UUID subject,FileSafety.CleanFile clean) {
        authorize(project,activity,kind); JsonNode questions=questions(project,activity,kind,subject);
        if (!clean.name().toLowerCase(Locale.ROOT).endsWith(".xlsx") || clean.bytes().length>10*1024*1024) fail("IMPORT_FILE","导入仅支持不超过 10MB 的 XLSX");
        UUID batch=UUID.randomUUID(); List<Map<String,Object>> rows=new ArrayList<>();
        // 限制压缩膨胀和单条 XML 大小；不降低 POI 默认压缩比保护，不执行公式求值。
        ZipSecureFile.setMaxEntrySize(20*1024*1024); ZipSecureFile.setMaxTextSize(20*1024*1024);
        try (var workbook=new XSSFWorkbook(new ByteArrayInputStream(clean.bytes()))) {
            if (workbook.getNumberOfSheets()!=1) fail("IMPORT_SHEETS","请只保留一个数据工作表");
            var sheet=workbook.getSheetAt(0); if (sheet.getLastRowNum()>500 || sheet.getRow(0)==null) fail("IMPORT_ROWS","一次最多导入 500 行，首行必须是列名");
            var header=sheet.getRow(0); var allowed=ExcelImportMapper.headers(kind,questions); var aliases=layouts.aliases(kind,allowed); var names=new ArrayList<String>(); var canonical=new ArrayList<String>();
            if (header.getLastCellNum()>60) fail("IMPORT_COLUMNS","导入列数超过范围");
            for (int column=0;column<header.getLastCellNum();column++) { String name=cell(header.getCell(column)); String key=aliases.get(name); if (key==null || canonical.contains(key)) fail("IMPORT_HEADER","列名未知或重复，请使用当前导入模板列名"); names.add(name);canonical.add(key); }
            if (!canonical.containsAll(SpreadsheetLayoutService.required(kind,questions))) fail("IMPORT_HEADER","缺少业务必需列，请使用当前导入模板");
            jdbc.update("INSERT INTO project_import_batch(id,project_id,activity_id,subject_id,kind,actor_id) VALUES (?,?,?,?,?,?)",batch,project,activity,subject,kind,directory.actor().employeeId());
            Set<String> phones=new HashSet<>();
            for (int number=1;number<=sheet.getLastRowNum();number++) {
                var row=sheet.getRow(number); if (row==null) continue;
                Map<String,String> values=new LinkedHashMap<>(); String error="",warning="";
                try {
                    if (row.getLastCellNum()>names.size()) throw new IllegalArgumentException("此行包含无列名的数据");
                    for (int column=0;column<names.size();column++) values.put(canonical.get(column),cell(row.getCell(column)));
                    if (values.values().stream().allMatch(String::isBlank)) continue;
                    Object mapped=inputs.input(kind,values,false,"Excel 导入",questions);
                    if (mapped instanceof EvaluationRequests.Response response) evaluation.validateAnswers(questions,response.answers());
                    if (mapped instanceof ResourceService.Input enterprise && !enterprise.creditCode().isBlank()
                            && Objects.requireNonNull(jdbc.queryForObject("SELECT count(*) FROM business_resource WHERE credit_code=?",Long.class,enterprise.creditCode()))>0) error="统一社会信用代码已存在，请关联或合并现有企业";
                    if (mapped instanceof ResourceService.Input enterprise && enterprise.kind()==ResourceService.Kind.ENTERPRISE && enterprise.creditCode().isBlank()) warning="无信用代码，请核对名称及地区；疑似重复将进入待复核队列";
                    String phone=values.getOrDefault("手机号","").replace(" ","").replace("-","");
                    if (!phone.isBlank()) {
                        boolean repeated=!phones.add(phone);
                        if (kind.equals("ROSTER")) repeated|=Objects.requireNonNull(jdbc.queryForObject("SELECT count(*) FROM activity_roster WHERE project_id=? AND activity_id=? AND phone=?",Long.class,project,activity,phone))>0;
                        if (kind.equals("EVALUATION")) repeated|=Objects.requireNonNull(jdbc.queryForObject("SELECT count(*) FROM evaluation_response WHERE survey_id=? AND phone=?",Long.class,subject,phone))>0;
                        if (repeated) warning="疑似重复手机号，提交前须人工确认保留";
                    }
                } catch (IllegalArgumentException e) { error="行字段格式不符，请核对必填项、日期、名单ID及题目类型"; }
                catch (java.time.DateTimeException e) { error="日期必须为带时区的 ISO 格式，例如 2026-09-28T09:00:00+08:00"; }
                catch (ApiException e) { error=e.getMessage(); }
                jdbc.update("INSERT INTO project_import_row(batch_id,row_number,data,error,warning) VALUES (?,?,?::jsonb,?,?)",batch,number+1,json(values),error,warning);
                var display=new LinkedHashMap<String,String>();for(int c=0;c<names.size();c++)display.put(names.get(c),values.getOrDefault(canonical.get(c),""));
                rows.add(Map.of("row",number+1,"data",display,"error",error,"warning",warning));
            }
            return Map.of("batchId",batch,"rows",rows,"headers",names,"expiresInMinutes",30,"questions",questions);
        } catch (IOException | IllegalArgumentException e) { throw new ApiException("IMPORT_PARSE_FAILED","无法安全读取 Excel 文件，请检查模板、列名和单元格格式",HttpStatus.BAD_REQUEST); }
    }
    /** 单行事务包含幂等标记和业务写入；某行失败只回滚该行，其他正确行仍可成功。 */
    public UUID apply(UUID project,UUID batch,int number,boolean duplicates,String reason) {
        directory.lockForWrite();
        // 与过期清理使用同一批次行锁，正在提交的单行不会被清理任务删掉暂存数据。
        var batches=jdbc.queryForList("SELECT * FROM project_import_batch WHERE id=? AND project_id IS NOT DISTINCT FROM ?::uuid AND actor_id=? AND expires_at>now() FOR UPDATE",batch,project,directory.actor().employeeId());
        if (batches.isEmpty()) fail("IMPORT_EXPIRED","预览已过期或不属于当前员工，请重新导入"); var entry=batches.getFirst();
        String kind=(String)entry.get("kind"); UUID activity=(UUID)entry.get("activity_id"),subject=(UUID)entry.get("subject_id");
        authorize(project,activity,kind);
        var records=jdbc.queryForList("SELECT * FROM project_import_row WHERE batch_id=? AND row_number=? FOR UPDATE",batch,number);
        if (records.isEmpty()) fail("IMPORT_ROW_NOT_FOUND","所选行不在当前预览中"); var row=records.getFirst();
        if (row.get("applied_id")!=null) return (UUID)row.get("applied_id");
        if (!row.get("error").toString().isBlank()) fail("IMPORT_ROW_INVALID","此行有错误，请修改 Excel 后重新导入");
        if (!duplicates && !row.get("warning").toString().isBlank()) fail("IMPORT_DUPLICATE","请先核对重复提示并确认保留");
        try {
            Map<String,String> data=mapper.readValue(row.get("data").toString(),new TypeReference<>() {});
            Object input=inputs.input(kind,data,duplicates,reason,questions(project,activity,kind,subject));
            UUID id=switch(kind) {
                case "ENTERPRISE","LECTURER","VENUE" -> resources.save(null,(ResourceService.Input)input);
                case "ROSTER" -> roster.save(project,activity,null,(ActivityRequests.Roster)input);
                case "ONLINE" -> online.create(project,activity,(OnlineParticipationService.Input)input);
                case "EVALUATION" -> evaluation.response(project,activity,subject,(EvaluationRequests.Response)input);
                case "ATTENDANCE" -> { roster.mark(project,activity,subject,(ActivityRequests.Attendance)input); yield ((ActivityRequests.Attendance)input).rosterIds().iterator().next(); }
                default -> throw new IllegalArgumentException();
            };
            jdbc.update("UPDATE project_import_row SET applied_id=? WHERE batch_id=? AND row_number=?",id,batch,number); return id;
        } catch (com.fasterxml.jackson.core.JsonProcessingException | IllegalArgumentException e) { fail("IMPORT_ROW_INVALID","导入行格式已失效，请重新预览"); return null; }
    }
    private JsonNode questions(UUID project,UUID activity,String kind,UUID subject) {
        if (kind.equals("ATTENDANCE") && Objects.requireNonNull(jdbc.queryForObject("SELECT count(*) FROM attendance_node WHERE project_id=? AND activity_id=? AND id=?",Long.class,project,activity,subject))!=1) fail("IMPORT_NODE","请选择当前活动签到节点");
        if (!kind.equals("EVALUATION")) return mapper.createArrayNode();
        var rows=jdbc.queryForList("SELECT questions::text FROM activity_survey WHERE project_id=? AND activity_id=? AND id=? AND enabled=true",project,activity,subject);
        if (rows.isEmpty()) fail("IMPORT_SURVEY","请选择当前活动启用的问卷");
        try { return mapper.readTree((String)rows.getFirst().get("questions")); } catch (com.fasterxml.jackson.core.JsonProcessingException e) { throw new IllegalStateException(e); }
    }
    static String module(String kind) { return switch(kind) { case "ROSTER" -> "roster"; case "ATTENDANCE","ONLINE" -> "attendance"; case "EVALUATION" -> "evaluation"; default -> throw new ApiException("IMPORT_KIND","导入类型无效",HttpStatus.BAD_REQUEST); }; }
    /** 共享主档只允许资源管理员；评价允许活动结束后补录，其他执行导入要求活动仍在计划中。 */
    private void authorize(UUID project,UUID activity,String kind) {
        if (ExcelImportMapper.sharedResource(kind)) {
            directory.lockForWrite();
            if (!directory.admin() || project!=null || activity!=null || !directory.canManageResources()) throw new ApiException("RESOURCE_IMPORT_FORBIDDEN","仅具备资源维护权限的系统管理员可导入共享主档",HttpStatus.FORBIDDEN);
        } else {
            access.write(project,module(kind));
            if (kind.equals("EVALUATION")) { if ("CANCELLED".equals(access.activity(project,activity).get("status"))) fail("ACTIVITY_CANCELLED","已取消活动不能导入评价"); }
            else access.activeActivity(project,activity);
        }
    }
    private String cell(Cell cell) { if (cell==null) return ""; if (cell.getCellType()==CellType.FORMULA || cell.getCellType()==CellType.ERROR) throw new IllegalArgumentException("公式或错误单元格不允许导入"); String value=new DataFormatter(Locale.ROOT).formatCellValue(cell).trim(); if (value.length()>3000) throw new IllegalArgumentException("单元格过长"); return value; }
    private String json(Object value) { try { return mapper.writeValueAsString(value); } catch (com.fasterxml.jackson.core.JsonProcessingException e) { throw new IllegalStateException(e); } }
}
