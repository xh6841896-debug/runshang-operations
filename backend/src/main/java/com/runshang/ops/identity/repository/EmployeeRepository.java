package com.runshang.ops.identity.repository;

import com.runshang.ops.identity.domain.Employee;
import com.runshang.ops.identity.domain.RecordStatus;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/** 员工认证与会话校验所需的数据访问操作。 */
public interface EmployeeRepository extends JpaRepository<Employee, UUID> {

    /** 登录时一次性装载部门、角色和权限，保证离开事务后仍能构造安全主体。 */
    @EntityGraph(attributePaths = {"department", "roles", "roles.permissions"})
    Optional<Employee> findByUsernameIgnoreCase(String username);

    boolean existsByUsernameIgnoreCase(String username);

    /** 成功认证后只更新最近登录时间，避免保存整个旧实体造成并发覆盖。 */
    @Modifying
    @Query("update Employee employee set employee.lastLoginAt = :occurredAt where employee.id = :employeeId")
    void markLoginSucceeded(@Param("employeeId") UUID employeeId, @Param("occurredAt") java.time.Instant occurredAt);

    /**
     * 每次受保护请求只读取安全版本，同时确认账号仍启用且未被锁定。
     * 返回空值表示现有会话必须立即作废。
     */
    @Query("""
            select employee.securityVersion from Employee employee
            where employee.id = :employeeId
              and employee.status = :status
              and employee.department.status = :status
              and (employee.lockedUntil is null or employee.lockedUntil < :now)
            """)
    Optional<Long> findCurrentSecurityVersion(
            @Param("employeeId") UUID employeeId,
            @Param("status") RecordStatus status,
            @Param("now") Instant now
    );
}
