package com.runshang.ops.project;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.runshang.ops.common.web.ClientAddress;
import com.runshang.ops.common.web.RequestIdFilter;
import com.runshang.ops.identity.management.ProjectDirectory;
import jakarta.servlet.http.HttpServletRequest;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** 模板及项目写入和审计同事务提交，项目日志按 project_id 授权检索，拒绝静默丢失审计。 */
@Service
public class ProjectAudit {
    private final JdbcTemplate jdbc;
    private final ObjectMapper mapper;
    private final ProjectDirectory directory;
    private final HttpServletRequest request;
    private final ClientAddress address;
    public ProjectAudit(JdbcTemplate jdbc, ObjectMapper mapper, ProjectDirectory directory, HttpServletRequest request, ClientAddress address) {
        this.jdbc=jdbc; this.mapper=mapper; this.directory=directory; this.request=request; this.address=address;
    }
    /** 操作原因选填，省略或空白统一存为空串；操作者、对象和变更快照仍必须记录。 */
    static String optionalReason(String reason) { return reason==null ? "" : reason.trim(); }
    @Transactional(propagation=Propagation.MANDATORY)
    public void record(String action, String type, UUID id, UUID project, String reason, Object before, Object after) {
        try {
            jdbc.update("""
                    INSERT INTO business_audit_log(actor_employee_id, department_id, project_id, action, resource_type,
                        resource_id, request_id, ip_address, reason, before_data, after_data)
                    VALUES (?,?,?,?,?,?,?,?,?,?::jsonb,?::jsonb)
                    """, directory.actor().employeeId(), directory.actor().departmentId(), project, action, type,
                    id.toString(), RequestIdFilter.current(request), address.from(request), ProjectAudit.optionalReason(reason),
                    mapper.writeValueAsString(redact(mapper.valueToTree(before))), mapper.writeValueAsString(redact(mapper.valueToTree(after))));
        } catch (JsonProcessingException exception) { throw new IllegalStateException("项目审计序列化失败", exception); }
    }
    /** 公开评价只记提交来源和问卷标识，不复制答案、入口令牌或冒用员工身份。 */
    @Transactional(propagation=Propagation.MANDATORY)
    public void externalSurvey(UUID department,UUID project,UUID survey,UUID response) {
        try{jdbc.update("INSERT INTO business_audit_log(department_id,project_id,action,resource_type,resource_id,request_id,ip_address,reason,after_data) VALUES (?,?,'PUBLIC_EVALUATION','evaluation_response',?,?,?,? ,?::jsonb)",department,project,response.toString(),RequestIdFilter.current(request),address.from(request),"扫码提交活动评价",mapper.writeValueAsString(java.util.Map.of("surveyId",survey,"anonymous",true)));}
        catch(JsonProcessingException exception){throw new IllegalStateException("公开评价审计序列化失败",exception);}
    }
    /** 匿名报名审计仅记录来源、待核验状态及名单标识，不复制个人资料或报名令牌。 */
    @Transactional(propagation=Propagation.MANDATORY)
    public void externalRegistration(UUID department, UUID project, UUID submission, java.util.List<UUID> rosterIds) {
        // 外部报名不冒用员工身份；项目及部门必须来自服务端已核验的活动，而不是请求参数。
        try {
            jdbc.update("""
                INSERT INTO business_audit_log(department_id,project_id,action,resource_type,resource_id,
                    request_id,ip_address,reason,after_data)
                VALUES (?,?,'PUBLIC_REGISTRATION','activity_registration',?,?,?,? ,?::jsonb)
                """,department,project,submission.toString(),RequestIdFilter.current(request),address.from(request),
                "企业扫码提交报名，进入待核验名单",mapper.writeValueAsString(java.util.Map.of(
                    "source","企业扫码报名","status","PENDING","participantCount",rosterIds.size(),"rosterIds",rosterIds)));
        } catch (JsonProcessingException exception) { throw new IllegalStateException("报名审计序列化失败",exception); }
    }

    /** 外部参会人绑定与签到审计不冒用员工，也不复制 OpenID、手机号、个人令牌及授权凭证。 */
    @Transactional(propagation=Propagation.MANDATORY)
    public void externalParticipant(String action,String type,UUID id,UUID department,UUID project,java.util.Map<String,Object> facts) {
        try {
            jdbc.update("""
                INSERT INTO business_audit_log(department_id,project_id,action,resource_type,resource_id,request_id,ip_address,reason,after_data)
                VALUES (?,?,?,?,?,?,?,?,?::jsonb)
                """,department,project,action,type,id.toString(),RequestIdFilter.current(request),address.from(request),
                action.equals("WECHAT_BIND")?"参会人确认微信绑定":"参会人确认扫码签到",mapper.writeValueAsString(facts));
        } catch (JsonProcessingException exception) { throw new IllegalStateException("参会人审计序列化失败",exception); }
    }

    /** 联系电话不进入业务日志明文，日志保留尾号与变更轮廓；业务详情仍按项目范围授权读取。 */
    private com.fasterxml.jackson.databind.JsonNode redact(com.fasterxml.jackson.databind.JsonNode node) {
        if (node.isObject()) {
            var object=(com.fasterxml.jackson.databind.node.ObjectNode)node;
            var names=new java.util.ArrayList<String>(); object.fieldNames().forEachRemaining(names::add);
            for (String name:names) {
                var value=object.get(name);
                // 自定义字段可能包含联系方式等资料，审计只记录操作，不能复制整份报名答案。
                if (java.util.Set.of("registration_data","registrationData","page_snapshot").contains(name)) object.put(name,"[报名资料已省略]");
                else if (name.toLowerCase(java.util.Locale.ROOT).contains("phone") && value.isTextual()) {
                    String text=value.asText(); object.put(name,text.isBlank()?"":"***"+text.substring(Math.max(0,text.length()-4)));
                } else redact(value);
            }
        } else if (node.isArray()) node.forEach(this::redact);
        return node;
    }
}
