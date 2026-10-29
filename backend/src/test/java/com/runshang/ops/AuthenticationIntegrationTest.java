package com.runshang.ops;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.hamcrest.Matchers.hasItem;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.cookie;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import jakarta.servlet.http.Cookie;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.DockerImageName;

@SpringBootTest(properties = {
        "app.security.mfa.enforcement-enabled=false",
        "app.bootstrap-admin.enabled=false"
})
@AutoConfigureMockMvc
// 本类容器结束后释放 Spring 上下文，避免后续测试仍尝试连接已停止的 Redis。
@org.springframework.test.annotation.DirtiesContext(classMode = org.springframework.test.annotation.DirtiesContext.ClassMode.AFTER_CLASS)
@Testcontainers(disabledWithoutDocker = true)
/**
 * 通过真实 PostgreSQL、Redis 和完整 Spring Security 链验证认证安全闭环。
 * 没有 Docker 时跳过，避免把环境缺失误判为业务代码失败。
 */
class AuthenticationIntegrationTest {

    @Container
    // 默认复验加固镜像；显式本机覆盖仅证明功能兼容，保留数据库就绪检查和安全过滤器。
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>(DockerImageName.parse(System.getProperty("runshang.test.postgres-image","runshang/postgres:17.11-hardened-20261002")).asCompatibleSubstituteFor("postgres"));

    @Container
    // 实际部署底座必须保留密码认证、会话与滑动凭证的 Redis 行为。
    static final GenericContainer<?> REDIS = new GenericContainer<>(DockerImageName.parse(System.getProperty("runshang.test.redis-image","runshang/redis:8.10.2-hardened-20261003")))
            .withExposedPorts(6379);

