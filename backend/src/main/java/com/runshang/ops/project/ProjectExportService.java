package com.runshang.ops.project;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.identity.management.ProjectDirectory;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import org.apache.commons.compress.archivers.zip.Zip64Mode;
import org.apache.poi.xssf.streaming.SXSSFSheet;
import org.apache.poi.xssf.streaming.SXSSFWorkbook;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 项目导出使用员工表格样式，数据范围继续服从项目和部门授权。 */
@Service
@Transactional
@PreAuthorize("hasAuthority('project:read')")
public class ProjectExportService {
    private final JdbcTemplate jdbc;
    private final ModuleAccess access;
    private final ProjectService projects;
    private final ProjectDirectory directory;
    private final ProjectAudit audit;
    private final ObjectMapper mapper;
    private final SpreadsheetLayoutService layouts;

    public ProjectExportService(
        JdbcTemplate jdbc,
        ModuleAccess access,
        ProjectService projects,
        ProjectDirectory directory,
        ProjectAudit audit,
        ObjectMapper mapper,
        SpreadsheetLayoutService layouts
    ) {
        this.jdbc = jdbc;
        this.access = access;
        this.projects = projects;
        this.directory = directory;
        this.audit = audit;
        this.mapper = mapper;
        this.layouts = layouts;
    }

