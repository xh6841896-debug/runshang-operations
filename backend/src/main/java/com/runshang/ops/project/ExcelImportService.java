package com.runshang.ops.project;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.identity.management.ProjectDirectory;
import com.runshang.ops.project.files.FileSafety;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.time.DateTimeException;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import org.apache.poi.openxml4j.util.ZipSecureFile;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.CellType;
import org.apache.poi.ss.usermodel.DataFormatter;
import org.apache.poi.xssf.usermodel.XSSFRow;
import org.apache.poi.xssf.usermodel.XSSFSheet;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.multipart.MultipartFile;

/** 导入只解析已扫描表格，按模板列映射校验，不执行单元格公式。 */
@Service
@Transactional
@PreAuthorize("hasAuthority('project:read')")
public class ExcelImportService {
    private final TransactionTemplate transactions;
    private final JdbcTemplate jdbc;
    private final ModuleAccess access;
    private final FileSafety safety;
    private final ProjectDirectory directory;
    private final ObjectMapper mapper;
    private final SpreadsheetLayoutService layouts;
    private final ExcelImportMapper inputs;
    private final RosterService roster;
    private final OnlineParticipationService online;
    private final EvaluationService evaluation;
    private final ResourceService resources;

    public ExcelImportService(
        JdbcTemplate jdbc,
        ModuleAccess access,
        FileSafety safety,
        ProjectDirectory directory,
        ObjectMapper mapper,
        ExcelImportMapper inputs,
        RosterService roster,
        OnlineParticipationService online,
        EvaluationService evaluation,
        ResourceService resources,
        PlatformTransactionManager transactionManager,
        SpreadsheetLayoutService layouts
    ) {
        this.jdbc = jdbc;
        this.access = access;
        this.safety = safety;
        this.directory = directory;
        this.mapper = mapper;
        this.layouts = layouts;
        this.inputs = inputs;
        this.roster = roster;
        this.online = online;
        this.evaluation = evaluation;
        this.resources = resources;
        this.transactions = new TransactionTemplate(transactionManager);
    }

    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public Map<String, Object> preview(UUID project, UUID activity, String kind, UUID subject, MultipartFile file) {
        this.transactions.executeWithoutResult(tx -> {
            this.authorize(project, activity, kind);
            this.questions(project, activity, kind, subject);
        });
        FileSafety.CleanFile clean = this.safety.prepare(file);
        return (Map<String, Object>)this.transactions.execute(tx -> this.previewClean(project, activity, kind, subject, clean));
    }