    /** 将 Testcontainers 的动态端口注入测试应用。 */
    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
        registry.add("spring.flyway.user", POSTGRES::getUsername);
        registry.add("spring.flyway.password", POSTGRES::getPassword);
        registry.add("spring.data.redis.host", REDIS::getHost);
        registry.add("spring.data.redis.port", () -> REDIS.getMappedPort(6379));
        registry.add("spring.data.redis.password", () -> "");
    }

    @Autowired org.springframework.data.redis.core.StringRedisTemplate redis;
    @Autowired
    MockMvc mvc;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    PasswordEncoder passwords;

    // 会话必须遵守当前上下文的 HTTPS 配置；本机显式关闭 Secure 时不冒充正式配置验收。
    @Value("${server.servlet.session.cookie.secure:true}")
    boolean secureCookie;

    private String username;

    /** 每个用例创建独立员工，避免账号状态变更在用例之间相互污染。 */
    @BeforeEach
    void createEmployee() {
        username = "integration-" + UUID.randomUUID();
        UUID departmentId = UUID.randomUUID();
        UUID employeeId = UUID.randomUUID();
        jdbc.update(
                "INSERT INTO iam_department (id, code, name) VALUES (?, ?, ?)",
                departmentId,
                "TEST-" + departmentId,
                "集成测试部门"
        );
        jdbc.update(
                """
                INSERT INTO iam_employee (
                    id, department_id, username, display_name, password_hash, status, mfa_required
                ) VALUES (?, ?, ?, ?, ?, 'ACTIVE', FALSE)
                """,
                employeeId,
                departmentId,
                username,
                "集成测试员工",
                passwords.encode("correct-test-password")
        );
        jdbc.update(
                """
                INSERT INTO iam_employee_role (employee_id, role_id)
                SELECT ?, id FROM iam_role WHERE code = 'PROJECT_MEMBER'
                """,
                employeeId
        );
    }

    /** 更换镜像后仍须按 UTF-8 保存中文，并保留原初始化排序规则。 */
    @Test
    void databasePreservesChineseEncodingAndLocale() {
        assertThat(jdbc.queryForObject("SHOW server_encoding", String.class)).isEqualTo("UTF8");
        assertThat(jdbc.queryForObject("SELECT length(?)", Integer.class, "润商")).isEqualTo(2);
        assertThat(jdbc.queryForObject("SELECT datcollate FROM pg_database WHERE datname=current_database()", String.class)).isEqualTo("en_US.utf8");
    }

    /** 存活接口公开，但当前员工信息必须经过认证。 */
    @Test
    void healthIsPublicButCurrentUserRequiresAuthentication() throws Exception {
        mvc.perform(get("/api/v1/system/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("UP"));

        mvc.perform(get("/api/v1/auth/me"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("AUTHENTICATION_REQUIRED"));
    }

    /** 登录建立受 HttpOnly、Secure 配置和 SameSite 保护的 Session，并返回角色汇总出的权限。 */
    @Test
    void loginCreatesAServerSessionAndReturnsCalculatedPermissions() throws Exception {
        var result = mvc.perform(SlideFixture.login(mvc, java.util.Map.of("username",username,"password","correct-test-password","rememberMe",false),redis))
                .andExpect(status().isOk())
                .andExpect(cookie().exists("RUNSHANG_SESSION"))
                .andExpect(cookie().httpOnly("RUNSHANG_SESSION", true))
                .andExpect(cookie().secure("RUNSHANG_SESSION", secureCookie))
                .andExpect(cookie().path("RUNSHANG_SESSION", "/"))
                .andExpect(jsonPath("$.data.roles", hasItem("PROJECT_MEMBER")))
                .andExpect(jsonPath("$.data.permissions", hasItem("workspace:view")))
                .andReturn();

        Cookie session = result.getResponse().getCookie("RUNSHANG_SESSION");
        assertThat(session.getAttribute("SameSite")).isEqualTo("Lax");
        mvc.perform(get("/api/v1/auth/me").cookie(session))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.username").value(username));
    }

    /** 禁用账号后，旧 Session 的下一次请求必须立即撤销。 */
    @Test
    void accountDisablementRevokesAnExistingSessionOnItsNextRequest() throws Exception {
        var result = mvc.perform(SlideFixture.login(mvc, java.util.Map.of("username",username,"password","correct-test-password","rememberMe",false),redis))
                .andExpect(status().isOk())
                .andReturn();

        Cookie session = result.getResponse().getCookie("RUNSHANG_SESSION");
        jdbc.update("UPDATE iam_employee SET status = 'DISABLED' WHERE username = ?", username);

        mvc.perform(get("/api/v1/auth/me").cookie(session))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("SESSION_REVOKED"));
    }

    /** securityVersion 不允许回退，安全字段改变时应自动递增。 */
    @Test
    void employeeSecurityVersionNeverMovesBackwardAndTracksSecurityChanges() {
        Long originalVersion = jdbc.queryForObject(
                "SELECT security_version FROM iam_employee WHERE username = ?",
                Long.class,
                username
        );

        jdbc.update("UPDATE iam_employee SET security_version = 0 WHERE username = ?", username);
        Long protectedVersion = jdbc.queryForObject(
                "SELECT security_version FROM iam_employee WHERE username = ?",
                Long.class,
                username
        );
        assertThat(protectedVersion).isEqualTo(originalVersion);

        jdbc.update("UPDATE iam_employee SET mfa_required = TRUE WHERE username = ?", username);
        Long changedVersion = jdbc.queryForObject(
                "SELECT security_version FROM iam_employee WHERE username = ?",
                Long.class,
                username
        );
        assertThat(changedVersion).isEqualTo(originalVersion + 1);
    }

    /** 业务审计表必须在数据库边界拒绝更新。 */
    @Test
    void auditRecordsAreAppendOnlyAtTheDatabaseBoundary() {
        UUID auditId = UUID.randomUUID();
        jdbc.update(
                "INSERT INTO business_audit_log (id, action, resource_type) VALUES (?, 'TEST', 'test_resource')",
                auditId
        );

        assertThatThrownBy(() ->
                jdbc.update("UPDATE business_audit_log SET reason = 'changed' WHERE id = ?", auditId)
        ).isInstanceOf(DataAccessException.class)
                .hasMessageContaining("append-only");
    }

    /** 登录审计既不能删除，也不能通过 TRUNCATE 绕过只追加约束。 */
    @Test
    void authenticationAuditRecordsRejectMutationAndTruncation() {
        UUID auditId = UUID.randomUUID();
        jdbc.update(
                "INSERT INTO auth_login_log (id, username, result) VALUES (?, 'audit-user', 'FAILURE')",
                auditId
        );

        assertThatThrownBy(() ->
                jdbc.update("DELETE FROM auth_login_log WHERE id = ?", auditId)
        ).isInstanceOf(DataAccessException.class)
                .hasMessageContaining("append-only");

        assertThatThrownBy(() -> jdbc.execute("TRUNCATE auth_login_log"))
                .isInstanceOf(DataAccessException.class)
                .hasMessageContaining("append-only");
    }
}