    public byte[] export(UUID project, UUID activity, String kind, UUID subject, boolean template, String search, String status) {
        this.directory.lockForProjectWrite();
        this.jdbc.queryForList("SELECT id FROM project_record WHERE id=? FOR UPDATE", new Object[]{project});
        this.projects.require(project);
        if (search.length() > 100 || !Set.of("", "PENDING", "FORMAL", "WAITLIST", "REJECTED", "CANCELLED").contains(status)) {
            TemplateCatalogService.fail("EXPORT_FILTER", "导出筛选无效");
        }

        JsonNode questions = this.mapper.createArrayNode();
        Iterable<Map<String, Object>> rows;
        List<String> headers;
        if (Set.of("ROSTER", "ATTENDANCE", "ONLINE", "EVALUATION").contains(kind)) {
            this.access.read(project, ExcelImportService.module(kind));
            this.access.activity(project, activity);
            if (kind.equals("ATTENDANCE")
                && (Long)Objects.requireNonNull(
                        (Long)this.jdbc
                            .queryForObject(
                                "SELECT count(*) FROM attendance_node WHERE project_id=? AND activity_id=? AND id=?",
                                Long.class,
                                new Object[]{project, activity, subject}
                            )
                    )
                    != 1L) {
                TemplateCatalogService.fail("EXPORT_NODE", "请选择当前活动的签到节点");
            }

            if (kind.equals("EVALUATION")) {
                List<Map<String, Object>> surveys = this.jdbc
                    .queryForList(
                        "SELECT questions::text FROM activity_survey WHERE project_id=? AND activity_id=? AND id=?", new Object[]{project, activity, subject}
                    );
                if (surveys.isEmpty()) {
                    TemplateCatalogService.fail("SURVEY_NOT_FOUND", "请选择当前活动问卷");
                }

                try {
                    questions = this.mapper.readTree((String)surveys.getFirst().get("questions"));
                } catch (IOException e) {
                    throw new IllegalStateException(e);
                }
            }

            headers = ExcelImportMapper.headers(kind, questions);
            String pattern = "%" + search.replace("!", "!!").replace("%", "!%").replace("_", "!_") + "%";
            if (template) {
                rows = List.of();
            } else {
                rows = switch (kind) {
                    case "ROSTER" -> this.exportRows(
                        "SELECT name AS \"姓名\",phone AS \"手机号\",enterprise_id AS \"企业ID\",enterprise_name AS \"企业名称\",position AS \"职务\",source AS \"来源\",status AS \"名单状态\",id AS \"名单ID\" FROM activity_roster WHERE project_id=? AND activity_id=? AND (?='' OR status=?) AND (name ILIKE ? ESCAPE '!' OR phone ILIKE ? ESCAPE '!') ORDER BY created_at,id ",
                        project,
                        activity,
                        status,
                        status,
                        pattern,
                        pattern
                    );
                    case "ATTENDANCE" -> this.exportRows(
                        "SELECT r.id AS \"名单ID\",r.name AS \"姓名\",coalesce(a.status,'未登记') AS \"状态\",a.reason AS \"登记原因\"\nFROM activity_roster r LEFT JOIN attendance_record a ON a.roster_id=r.id AND a.node_id=?\nWHERE r.project_id=? AND r.activity_id=? AND r.status='FORMAL' AND (?='' OR r.status=?) AND (r.name ILIKE ? ESCAPE '!' OR r.phone ILIKE ? ESCAPE '!')\nORDER BY r.created_at,r.id\n",
                        subject,
                        project,
                        activity,
                        status,
                        status,
                        pattern,
                        pattern
                    );
                    case "ONLINE" -> this.exportRows(
                        "SELECT name AS \"姓名\",phone AS \"手机号\",enterprise_name AS \"企业名称\",meeting_account AS \"会议账号\",entered_at AS \"进入时间\",left_at AS \"退出时间\",minutes AS \"观看分钟\",roster_id AS \"名单ID\" FROM online_participation WHERE project_id=? AND activity_id=? ORDER BY created_at,id ",
                        project,
                        activity
                    );
                    case "EVALUATION" -> this.evaluationRows(project, activity, subject);
                    default -> throw new IllegalStateException();
                };
            }

            if (!template) {
                headers = new ArrayList<>(headers);
                if (kind.equals("ROSTER")) {
                    headers.addAll(List.of("名单状态", "名单ID"));
                }

                if (kind.equals("ATTENDANCE")) {
                    headers.add("登记原因");
                }

                if (kind.equals("ONLINE")) {
                    headers.add("名单ID");
                }
            }
        } else if (kind.equals("INDICATORS")) {
            headers = List.of("指标", "单位", "目标", "实际", "口径", "依据");
            rows = this.exportRows(
                "SELECT name AS \"指标\",unit AS \"单位\",target AS \"目标\",actual AS \"实际\",calculation AS \"口径\",explanation AS \"依据\" FROM project_indicator WHERE project_id=? ORDER BY created_at,id",
                project
            );
        } else {
            if (!kind.equals("SERVICES")) {
                throw new ApiException("EXPORT_KIND", "不支持的导出类型", HttpStatus.BAD_REQUEST);
            }

            this.access.read(project, "enterpriseService");
            headers = List.of("名称", "类型", "状态", "现状", "问题", "诊断", "建议", "反馈", "结果");
            rows = this.exportRows(
                "SELECT name AS \"名称\",service_type AS \"类型\",status AS \"状态\",situation AS \"现状\",problem AS \"问题\",diagnosis AS \"诊断\",advice AS \"建议\",feedback AS \"反馈\",result AS \"结果\" FROM enterprise_service WHERE project_id=? ORDER BY created_at,id ",
                project
            );
        }

        try {
            SXSSFWorkbook workbook = new SXSSFWorkbook(100);

            byte[] var35;
            try (ByteArrayOutputStream bytes = new ByteArrayOutputStream()) {
                workbook.setCompressTempFiles(true);
                workbook.setZip64Mode(Zip64Mode.AsNeeded);
                SpreadsheetLayoutService.Configuration preferences = this.layouts.get(kind).configuration();
                List<SpreadsheetLayoutService.Column> columns = this.layouts.columns(kind, headers, template, questions);
                SpreadsheetStyle style = new SpreadsheetStyle(workbook, preferences.rowHeight());
                SXSSFSheet sheet = workbook.createSheet(template ? "导入模板" : "数据");
                style.header(sheet, columns, preferences.headerHeight());
                int count = 0;
                int sheetRow = 1;
                int sheetNumber = 1;

                for (Map<String, Object> values : rows) {
                    if (sheetRow == 1048576) {
                        style.finish(sheet, columns);
                        sheet = workbook.createSheet("数据" + ++sheetNumber);
                        style.header(sheet, columns, preferences.headerHeight());
                        sheetRow = 1;
                    }

                    style.row(sheet, sheetRow++, columns, values);
                    count++;
                }

                style.finish(sheet, columns);
                if (!template) {
                    SXSSFSheet info = workbook.createSheet("导出说明");
                    List<SpreadsheetLayoutService.Column> notes = SpreadsheetStyle.columns("项目", "内容");
                    style.header(info, notes, 34);
                    List<Map<String, Object>> lines = List.of(
                        Map.of("项目", "生成时间", "内容", Instant.now().toString()),
                        Map.of("项目", "项目范围", "内容", project.toString()),
                        Map.of("项目", "导出类型", "内容", kind),
                        Map.of("项目", "筛选关键词", "内容", search),
                        Map.of("项目", "名单状态", "内容", status),
                        Map.of("项目", "统计口径", "内容", "当前授权范围内的业务明细；签到仅正式名单，未匹配线上记录不计出勤")
                    );

                    for (int i = 0; i < lines.size(); i++) {
                        style.row(info, i + 1, notes, lines.get(i));
                    }

                    info.setColumnWidth(0, 5632);
                    info.setColumnWidth(1, 20480);
                    style.finish(info, notes);
                }

                workbook.write(bytes);
                this.audit.record("PROJECT_EXPORT", "project", project, project, template ? "下载导入模板" : "导出业务明细", null, Map.of("kind", kind, "rows", count));
                var35 = bytes.toByteArray();
            } catch (Throwable var28) {
                try {
                    workbook.close();
                } catch (Throwable var24) {
                    var28.addSuppressed(var24);
                }

                throw var28;
            }

            workbook.close();
            return var35;
        } catch (IOException e) {
            throw new ApiException("EXPORT_FAILED", "导出失败，请稍后重试", HttpStatus.SERVICE_UNAVAILABLE);
        }
    }

