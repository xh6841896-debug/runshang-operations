package com.runshang.ops.identity.security;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import com.runshang.ops.identity.domain.Department;
import com.runshang.ops.identity.domain.Employee;
import java.util.UUID;
import org.springframework.security.crypto.factory.PasswordEncoderFactories;

/** 验证密码只以自适应哈希保存，且哈希不会进入持久会话。 */
class PasswordEncodingTest {

    /** 委托编码器应生成带算法标识的 bcrypt 哈希并能正确匹配。 */
    @Test
    void storesPasswordsWithAnAdaptiveDelegatingHash() {
        var encoder = PasswordEncoderFactories.createDelegatingPasswordEncoder();
        String encoded = encoder.encode("a-strong-local-password");

        assertThat(encoded).startsWith("{bcrypt}");
        assertThat(encoded).doesNotContain("a-strong-local-password");
        assertThat(encoder.matches("a-strong-local-password", encoded)).isTrue();
    }

    /** 写入 Redis 前创建的会话主体必须移除密码哈希。 */
    @Test
    void sessionPrincipalDoesNotRetainThePasswordHash() {
        Department department = new Department(UUID.randomUUID(), "SEC", "安全测试");
        Employee employee = new Employee(
                UUID.randomUUID(),
                department,
                "employee",
                "测试员工",
                "{bcrypt}$2a$10$example"
        );

        UserPrincipal sessionPrincipal = UserPrincipal.from(employee).withoutCredentials();

        assertThat(sessionPrincipal.getPassword()).isNull();
        assertThat(sessionPrincipal.securityVersion()).isEqualTo(1L);
    }
}
