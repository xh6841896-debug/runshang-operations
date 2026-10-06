package com.runshang.ops.audit.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "auth_login_log")
/**
 * 一次认证相关事件的只写实体。
 * 数据库触发器禁止更新和删除，因此代码只提供创建入口而不暴露修改方法。
 */
public class LoginLog {

    @Id
    private UUID id;

    @Column(name = "employee_id")
    private UUID employeeId;

    @Column(nullable = false, length = 128)
    private String username;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 32)
    private LoginResult result;

    @Column(name = "failure_reason", length = 64)
    private String failureReason;

    @Column(name = "ip_address", length = 64)
    private String ipAddress;

    @Column(name = "user_agent", length = 512)
    private String userAgent;

    @Column(name = "request_id", length = 128)
    private String requestId;

    @Column(name = "occurred_at", nullable = false)
    private Instant occurredAt;

    /** 仅供 JPA 反射创建实体。 */
    protected LoginLog() {
    }

    public LoginLog(
            UUID employeeId,
            String username,
            LoginResult result,
            String failureReason,
            String ipAddress,
            String userAgent,
            String requestId
    ) {
        this.id = UUID.randomUUID();
        this.employeeId = employeeId;
        this.username = username;
        this.result = result;
        this.failureReason = failureReason;
        this.ipAddress = ipAddress;
        this.userAgent = userAgent;
        this.requestId = requestId;
        this.occurredAt = Instant.now();
    }
}
