package com.runshang.ops.identity.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.util.UUID;

@Entity
@Table(name = "iam_permission")
/** 一项原子授权能力，code 采用“资源:动作”形式供 Spring Security 判断。 */
public class Permission {

    @Id
    private UUID id;

    @Column(nullable = false, unique = true, length = 128)
    private String code;

    @Column(nullable = false, length = 64)
    private String resource;

    @Column(nullable = false, length = 64)
    private String action;

    /** 仅供 JPA 反射创建实体。 */
    protected Permission() {
    }

    public String getCode() {
        return code;
    }
}
