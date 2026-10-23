package com.runshang.ops.project;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.identity.management.ProjectDirectory;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.io.IOException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 按员工与业务类型保存表格偏好；导出仍校验项目、部门和文件权限。 */
@Service
@Transactional
@PreAuthorize("hasAuthority('project:read') or hasAuthority('resource:read')")
public class SpreadsheetLayoutService {
    private static final Set<String> KINDS = Set.of("ROSTER", "ATTENDANCE", "ONLINE", "EVALUATION", "ENTERPRISE", "INDICATORS", "SERVICES");
    private final JdbcTemplate jdbc;
    private final ObjectMapper mapper;
    private final ProjectDirectory directory;

    public SpreadsheetLayoutService(JdbcTemplate jdbc, ObjectMapper mapper, ProjectDirectory directory) {
        this.jdbc = jdbc;
        this.mapper = mapper;
        this.directory = directory;
    }

    public SpreadsheetLayoutService.View get(String kind) {
        this.check(kind);
        List<Map<String, Object>> rows = this.jdbc
            .queryForList(
                "SELECT configuration::text,revision FROM spreadsheet_layout_preference WHERE employee_id=? AND kind=?",
                new Object[]{this.directory.actor().employeeId(), kind}
            );
        return new SpreadsheetLayoutService.View(
            rows.isEmpty() ? 0L : ((Number)rows.getFirst().get("revision")).longValue(),
            rows.isEmpty() ? new SpreadsheetLayoutService.Configuration(30, 34, List.of()) : this.parse(rows.getFirst().get("configuration")),
            this.fields(kind),
            required(kind, this.mapper.createArrayNode())
        );
    }

    public SpreadsheetLayoutService.View save(String kind, SpreadsheetLayoutService.Input input) {
        this.check(kind);
        this.directory.lockForProjectWrite();
        SpreadsheetLayoutService.View current = this.get(kind);
        if (current.revision() != input.revision()) {
            throw new ApiException("REVISION_CONFLICT", "表格模板已更新，请重新读取", HttpStatus.CONFLICT);
        }

        HashSet<String> keys = new HashSet<>();
        HashSet<String> labels = new HashSet<>();

        for (SpreadsheetLayoutService.Column col : input.configuration().columns()) {
            if (!col.label().equals(col.label().trim())
                || !keys.add(col.key())
                || !labels.add(col.label().trim())
                || col.label().matches("(?s).*[\\r\\n\\t].*")
                || col.label().stripLeading().matches("^[=+@-].*")) {
                invalid("列标识或标题重复、无效");
            }
        }

        for (SpreadsheetLayoutService.Column col : input.configuration().columns()) {
            if (this.fields(kind).contains(col.label()) && !col.key().equals(col.label())) {
                invalid("自定义标题不能占用其他业务列名");
            }
        }

        resolve(this.fields(kind), input.configuration(), required(kind, this.mapper.createArrayNode()));

        try {
            this.jdbc
                .update(
                    "INSERT INTO spreadsheet_layout_preference(employee_id,kind,configuration) VALUES (?,?,?::jsonb)\nON CONFLICT(employee_id,kind) DO UPDATE SET configuration=excluded.configuration,revision=spreadsheet_layout_preference.revision+1,updated_at=now()\n",
                    new Object[]{this.directory.actor().employeeId(), kind, this.mapper.writeValueAsString(input.configuration())}
                );
        } catch (JsonProcessingException e) {
            throw new IllegalStateException(e);
        }

        return this.get(kind);
    }

    public List<SpreadsheetLayoutService.Column> columns(String kind, List<String> available, boolean importing, JsonNode questions) {
        return resolve(available, this.get(kind).configuration(), importing ? required(kind, questions) : List.of());
    }

    public Map<String, String> aliases(String kind, List<String> available) {
        HashMap<String, String> result = new HashMap<>();
        available.forEach(key -> result.put(key, key));

        for (SpreadsheetLayoutService.Column col : this.get(kind).configuration().columns()) {
            if (available.contains(col.key())) {
                String old = result.put(col.label(), col.key());
                if (old != null && !old.equals(col.key())) {
                    invalid("模板列名冲突，请调整后重新导入");
                }
            }
        }

        return result;
    }

