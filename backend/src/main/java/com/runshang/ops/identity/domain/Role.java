package com.runshang.ops.identity.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.JoinTable;
import jakarta.persistence.ManyToMany;
import jakarta.persistence.Table;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.Set;
import java.util.UUID;

@Entity
@Table(name = "iam_role")
/** 角色聚合一组权限；importantRole 标识生产环境必须完成 MFA 的高权限角色。 */
public class Role {

    @Id
    private UUID id;

    @Column(nullable = false, unique = true, length = 64)
    private String code;

    @Column(nullable = false, length = 128)
    private String name;

    @Column(name = "important_role", nullable = false)
    private boolean importantRole;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private RecordStatus status;

    @ManyToMany
    @JoinTable(
            name = "iam_role_permission",
            joinColumns = @JoinColumn(name = "role_id"),
            inverseJoinColumns = @JoinColumn(name = "permission_id")
    )
    private Set<Permission> permissions = new LinkedHashSet<>();

    /** 仅供 JPA 反射创建实体。 */
    protected Role() {
    }

    public String getCode() {
        return code;
    }

    public String getName() {
        return name;
    }

    public boolean isImportantRole() {
        return importantRole;
    }

    public RecordStatus getStatus() {
        return status;
    }

    /** 返回只读视图，避免调用方绕过领域操作直接修改权限关系。 */
    public Set<Permission> getPermissions() {
        return Collections.unmodifiableSet(permissions);
    }
}