    private Map<String, Object> previewClean(UUID project, UUID activity, String kind, UUID subject, FileSafety.CleanFile clean) {
        this.authorize(project, activity, kind);
        JsonNode questions = this.questions(project, activity, kind, subject);
        if (!clean.name().toLowerCase(Locale.ROOT).endsWith(".xlsx") || clean.bytes().length > 10485760) {
            TemplateCatalogService.fail("IMPORT_FILE", "导入仅支持不超过 10MB 的 XLSX");
        }

        UUID batch = UUID.randomUUID();
        List<Map<String, Object>> rows = new ArrayList<>();
        ZipSecureFile.setMaxEntrySize(20971520L);
        ZipSecureFile.setMaxTextSize(20971520L);

        try {
            XSSFWorkbook workbook = new XSSFWorkbook(new ByteArrayInputStream(clean.bytes()));

            Map var33;
            try {
                if (workbook.getNumberOfSheets() != 1) {
                    TemplateCatalogService.fail("IMPORT_SHEETS", "请只保留一个数据工作表");
                }

                XSSFSheet sheet = workbook.getSheetAt(0);
                if (sheet.getLastRowNum() > 500 || sheet.getRow(0) == null) {
                    TemplateCatalogService.fail("IMPORT_ROWS", "一次最多导入 500 行，首行必须是列名");
                }

                XSSFRow header = sheet.getRow(0);
                List<String> allowed = ExcelImportMapper.headers(kind, questions);
                Map<String, String> aliases = this.layouts.aliases(kind, allowed);
                ArrayList<String> names = new ArrayList<>();
                ArrayList<String> canonical = new ArrayList<>();
                if (header.getLastCellNum() > 60) {
                    TemplateCatalogService.fail("IMPORT_COLUMNS", "导入列数超过范围");
                }

                for (int column = 0; column < header.getLastCellNum(); column++) {
                    String name = this.cell(header.getCell(column));
                    String key = aliases.get(name);
                    if (key == null || canonical.contains(key)) {
                        TemplateCatalogService.fail("IMPORT_HEADER", "列名未知或重复，请使用当前导入模板列名");
                    }

                    names.add(name);
                    canonical.add(key);
                }

                if (!canonical.containsAll(SpreadsheetLayoutService.required(kind, questions))) {
                    TemplateCatalogService.fail("IMPORT_HEADER", "缺少业务必需列，请使用当前导入模板");
                }

                this.jdbc
                    .update(
                        "INSERT INTO project_import_batch(id,project_id,activity_id,subject_id,kind,actor_id) VALUES (?,?,?,?,?,?)",
                        new Object[]{batch, project, activity, subject, kind, this.directory.actor().employeeId()}
                    );
                Set<String> phones = new HashSet<>();

                for (int number = 1; number <= sheet.getLastRowNum(); number++) {
                    XSSFRow row = sheet.getRow(number);
                    if (row != null) {
                        Map<String, String> values = new LinkedHashMap<>();
                        String error = "";
                        String warning = "";

                        try {
                            if (row.getLastCellNum() > names.size()) {
                                throw new IllegalArgumentException("此行包含无列名的数据");
                            }

                            for (int column = 0; column < names.size(); column++) {
                                values.put(canonical.get(column), this.cell(row.getCell(column)));
                            }

                            if (values.values().stream().allMatch(String::isBlank)) {
                                continue;
                            }

                            Object mapped = this.inputs.input(kind, values, false, "Excel 导入", questions);
                            if (mapped instanceof EvaluationRequests.Response response) {
                                this.evaluation.validateAnswers(questions, response.answers());
                            }

                            if (mapped instanceof ResourceService.Input enterprise
                                && !enterprise.creditCode().isBlank()
                                && (Long)Objects.requireNonNull(
                                        (Long)this.jdbc
                                            .queryForObject(
                                                "SELECT count(*) FROM business_resource WHERE credit_code=?", Long.class, new Object[]{enterprise.creditCode()}
                                            )
                                    )
                                    > 0L) {
                                error = "统一社会信用代码已存在，请关联或合并现有企业";
                            }

                            if (mapped instanceof ResourceService.Input enterprise && enterprise.creditCode().isBlank()) {
                                warning = "无信用代码，请核对名称及地区；疑似重复将进入待复核队列";
                            }

                            String phone = values.getOrDefault("手机号", "").replace(" ", "").replace("-", "");
                            if (!phone.isBlank()) {
                                boolean repeated = !phones.add(phone);
                                if (kind.equals("ROSTER")) {
                                    repeated |= Objects.requireNonNull(
                                            (Long)this.jdbc
                                                .queryForObject(
                                                    "SELECT count(*) FROM activity_roster WHERE project_id=? AND activity_id=? AND phone=?",
                                                    Long.class,
                                                    new Object[]{project, activity, phone}
                                                )
                                        )
                                        > 0L;
                                }

                                if (kind.equals("EVALUATION")) {
                                    repeated |= Objects.requireNonNull(
                                            (Long)this.jdbc
                                                .queryForObject(
                                                    "SELECT count(*) FROM evaluation_response WHERE survey_id=? AND phone=?", Long.class, new Object[]{subject, phone}
                                                )
                                        )
                                        > 0L;
                                }

                                if (repeated) {
                                    warning = "疑似重复手机号，提交前须人工确认保留";
                                }
                            }
                        } catch (IllegalArgumentException e) {
                            error = "行字段格式不符，请核对必填项、日期、名单ID及题目类型";
                        } catch (DateTimeException e) {
                            error = "日期必须为带时区的 ISO 格式，例如 2026-09-28T09:00:00+08:00";
                        } catch (ApiException e) {
                            error = e.getMessage();
                        }

                        this.jdbc
                            .update(
                                "INSERT INTO project_import_row(batch_id,row_number,data,error,warning) VALUES (?,?,?::jsonb,?,?)",
                                new Object[]{batch, number + 1, this.json(values), error, warning}
                            );
                        LinkedHashMap<String, String> display = new LinkedHashMap<>();

                        for (int c = 0; c < names.size(); c++) {
                            display.put(names.get(c), values.getOrDefault(canonical.get(c), ""));
                        }

                        rows.add(Map.of("row", number + 1, "data", display, "error", error, "warning", warning));
                    }
                }

                var33 = Map.of("batchId", batch, "rows", rows, "headers", names, "expiresInMinutes", 30, "questions", questions);
            } catch (Throwable var29) {
                try {
                    workbook.close();
                } catch (Throwable var25) {
                    var29.addSuppressed(var25);
                }

                throw var29;
            }

            workbook.close();
            return var33;
        } catch (IOException | IllegalArgumentException e) {
            throw new ApiException("IMPORT_PARSE_FAILED", "无法安全读取 Excel 文件，请检查模板、列名和单元格格式", HttpStatus.BAD_REQUEST);
        }
    }

