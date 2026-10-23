package com.runshang.ops.project;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.runshang.ops.common.web.ClientAddress;
import com.runshang.ops.common.web.RequestIdFilter;
import com.runshang.ops.identity.management.ProjectDirectory;
import jakarta.servlet.http.HttpServletRequest;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** 项目写入统一记录操作者、对象和前后值，供页面设计和场地布局复用。 */
@Service
public class ProjectAudit {
    private final JdbcTemplate jdbc;
    private final ObjectMapper mapper;
    private final ProjectDirectory directory;
    private final HttpServletRequest request;
    private final ClientAddress address;

    public ProjectAudit(JdbcTemplate jdbc, ObjectMapper mapper, ProjectDirectory directory, HttpServletRequest request, ClientAddress address) {
        this.jdbc = jdbc;
        this.mapper = mapper;
        this.directory = directory;
        this.request = request;
        this.address = address;
    }

    static String optionalReason(String reason) {
        return reason == null ? "" : reason.trim();
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void record(String action, String type, UUID id, UUID project, String reason, Object before, Object after) {
        try {
            this.jdbc
                .update(
                    "INSERT INTO business_audit_log(actor_employee_id, department_id, project_id, action, resource_type,\n    resource_id, request_id, ip_address, reason, before_data, after_data)\nVALUES (?,?,?,?,?,?,?,?,?,?::jsonb,?::jsonb)\n",
                    new Object[]{
                        this.directory.actor().employeeId(),
                        this.directory.actor().departmentId(),
                        project,
                        action,
                        type,
                        id.toString(),
                        RequestIdFilter.current(this.request),
                        this.address.from(this.request),
                        optionalReason(reason),
                        this.mapper.writeValueAsString(this.redact(this.mapper.valueToTree(before))),
                        this.mapper.writeValueAsString(this.redact(this.mapper.valueToTree(after)))
                    }
                );
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("项目审计序列化失败", exception);
        }
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void externalRegistration(UUID department, UUID project, UUID submission, List<UUID> rosterIds) {
        try {
            this.jdbc
                .update(
                    "INSERT INTO business_audit_log(department_id,project_id,action,resource_type,resource_id,\n    request_id,ip_address,reason,after_data)\nVALUES (?,?,'PUBLIC_REGISTRATION','activity_registration',?,?,?,? ,?::jsonb)\n",
                    new Object[]{
                        department,
                        project,
                        submission.toString(),
                        RequestIdFilter.current(this.request),
                        this.address.from(this.request),
                        "企业扫码提交报名，进入待核验名单",
                        this.mapper.writeValueAsString(Map.of("source", "企业扫码报名", "status", "PENDING", "participantCount", rosterIds.size(), "rosterIds", rosterIds))
                    }
                );
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("报名审计序列化失败", exception);
        }
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void externalParticipant(String action, String type, UUID id, UUID department, UUID project, Map<String, Object> facts) {
        try {
            this.jdbc
                .update(
                    "INSERT INTO business_audit_log(department_id,project_id,action,resource_type,resource_id,request_id,ip_address,reason,after_data)\nVALUES (?,?,?,?,?,?,?,?,?::jsonb)\n",
                    new Object[]{
                        department,
                        project,
                        action,
                        type,
                        id.toString(),
                        RequestIdFilter.current(this.request),
                        this.address.from(this.request),
                        action.equals("WECHAT_BIND") ? "参会人确认微信绑定" : "参会人确认扫码签到",
                        this.mapper.writeValueAsString(facts)
                    }
                );
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("参会人审计序列化失败", exception);
        }
    }

    private JsonNode redact(JsonNode node) {
        if (node.isObject()) {
            ObjectNode object = (ObjectNode)node;
            ArrayList<String> names = new ArrayList<>();
            object.fieldNames().forEachRemaining(names::add);

            for (String name : names) {
                JsonNode value = object.get(name);
                if (Set.of("registration_data", "registrationData", "page_snapshot").contains(name)) {
                    object.put(name, "[报名资料已省略]");
                } else if (name.toLowerCase(Locale.ROOT).contains("phone") && value.isTextual()) {
                    String text = value.asText();
                    object.put(name, text.isBlank() ? "" : "***" + text.substring(Math.max(0, text.length() - 4)));
                } else {
                    this.redact(value);
                }
            }
        } else if (node.isArray()) {
            node.forEach(this::redact);
        }

        return node;
    }
}
