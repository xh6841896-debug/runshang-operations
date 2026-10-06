package com.runshang.ops.identity.repository;

import com.runshang.ops.identity.domain.Role;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

/** 角色数据访问入口；按编码查询时同时装载权限，避免认证阶段出现懒加载问题。 */
public interface RoleRepository extends JpaRepository<Role, UUID> {

    @EntityGraph(attributePaths = "permissions")
    Optional<Role> findByCode(String code);
}