    private Iterable<Map<String, Object>> evaluationRows(UUID project, UUID activity, UUID survey) {
        Iterable<Map<String, Object>> rows = this.exportRows(
            "SELECT respondent_name AS \"姓名\",phone AS \"手机号\",roster_id AS \"名单ID\",answers::text FROM evaluation_response WHERE project_id=? AND activity_id=? AND survey_id=? ORDER BY created_at,id ",
            project,
            activity,
            survey
        );
        return () -> new Iterator<Map<String, Object>>() {
            private final Iterator<Map<String, Object>> source = rows.iterator();

            @Override
            public boolean hasNext() {
                return this.source.hasNext();
            }

            public Map<String, Object> next() {
                Map<String, Object> row = this.source.next();

                try {
                    JsonNode answers = ProjectExportService.this.mapper.readTree((String)row.remove("answers"));
                    answers.fields()
                        .forEachRemaining(
                            entry -> {
                                JsonNode value = (JsonNode)entry.getValue();
                                row.put(
                                    (String)entry.getKey(),
                                    value.isArray()
                                        ? String.join(
                                            ";",
                                            (Iterable<? extends CharSequence>)ProjectExportService.this.mapper.convertValue(value, new TypeReference<List<String>>() {})
                                        )
                                        : value.asText()
                                );
                            }
                        );
                    return row;
                } catch (IOException e) {
                    throw new IllegalStateException(e);
                }
            }
        };
    }

    private Iterable<Map<String, Object>> exportRows(String sql, Object... args) {
        return () -> new Iterator<Map<String, Object>>() {
            private int offset = 0;
            private int index = 0;
            private List<Map<String, Object>> batch = List.of();
            private boolean finished = false;

            @Override
            public boolean hasNext() {
                if (this.index < this.batch.size()) {
                    return true;
                }

                if (this.finished) {
                    return false;
                }

                Object[] parameters = Arrays.copyOf(args, args.length + 1);
                parameters[args.length] = this.offset;
                this.batch = ProjectExportService.this.jdbc.queryForList(sql + " LIMIT 1000 OFFSET ?", parameters);
                this.index = 0;
                this.offset = this.offset + this.batch.size();
                this.finished = this.batch.size() < 1000;
                return !this.batch.isEmpty();
            }

            public Map<String, Object> next() {
                if (!this.hasNext()) {
                    throw new NoSuchElementException();
                } else {
                    return this.batch.get(this.index++);
                }
            }
        };
    }
}
