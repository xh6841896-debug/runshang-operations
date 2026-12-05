package com.runshang.ops.project;

import com.fasterxml.jackson.databind.*;
import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.identity.management.ProjectDirectory;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 配置只描述列的呈现，不接受 SQL 或业务身份；员工仅能维护本人模板偏好。 */
@Service
@Transactional
@PreAuthorize("hasAuthority('project:read') or hasAuthority('resource:read')")
public class SpreadsheetLayoutService {
    public record Column(@NotBlank @Size(max=100) String key,@NotBlank @Size(max=100) String label,@Min(8) @Max(80) int width,boolean enabled) {}
    public record Configuration(@Min(22) @Max(80) int rowHeight,@Min(26) @Max(80) int headerHeight,@NotNull @Size(max=60) List<@NotNull @Valid Column> columns) {}
    public record Input(@Min(0) long revision,@NotNull @Valid Configuration configuration) {}
    public record View(long revision,Configuration configuration,List<String> fields,List<String> required) {}
    private static final Set<String> KINDS=Set.of("ROSTER","ATTENDANCE","ONLINE","EVALUATION","ENTERPRISE","LECTURER","VENUE","INDICATORS","SERVICES");
    private final JdbcTemplate jdbc; private final ObjectMapper mapper; private final ProjectDirectory directory;
    public SpreadsheetLayoutService(JdbcTemplate jdbc,ObjectMapper mapper,ProjectDirectory directory) { this.jdbc=jdbc;this.mapper=mapper;this.directory=directory; }
    public View get(String kind) { check(kind);var rows=jdbc.queryForList("SELECT configuration::text,revision FROM spreadsheet_layout_preference WHERE employee_id=? AND kind=?",directory.actor().employeeId(),kind);return new View(rows.isEmpty()?0:((Number)rows.getFirst().get("revision")).longValue(),rows.isEmpty()?new Configuration(30,34,List.of()):parse(rows.getFirst().get("configuration")),fields(kind),required(kind,mapper.createArrayNode())); }
    public View save(String kind,Input input) {
        check(kind); directory.lockForProjectWrite(); var current=get(kind); if(current.revision()!=input.revision()) throw new ApiException("REVISION_CONFLICT","表格模板已更新，请重新读取",HttpStatus.CONFLICT);
        var keys=new HashSet<String>();var labels=new HashSet<String>();
        for(var col:input.configuration().columns()) if(!col.label().equals(col.label().trim()) || !keys.add(col.key()) || !labels.add(col.label().trim()) || col.label().matches("(?s).*[\\r\\n\\t].*") || col.label().stripLeading().matches("^[=+@-].*")) invalid("列标识或标题重复、无效");
        // 固定业务列不能改成另一列的原名，避免同一文件出现歧义映射。
        for(var col:input.configuration().columns()) if(fields(kind).contains(col.label()) && !col.key().equals(col.label())) invalid("自定义标题不能占用其他业务列名");
        resolve(fields(kind),input.configuration(),required(kind,mapper.createArrayNode()));
        try { jdbc.update("""
            INSERT INTO spreadsheet_layout_preference(employee_id,kind,configuration) VALUES (?,?,?::jsonb)
            ON CONFLICT(employee_id,kind) DO UPDATE SET configuration=excluded.configuration,revision=spreadsheet_layout_preference.revision+1,updated_at=now()
            """,directory.actor().employeeId(),kind,mapper.writeValueAsString(input.configuration())); }
        catch(com.fasterxml.jackson.core.JsonProcessingException e) {throw new IllegalStateException(e);}
        return get(kind);
    }
    public List<Column> columns(String kind,List<String> available,boolean importing,JsonNode questions) { return resolve(available,get(kind).configuration(),importing?required(kind,questions):List.of()); }
    public Map<String,String> aliases(String kind,List<String> available) { var result=new HashMap<String,String>();available.forEach(key->result.put(key,key));for(var col:get(kind).configuration().columns()) if(available.contains(col.key())) {String old=result.put(col.label(),col.key());if(old!=null&&!old.equals(col.key()))invalid("模板列名冲突，请调整后重新导入");}return result; }
    static List<Column> resolve(List<String> available,Configuration config,List<String> required) {
        var result=new ArrayList<Column>();var seen=new HashSet<String>();
        for(var col:config.columns()) if(available.contains(col.key())) {seen.add(col.key());if(col.enabled())result.add(col);else if(required.contains(col.key()))invalid("导入必须保留："+col.key());}
        for(String key:available) if(!seen.contains(key)) result.add(new Column(key,key,width(key),true));
        if(result.isEmpty())invalid("至少保留一列");
        // 评价动态题目列也参与冲突检测，不能生成标题重复而无法再次导入的文件。
        var labels=new HashSet<String>();for(var col:result)if(!labels.add(col.label()))invalid("列标题与动态字段重名，请调整模板标题");return result;
    }
    static int width(String key) {return key.contains("ID")?38:key.contains("时间")?30:key.contains("说明")||key.contains("结果")||key.contains("建议")||key.contains("问题")||key.contains("依据")?44:key.contains("名")||key.contains("企业")?28:20;}
    public static List<String> required(String kind,JsonNode questions) {return switch(kind) {case "ROSTER"->List.of("姓名");case "ENTERPRISE"->List.of("企业名称");case "LECTURER"->List.of("姓名","讲师类型");case "VENUE"->List.of("场地名称","场地类型","场地地址");case "ATTENDANCE"->List.of("名单ID","状态");case "ONLINE"->List.of("姓名","进入时间","退出时间","观看分钟");case "EVALUATION"->{var list=new ArrayList<String>();questions.forEach(q->{if(q.path("required").asBoolean())list.add(q.path("code").asText());});yield list;}default->List.of();};}
    private List<String> fields(String kind) {return switch(kind) {case "INDICATORS"->List.of("指标","单位","目标","实际","口径","依据");case "SERVICES"->List.of("名称","类型","状态","现状","问题","诊断","建议","反馈","结果");case "ROSTER"->{var list=new ArrayList<>(ExcelImportMapper.headers(kind,mapper.createArrayNode()));list.addAll(List.of("名单状态","名单ID"));yield list;}case "ATTENDANCE"->{var list=new ArrayList<>(ExcelImportMapper.headers(kind,mapper.createArrayNode()));list.add("登记原因");yield list;}case "ONLINE"->{var list=new ArrayList<>(ExcelImportMapper.headers(kind,mapper.createArrayNode()));list.add("名单ID");yield list;}default->ExcelImportMapper.headers(kind,mapper.createArrayNode());};}
    private Configuration parse(Object value) {try{return mapper.readValue(value.toString(),Configuration.class);}catch(java.io.IOException e){throw new IllegalStateException("表格配置损坏",e);}}
    private void check(String kind) {if(!KINDS.contains(kind))invalid("表格类型无效");String permission=ExcelImportMapper.sharedResource(kind)?"resource:read":"project:read";if(directory.actor().getAuthorities().stream().noneMatch(a->a.getAuthority().equals(permission)))throw new ApiException("ACCESS_DENIED","无权配置此类表格",HttpStatus.FORBIDDEN);}
    private static void invalid(String message) {throw new ApiException("SPREADSHEET_LAYOUT_INVALID",message,HttpStatus.BAD_REQUEST);}
}