    static List<SpreadsheetLayoutService.Column> resolve(List<String> available, SpreadsheetLayoutService.Configuration config, List<String> required) {
        ArrayList<SpreadsheetLayoutService.Column> result = new ArrayList<>();
        HashSet<String> seen = new HashSet<>();

        for (SpreadsheetLayoutService.Column col : config.columns()) {
            if (available.contains(col.key())) {
                seen.add(col.key());
                if (col.enabled()) {
                    result.add(col);
                } else if (required.contains(col.key())) {
                    invalid("导入必须保留：" + col.key());
                }
            }
        }

        for (String key : available) {
            if (!seen.contains(key)) {
                result.add(new SpreadsheetLayoutService.Column(key, key, width(key), true));
            }
        }

        if (result.isEmpty()) {
            invalid("至少保留一列");
        }

        HashSet<String> labels = new HashSet<>();

        for (SpreadsheetLayoutService.Column col : result) {
            if (!labels.add(col.label())) {
                invalid("列标题与动态字段重名，请调整模板标题");
            }
        }

        return result;
    }

    static int width(String key) {
        return key.contains("ID")
            ? 38
            : (
                key.contains("时间")
                    ? 30
                    : (
                        !key.contains("说明") && !key.contains("结果") && !key.contains("建议") && !key.contains("问题") && !key.contains("依据")
                            ? (!key.contains("名") && !key.contains("企业") ? 20 : 28)
                            : 44
                    )
            );
    }

    public static List<String> required(String kind, JsonNode questions) {
        return switch (kind) {
            case "ROSTER" -> List.of("姓名");
            case "ENTERPRISE" -> List.of("企业名称");
            case "ATTENDANCE" -> List.of("名单ID", "状态");
            case "ONLINE" -> List.of("姓名", "进入时间", "退出时间", "观看分钟");
            case "EVALUATION" -> {
                ArrayList<String> list = new ArrayList<>();
                questions.forEach(q -> {
                    if (q.path("required").asBoolean()) {
                        list.add(q.path("code").asText());
                    }
                });
                yield list;
            }
            default -> List.of();
        };
    }

    private List<String> fields(String kind) {
        return switch (kind) {
            case "INDICATORS" -> List.of("指标", "单位", "目标", "实际", "口径", "依据");
            case "SERVICES" -> List.of("名称", "类型", "状态", "现状", "问题", "诊断", "建议", "反馈", "结果");
            case "ROSTER" -> {
                ArrayList<String> list = new ArrayList<>(ExcelImportMapper.headers(kind, this.mapper.createArrayNode()));
                list.addAll(List.of("名单状态", "名单ID"));
                yield list;
            }
            case "ATTENDANCE" -> {
                ArrayList<String> list = new ArrayList<>(ExcelImportMapper.headers(kind, this.mapper.createArrayNode()));
                list.add("登记原因");
                yield list;
            }
            case "ONLINE" -> {
                ArrayList<String> list = new ArrayList<>(ExcelImportMapper.headers(kind, this.mapper.createArrayNode()));
                list.add("名单ID");
                yield list;
            }
            default -> ExcelImportMapper.headers(kind, this.mapper.createArrayNode());
        };
    }

    private SpreadsheetLayoutService.Configuration parse(Object value) {
        try {
            return (SpreadsheetLayoutService.Configuration)this.mapper.readValue(value.toString(), SpreadsheetLayoutService.Configuration.class);
        } catch (IOException e) {
            throw new IllegalStateException("表格配置损坏", e);
        }
    }

    private void check(String kind) {
        if (!KINDS.contains(kind)) {
            invalid("表格类型无效");
        }

        String permission = kind.equals("ENTERPRISE") ? "resource:read" : "project:read";
        if (this.directory.actor().getAuthorities().stream().noneMatch(a -> a.getAuthority().equals(permission))) {
            throw new ApiException("ACCESS_DENIED", "无权配置此类表格", HttpStatus.FORBIDDEN);
        }
    }

    private static void invalid(String message) {
        throw new ApiException("SPREADSHEET_LAYOUT_INVALID", message, HttpStatus.BAD_REQUEST);
    }

    public record Column(@NotBlank @Size(max = 100) String key, @NotBlank @Size(max = 100) String label, @Min(8L) @Max(80L) int width, boolean enabled) {
    }

    public record Configuration(
        @Min(22L) @Max(80L) int rowHeight, @Min(26L) @Max(80L) int headerHeight, @NotNull @Size(max = 60) List<SpreadsheetLayoutService.@Valid Column> columns
    ) {
    }

    public record Input(@Min(0L) long revision, @NotNull @Valid SpreadsheetLayoutService.Configuration configuration) {
    }

    public record View(long revision, SpreadsheetLayoutService.Configuration configuration, List<String> fields, List<String> required) {
    }
}
