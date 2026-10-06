package com.runshang.ops.identity.bootstrap;

import com.runshang.ops.identity.domain.Department;
import com.runshang.ops.identity.domain.Employee;
import com.runshang.ops.identity.repository.DepartmentRepository;
import com.runshang.ops.identity.repository.EmployeeRepository;
import com.runshang.ops.identity.repository.RoleRepository;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
@Profile("local")
@ConditionalOnProperty(name = "app.bootstrap-admin.enabled", havingValue = "true")
/**
 * 仅在 local 配置且显式开启时创建首个开发管理员。
 * 生产环境不会加载此组件，账号存在后重复启动也不会覆盖密码。
 */
public class LocalAdminBootstrap implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(LocalAdminBootstrap.class);

    private final DepartmentRepository departments;
    private final EmployeeRepository employees;
    private final RoleRepository roles;
    private final PasswordEncoder passwordEncoder;
    private final String username;
    private final String password;

    public LocalAdminBootstrap(
            DepartmentRepository departments,
            EmployeeRepository employees,
            RoleRepository roles,
            PasswordEncoder passwordEncoder,
            @Value("${app.bootstrap-admin.username:}") String username,
            @Value("${app.bootstrap-admin.password:}") String password
    ) {
        this.departments = departments;
        this.employees = employees;
        this.roles = roles;
        this.passwordEncoder = passwordEncoder;
        this.username = username;
        this.password = password;
    }

    /** 校验临时凭据、补齐本地部门，并给新账号分配预置的系统管理员角色。 */
    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (username.isBlank() || password.isBlank()) {
            log.warn("Local bootstrap admin is enabled but credentials are absent; no account was created");
            return;
        }
        if (password.length() < 12) {
            throw new IllegalStateException("Local bootstrap admin password must contain at least 12 characters");
        }
        if (employees.existsByUsernameIgnoreCase(username)) {
            return;
        }

        Department department = departments.findByCode("LOCAL")
                .orElseGet(() -> departments.save(new Department(UUID.randomUUID(), "LOCAL", "本地开发部门")));
        var adminRole = roles.findByCode("SYSTEM_ADMIN")
                .orElseThrow(() -> new IllegalStateException("SYSTEM_ADMIN role seed is missing"));
        Employee admin = new Employee(
                UUID.randomUUID(),
                department,
                username.trim(),
                "本地管理员",
                passwordEncoder.encode(password)
        );
        admin.addRole(adminRole);
        employees.save(admin);
        log.warn("Created local-only bootstrap administrator '{}'; disable bootstrap after provisioning", username);
    }
}