    public UUID apply(UUID project, UUID batch, int number, boolean duplicates, String reason) {
        this.directory.lockForWrite();
        List<Map<String, Object>> batches = this.jdbc
            .queryForList(
                "SELECT * FROM project_import_batch WHERE id=? AND project_id IS NOT DISTINCT FROM ?::uuid AND actor_id=? AND expires_at>now() FOR UPDATE",
                new Object[]{batch, project, this.directory.actor().employeeId()}
            );
        if (batches.isEmpty()) {
            TemplateCatalogService.fail("IMPORT_EXPIRED", "预览已过期或不属于当前员工，请重新导入");
        }

        Map<String, Object> entry = batches.getFirst();
        String kind = (String)entry.get("kind");
        UUID activity = (UUID)entry.get("activity_id");
        UUID subject = (UUID)entry.get("subject_id");
        this.authorize(project, activity, kind);
        List<Map<String, Object>> records = this.jdbc
            .queryForList("SELECT * FROM project_import_row WHERE batch_id=? AND row_number=? FOR UPDATE", new Object[]{batch, number});
        if (records.isEmpty()) {
            TemplateCatalogService.fail("IMPORT_ROW_NOT_FOUND", "所选行不在当前预览中");
        }

        Map<String, Object> row = records.getFirst();
        if (row.get("applied_id") != null) {
            return (UUID)row.get("applied_id");
        }

        if (!row.get("error").toString().isBlank()) {
            TemplateCatalogService.fail("IMPORT_ROW_INVALID", "此行有错误，请修改 Excel 后重新导入");
        }

        if (!duplicates && !row.get("warning").toString().isBlank()) {
            TemplateCatalogService.fail("IMPORT_DUPLICATE", "请先核对重复提示并确认保留");
        }

        try {
            Map<String, String> data = (Map<String, String>)this.mapper.readValue(row.get("data").toString(), new TypeReference<Map<String, String>>() {});
            Object input = this.inputs.input(kind, data, duplicates, reason, this.questions(project, activity, kind, subject));

            UUID id = switch (kind) {
                case "ENTERPRISE" -> this.resources.save(null, (ResourceService.Input)input);
                case "ROSTER" -> this.roster.save(project, activity, null, (ActivityRequests.Roster)input);
                case "ONLINE" -> this.online.create(project, activity, (OnlineParticipationService.Input)input);
                case "EVALUATION" -> this.evaluation.response(project, activity, subject, (EvaluationRequests.Response)input);
                case "ATTENDANCE" -> {
                    this.roster.mark(project, activity, subject, (ActivityRequests.Attendance)input);
                    yield ((ActivityRequests.Attendance)input).rosterIds().iterator().next();
                }
                default -> throw new IllegalArgumentException();
            };
            this.jdbc.update("UPDATE project_import_row SET applied_id=? WHERE batch_id=? AND row_number=?", new Object[]{id, batch, number});
            return id;
        } catch (JsonProcessingException | IllegalArgumentException e) {
            TemplateCatalogService.fail("IMPORT_ROW_INVALID", "导入行格式已失效，请重新预览");
            return null;
        }
    }

    private JsonNode questions(UUID project, UUID activity, String kind, UUID subject) {
        if (kind.equals("ATTENDANCE")
            && (Long)Objects.requireNonNull(
                    (Long)this.jdbc
                        .queryForObject(
                            "SELECT count(*) FROM attendance_node WHERE project_id=? AND activity_id=? AND id=?", Long.class, new Object[]{project, activity, subject}
                        )
                )
                != 1L) {
            TemplateCatalogService.fail("IMPORT_NODE", "请选择当前活动签到节点");
        }

        if (!kind.equals("EVALUATION")) {
            return this.mapper.createArrayNode();
        }

        List<Map<String, Object>> rows = this.jdbc
            .queryForList(
                "SELECT questions::text FROM activity_survey WHERE project_id=? AND activity_id=? AND id=? AND enabled=true",
                new Object[]{project, activity, subject}
            );
        if (rows.isEmpty()) {
            TemplateCatalogService.fail("IMPORT_SURVEY", "请选择当前活动启用的问卷");
        }

        try {
            return this.mapper.readTree((String)rows.getFirst().get("questions"));
        } catch (JsonProcessingException e) {
            throw new IllegalStateException(e);
        }
    }

    static String module(String kind) {
        return switch (kind) {
            case "ROSTER" -> "roster";
            case "ATTENDANCE", "ONLINE" -> "attendance";
            case "EVALUATION" -> "evaluation";
            default -> throw new ApiException("IMPORT_KIND", "导入类型无效", HttpStatus.BAD_REQUEST);
        };
    }

    private void authorize(UUID project, UUID activity, String kind) {
        if (kind.equals("ENTERPRISE")) {
            this.directory.lockForWrite();
            if (!this.directory.admin() || project != null || activity != null) {
                throw new ApiException("RESOURCE_IMPORT_FORBIDDEN", "仅管理员可导入共享企业主档", HttpStatus.FORBIDDEN);
            }
        } else {
            this.access.write(project, module(kind));
            if (kind.equals("EVALUATION")) {
                if ("CANCELLED".equals(this.access.activity(project, activity).get("status"))) {
                    TemplateCatalogService.fail("ACTIVITY_CANCELLED", "已取消活动不能导入评价");
                }
            } else {
                this.access.activeActivity(project, activity);
            }
        }
    }

    private String cell(Cell cell) {
        if (cell == null) {
            return "";
        }

        if (cell.getCellType() != CellType.FORMULA && cell.getCellType() != CellType.ERROR) {
            String value = new DataFormatter(Locale.ROOT).formatCellValue(cell).trim();
            if (value.length() > 3000) {
                throw new IllegalArgumentException("单元格过长");
            } else {
                return value;
            }
        } else {
            throw new IllegalArgumentException("公式或错误单元格不允许导入");
        }
    }

    private String json(Object value) {
        try {
            return this.mapper.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException(e);
        }
    }
}
