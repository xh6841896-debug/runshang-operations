package com.runshang.ops.identity.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.util.UUID;

@Entity
@Table(name = "iam_department")
/** 员工所属部门，是后续数据范围授权的组织边界。 */
public class Department {

    @Id
    private UUID id;

    @Column(nullable = false, unique = true, length = 64)
    private String code;

    @Column(nullable = false, length = 128)
    private String name;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private RecordStatus status;

    /** 仅供 JPA 反射创建实体。 */
    protected Department() {
    }

    public Department(UUID id, String code, String name) {
        this.id = id;
        this.code = code;
        this.name = name;
        this.status = RecordStatus.ACTIVE;
    }

    public UUID getId() {
        return id;
    }

    public String getCode() {
        return code;
    }

    public String getName() {
        return name;
    }

    public RecordStatus getStatus() {
        return status;
    }
}
