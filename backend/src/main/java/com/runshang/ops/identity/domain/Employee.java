package com.runshang.ops.identity.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.JoinTable;
import jakarta.persistence.ManyToMany;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.Set;
import java.util.UUID;

@Entity
@Table(name = "iam_employee")
/** 内部员工账号实体；外部客户或合作方不在此模型中创建登录账号。 */
public class Employee {

    @Id
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "department_id", nullable = false)
    private Department department;

    @Column(nullable = false, length = 128)
    private String username;

    @Column(name = "display_name", nullable = false, length = 128)
    private String displayName;

    @Column(name = "password_hash", nullable = false, length = 255)
    private String passwordHash;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private RecordStatus status;

    @Column(name = "locked_until")
    private Instant lockedUntil;

    @Column(name = "mfa_required", nullable = false)
    private boolean mfaRequired;

    // 新账号和管理员重置的临时密码只能进入个人改密流程。
    @Column(name = "password_change_required", nullable = false)
    private boolean passwordChangeRequired;

    public boolean isPasswordChangeRequired() { return passwordChangeRequired; }

    @Column(name = "last_login_at")
    private Instant lastLoginAt;

    // 密码、状态或权限发生安全变更时递增，使已有会话立即失效。
    @Column(name = "security_version", nullable = false)
    private long securityVersion;

    @ManyToMany
    @JoinTable(
            name = "iam_employee_role",
            joinColumns = @JoinColumn(name = "employee_id"),
            inverseJoinColumns = @JoinColumn(name = "role_id")
    )
    private Set<Role> roles = new LinkedHashSet<>();

    /** 仅供 JPA 反射创建实体。 */
    protected Employee() {
    }

    public Employee(UUID id, Department department, String username, String displayName, String passwordHash) {
        this.id = id;
        this.department = department;
        this.username = username;
        this.displayName = displayName;
        this.passwordHash = passwordHash;
        this.status = RecordStatus.ACTIVE;
        this.securityVersion = 1L;
    }

    public UUID getId() {
        return id;
    }

    public Department getDepartment() {
        return department;
    }

    public String getUsername() {
        return username;
    }

    public String getDisplayName() {
        return displayName;
    }

    public String getPasswordHash() {
        return passwordHash;
    }

    public RecordStatus getStatus() {
        return status;
    }

    public Instant getLockedUntil() {
        return lockedUntil;
    }

    public boolean isMfaRequired() {
        return mfaRequired;
    }

    public Instant getLastLoginAt() {
        return lastLoginAt;
    }

    public long getSecurityVersion() {
        return securityVersion;
    }

    /** 返回只读角色集合，防止调用方在事务外意外篡改关联。 */
    public Set<Role> getRoles() {
        return Collections.unmodifiableSet(roles);
    }

    /** 通过明确的领域动作建立员工与角色关系。 */
    public void addRole(Role role) {
        roles.add(role);
    }

    /** 记录最近一次成功登录时间，不记录明文凭据或会话标识。 */
    public void markLoginSucceeded(Instant occurredAt) {
        lastLoginAt = occurredAt;
    }
}
