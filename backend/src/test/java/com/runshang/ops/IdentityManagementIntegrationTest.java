package com.runshang.ops;

import static org.assertj.core.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.runshang.ops.identity.mfa.MfaSecretCipher;
import com.runshang.ops.identity.mfa.Totp;
import jakarta.servlet.http.Cookie;
import java.time.Instant;
import java.util.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.session.FindByIndexNameSessionRepository;
import org.springframework.session.Session;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.DockerImageName;

@SpringBootTest(properties = {"app.security.mfa.enforcement-enabled=true", "app.bootstrap-admin.enabled=false"})
@AutoConfigureMockMvc
@org.springframework.test.annotation.DirtiesContext(classMode = org.springframework.test.annotation.DirtiesContext.ClassMode.AFTER_CLASS)
@Testcontainers(disabledWithoutDocker = true)
/** 真实数据库与 Redis 的管理闭环测试；包含全安全链、CSRF、审计、事务回滚和取消 MFA 后的登录兼容性。 */
class IdentityManagementIntegrationTest {
    // 身份权限验证与部署共用加固镜像，避免测试仍依赖旧镜像。
    @Container static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>(DockerImageName.parse(System.getProperty("runshang.test.postgres-image","runshang/postgres:17.11-hardened-20261002")).asCompatibleSubstituteFor("postgres"));
    // 加固镜像同样必须支持员工会话索引及权限变更后的批量撤销。
    @Container static final GenericContainer<?> REDIS = new GenericContainer<>(DockerImageName.parse(System.getProperty("runshang.test.redis-image","runshang/redis:8.10.2-hardened-20261003"))).withExposedPorts(6379);
    static final String PASSWORD = "Correct-test-password-2026";
    static final String KEY = Base64.getEncoder().encodeToString(new byte[32]);
    static final String ROOT = "/api/v1/admin/identity";

    @DynamicPropertySource static void properties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
        registry.add("spring.flyway.user", POSTGRES::getUsername);
        registry.add("spring.flyway.password", POSTGRES::getPassword);
        registry.add("spring.data.redis.host", REDIS::getHost);
        registry.add("spring.data.redis.port", () -> REDIS.getMappedPort(6379));
        registry.add("spring.data.redis.password", () -> "");
        registry.add("app.security.mfa.encryption-key", () -> KEY);
    }
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;
    @Autowired ObjectMapper mapper;
    @Autowired PasswordEncoder passwords;
    @Autowired MfaSecretCipher cipher;
    @Autowired StringRedisTemplate redis;
    @Autowired FindByIndexNameSessionRepository<? extends Session> sessions;
    UUID department, administrator;
    String adminName;
    Browser admin;

    /** 每个测试隔离账号及部门；管理员使用真实 TOTP 登录，不绕过安全链。 */
    @BeforeEach void setup() throws Exception {
        department = UUID.randomUUID();
        jdbc.update("INSERT INTO iam_department(id,code,name) VALUES (?,?,?)", department, "T-" + department, "测试部门");
        adminName = "admin-" + UUID.randomUUID();
        administrator = seedEmployee(adminName, "SYSTEM_ADMIN");
        String secret = seedMfa(administrator);
        admin = login(adminName, PASSWORD, Totp.code(secret, Instant.now().getEpochSecond() / 30));
    }

    @Test void onlySystemAdministratorCanReadOrWriteIdentityAndCsrfIsRequired() throws Exception {
        String memberName = "member-" + UUID.randomUUID(); seedEmployee(memberName, "PROJECT_MEMBER");
        Browser member = login(memberName, PASSWORD, null);
        mvc.perform(get(ROOT)).andExpect(status().isUnauthorized());
        mvc.perform(get(ROOT).cookie(member.session())).andExpect(status().isForbidden());
        perform(post(ROOT + "/departments"), departmentBody("拒绝", "DENIED", null), member).andExpect(status().isForbidden());
        mvc.perform(post(ROOT + "/departments").cookie(admin.session()).contentType("application/json").content(mapper.writeValueAsString(departmentBody("缺少CSRF", "NO-CSRF", null))))
                .andExpect(status().isForbidden());
        mvc.perform(get(ROOT).cookie(admin.session())).andExpect(status().isOk())
                .andExpect(content().string(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString("password_hash"))));
        // 即使给普通角色误授 identity:manage，方法级系统管理员检查仍拒绝访问。
        UUID custom = UUID.randomUUID();
        jdbc.update("INSERT INTO iam_role(id,code,name) VALUES (?,?,?)", custom, "CUSTOM_" + UUID.randomUUID().toString().replace("-", ""), "测试误授权角色");
        jdbc.update("INSERT INTO iam_role_permission(role_id,permission_id) SELECT ?, id FROM iam_permission WHERE code='identity:manage'", custom);
        String wrongName = "wrong-" + UUID.randomUUID(); UUID wrong = seedEmployee(wrongName, "PROJECT_MEMBER");
        jdbc.update("INSERT INTO iam_employee_role(employee_id,role_id) VALUES (?,?)", wrong, custom);
        Browser wrongBrowser = login(wrongName, PASSWORD, null);
        mvc.perform(get(ROOT).cookie(wrongBrowser.session())).andExpect(status().isForbidden());
    }

    @Test void departmentHierarchyRejectsCyclesAndDisablementWithActiveRelations() throws Exception {
        UUID child = created(perform(post(ROOT + "/departments"), departmentBody("子部门", "CHILD-" + UUID.randomUUID(), department), admin));
        var root = departmentBody("测试部门", "T-" + department, child); root.put("revision", revision("iam_department", department));
        perform(put(ROOT + "/departments/" + department), root, admin).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("DEPARTMENT_CYCLE"));
        root.put("parentId", null); root.put("status", "DISABLED");
        perform(put(ROOT + "/departments/" + department), root, admin).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("DEPARTMENT_IN_USE"));
        assertThat(jdbc.queryForObject("SELECT status FROM iam_department WHERE id=?", String.class, department)).isEqualTo("ACTIVE");
    }

    @Test void duplicateAndStaleEditsDoNotOverwriteDepartment() throws Exception {
        var body = departmentBody("业务部", "DUP-" + UUID.randomUUID(), null);
        UUID id = created(perform(post(ROOT + "/departments"), body, admin));
        perform(post(ROOT + "/departments"), body, admin).andExpect(status().isConflict());
        body.put("revision", 1); body.put("name", "业务一部");
        perform(put(ROOT + "/departments/" + id), body, admin).andExpect(status().isOk());
        body.put("name", "过期改名");
        perform(put(ROOT + "/departments/" + id), body, admin).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("STALE_REVISION"));
        assertThat(jdbc.queryForObject("SELECT name FROM iam_department WHERE id=?", String.class, id)).isEqualTo("业务一部");
    }

    /** 管理操作允许省略、null 和空白原因，但员工身份、请求标识和变更快照仍真实写入审计。 */
    @Test void optionalReasonsStillRecordCompleteIdentityAudit() throws Exception {
        for (String mode : List.of("omitted", "null", "empty", "blank")) {
            var body = departmentBody("选填原因测试", "OPTIONAL-" + UUID.randomUUID(), null);
            body.remove("reason");
            if (!mode.equals("omitted")) body.put("reason", mode.equals("null") ? null : mode.equals("empty") ? "" : "  ");
            UUID id = created(perform(post(ROOT + "/departments"), body, admin));
            var log = jdbc.queryForMap("SELECT actor_employee_id,request_id,reason,before_data::text,after_data::text FROM business_audit_log WHERE action='DEPARTMENT_CREATE' AND resource_id=?", id.toString());
            assertThat(log.get("actor_employee_id")).isEqualTo(administrator);
            assertThat(log.get("request_id").toString()).isNotBlank();
            assertThat(log.get("reason")).isEqualTo("");
            assertThat(log.get("after_data").toString()).contains(id.toString(), "选填原因测试");
        }
        var oversized = departmentBody("拒绝超长原因", "LONG-" + UUID.randomUUID(), null);
        oversized.put("reason", "a".repeat(1025));
        perform(post(ROOT + "/departments"), oversized, admin).andExpect(status().isBadRequest());
    }

    @Test void managerMustBeActiveInDepartmentAndCannotBeMovedWithoutHandover() throws Exception {
        String name = "manager-" + UUID.randomUUID(); UUID manager = seedEmployee(name, "PROJECT_MEMBER");
        var body = departmentBody("测试部门", "T-" + department, null); body.put("revision", revision("iam_department", department)); body.put("managerEmployeeId", manager);
        perform(put(ROOT + "/departments/" + department), body, admin).andExpect(status().isOk());
        var update = employeeBody(name, department, "PROJECT_MEMBER"); update.put("revision", revision("iam_employee", manager)); update.remove("initialPassword"); update.put("status", "DISABLED");
        perform(put(ROOT + "/employees/" + manager), update, admin).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("EMPLOYEE_IS_MANAGER"));
        UUID other = created(perform(post(ROOT + "/departments"), departmentBody("其他部", "OTHER-" + UUID.randomUUID(), null), admin));
        var invalid = departmentBody("其他部", "OTHER-" + other, null); invalid.put("revision", 1); invalid.put("managerEmployeeId", manager);
        perform(put(ROOT + "/departments/" + other), invalid, admin).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_MANAGER"));
    }

    /** 八字符弱密码也允许保存；创建、本人改密和管理员重置必须遵循同一长度与会话撤销规则。 */
    @Test void eightCharacterPasswordsWorkAcrossCreationChangeAndReset() throws Exception {
        String name = "eight-" + UUID.randomUUID();
        var body = employeeBody(name, department, "PROJECT_MEMBER");
        body.put("initialPassword", "12345678");
        UUID id = created(perform(post(ROOT + "/employees"), body, admin));
        body.put("username", "short-" + UUID.randomUUID());
        body.put("initialPassword", "1234567");
        perform(post(ROOT + "/employees"), body, admin).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("PASSWORD_POLICY"));
        Browser user = login(name, "12345678", null);
        perform(post("/api/v1/auth/password"), Map.of("currentPassword", "12345678", "newPassword", "87654321"), user).andExpect(status().isOk());
        user = login(name, "87654321", null);
        perform(post(ROOT + "/employees/" + id + "/password"), Map.of("revision", revision("iam_employee", id), "password", "Abcd1234"), admin).andExpect(status().isOk());
        mvc.perform(get("/api/v1/auth/me").cookie(user.session())).andExpect(status().isUnauthorized());
        assertThat(passwords.matches("Abcd1234", jdbc.queryForObject("SELECT password_hash FROM iam_employee WHERE id=?", String.class, id))).isTrue();
        login(name, "Abcd1234", null);
    }

    @Test void newEmployeeMustChangeTemporaryPasswordBeforeAccessingBusiness() throws Exception {
        String name = "created-" + UUID.randomUUID();
        UUID id = created(perform(post(ROOT + "/employees"), employeeBody(name, department, "PROJECT_MEMBER"), admin));
        assertThat(passwords.matches(PASSWORD, jdbc.queryForObject("SELECT password_hash FROM iam_employee WHERE id=?", String.class, id))).isTrue();
        Browser user = login(name, PASSWORD, null);
        mvc.perform(get("/api/v1/auth/me").cookie(user.session())).andExpect(status().isOk()).andExpect(jsonPath("$.data.passwordChangeRequired").value(true));
        mvc.perform(get("/api/v1/system/health").cookie(user.session())).andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("PASSWORD_CHANGE_REQUIRED"));
        perform(post("/api/v1/auth/password"), Map.of("currentPassword", PASSWORD, "newPassword", "Personal-new-password-2026"), user).andExpect(status().isOk());
        mvc.perform(get("/api/v1/auth/me").cookie(user.session())).andExpect(status().isUnauthorized());
        Browser changed = login(name, "Personal-new-password-2026", null);
        mvc.perform(get("/api/v1/auth/me").cookie(changed.session())).andExpect(jsonPath("$.data.passwordChangeRequired").value(false));
        String audit = jdbc.queryForObject("SELECT after_data::text FROM business_audit_log WHERE action='EMPLOYEE_CREATE' AND resource_id=?", String.class, id.toString());
        assertThat(audit).doesNotContain(PASSWORD, "password_hash", "initialPassword");
    }

    @Test void batchValidationRollsBackEveryAccount() throws Exception {
        String first = "batch-" + UUID.randomUUID();
        var valid = employeeBody(first, department, "PROJECT_MEMBER");
        var duplicate = employeeBody(adminName, department, "PROJECT_MEMBER");
        perform(post(ROOT + "/employees/batch"), Map.of("employees", List.of(valid, duplicate)), admin).andExpect(status().isConflict());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM iam_employee WHERE username=?", Long.class, first)).isZero();
        var weak = employeeBody("weak-" + UUID.randomUUID(), department, "PROJECT_MEMBER"); weak.put("initialPassword", "short");
        perform(post(ROOT + "/employees/batch"), Map.of("employees", List.of(valid, weak)), admin).andExpect(status().isBadRequest());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM iam_employee WHERE username=?", Long.class, first)).isZero();
    }

    @Test void disablementRevokesAllIndexedSessionsAndRejectsLogin() throws Exception {
        String name = "disable-" + UUID.randomUUID(); UUID id = seedEmployee(name, "PROJECT_MEMBER");
        Browser first = login(name, PASSWORD, null), second = login(name, PASSWORD, null);
        assertThat(sessions.findByPrincipalName(name)).hasSize(2);
        var body = employeeBody(name, department, "PROJECT_MEMBER"); body.remove("initialPassword"); body.put("revision", revision("iam_employee", id)); body.put("status", "DISABLED");
        perform(put(ROOT + "/employees/" + id), body, admin).andExpect(status().isOk());
        assertThat(sessions.findByPrincipalName(name)).isEmpty();
        for (Browser old : List.of(first, second)) mvc.perform(get("/api/v1/auth/me").cookie(old.session())).andExpect(status().isUnauthorized());
        rawLogin(name, PASSWORD, null, null, false).andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("INVALID_CREDENTIALS"));
    }

    /** 预设角色可直接改权限，但不能把身份治理授给普通角色，也不能撤掉最后可用管理员。 */
    @Test void editsPresetRolesWhileProtectingAdministratorAccess() throws Exception {
        var self = employeeBody(adminName, department, "PROJECT_MEMBER"); self.remove("initialPassword"); self.put("revision", revision("iam_employee", administrator));
        perform(put(ROOT + "/employees/" + administrator), self, admin).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("SELF_ACCESS_CHANGE"));
        UUID role = roleId("SYSTEM_ADMIN");
        var body = roleBody("SYSTEM_ADMIN"); body.put("revision", revision("iam_role", role));
        perform(put(ROOT + "/roles/" + role), body, admin).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("LAST_ADMINISTRATOR"));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM iam_role_permission rp JOIN iam_permission p ON p.id=rp.permission_id WHERE rp.role_id=? AND p.code='identity:manage'", Long.class, role)).isEqualTo(1);
        var custom = roleBody("CUSTOM_" + UUID.randomUUID().toString().replace("-", ""));
        custom.put("permissionIds", List.of(jdbc.queryForObject("SELECT id FROM iam_permission WHERE code='identity:manage'", UUID.class)));
        perform(post(ROOT + "/roles"), custom, admin).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("ADMIN_PERMISSION_RESERVED"));
    }

    /** 修改真实预设角色后，原会话被撤销；稳定角色编码仍用于服务端角色范围判断。 */
    @Test void presetRolePermissionsCanBeSavedAndRevokeExistingSessions() throws Exception {
        UUID role = roleId("PROJECT_MEMBER");
        List<UUID> original = jdbc.queryForList("SELECT permission_id FROM iam_role_permission WHERE role_id=?", UUID.class, role);
        String originalName = jdbc.queryForObject("SELECT name FROM iam_role WHERE id=?", String.class, role);
        String name = "preset-member-" + UUID.randomUUID(); seedEmployee(name, "PROJECT_MEMBER");
        Browser member = login(name, PASSWORD, null);
        var body = roleBody("PROJECT_MEMBER"); body.put("revision", revision("iam_role", role)); body.put("name", "项目协作员工");
        var permissionIds = new HashSet<>(original);
        permissionIds.add(jdbc.queryForObject("SELECT id FROM iam_permission WHERE code='identity:role:read'", UUID.class));
        body.put("permissionIds", permissionIds);
        try {
            perform(put(ROOT + "/roles/" + role), body, member).andExpect(status().isForbidden());
            perform(put(ROOT + "/roles/" + role), body, admin).andExpect(status().isOk());
            mvc.perform(get("/api/v1/auth/me").cookie(member.session())).andExpect(status().isUnauthorized());
            assertThat(sessions.findByPrincipalName(name)).isEmpty();
            assertThat(jdbc.queryForObject("SELECT system_role FROM iam_role WHERE id=?", Boolean.class, role)).isTrue();
            Browser refreshed = login(name, PASSWORD, null);
            mvc.perform(get("/api/v1/auth/me").cookie(refreshed.session())).andExpect(jsonPath("$.data.permissions", org.hamcrest.Matchers.hasItem("identity:role:read")));
            body.put("revision", revision("iam_role", role)); body.put("code", "SYSTEM_ADMIN");
            perform(put(ROOT + "/roles/" + role), body, admin).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("SYSTEM_ROLE_CODE_IMMUTABLE"));
        } finally {
            jdbc.update("DELETE FROM iam_role_permission WHERE role_id=?", role);
            for (UUID permission : original) jdbc.update("INSERT INTO iam_role_permission(role_id,permission_id) VALUES (?,?)", role, permission);
            jdbc.update("UPDATE iam_role SET name=? WHERE id=?", originalName, role);
        }
    }

    /** 管理员保存自身预设角色时可保留敏感权限；成功后也必须重新登录读取新快照。 */
    @Test void administratorPresetCanRetainGovernancePermissions() throws Exception {
        UUID role = roleId("SYSTEM_ADMIN");
        var body = roleBody("SYSTEM_ADMIN"); body.put("revision", revision("iam_role", role));
        String originalName = jdbc.queryForObject("SELECT name FROM iam_role WHERE id=?", String.class, role);
        body.put("name", originalName);
        body.put("importantRole", true);
        body.put("permissionIds", jdbc.queryForList("SELECT permission_id FROM iam_role_permission WHERE role_id=?", UUID.class, role));
        perform(put(ROOT + "/roles/" + role), body, admin).andExpect(status().isOk());
        mvc.perform(get(ROOT).cookie(admin.session())).andExpect(status().isUnauthorized());
    }

    @Test void rolePermissionChangesInvalidateSessionsAndAreAudited() throws Exception {
        var role = roleBody("BUSINESS_" + UUID.randomUUID().toString().replace("-", ""));
        UUID roleId = created(perform(post(ROOT + "/roles"), role, admin));
        String name = "role-user-" + UUID.randomUUID(); UUID id = seedEmployee(name, "PROJECT_MEMBER");
        jdbc.update("INSERT INTO iam_employee_role(employee_id,role_id) VALUES (?,?)", id, roleId);
        Browser user = login(name, PASSWORD, null);
        role.put("revision", revision("iam_role", roleId)); role.put("permissionIds", List.of(jdbc.queryForObject("SELECT id FROM iam_permission WHERE code='project:manage'", UUID.class)));
        perform(put(ROOT + "/roles/" + roleId), role, admin).andExpect(status().isOk());
        assertThat(sessions.findByPrincipalName(name)).isEmpty();
        mvc.perform(get("/api/v1/auth/me").cookie(user.session())).andExpect(status().isUnauthorized());
        String snapshot = jdbc.queryForObject("SELECT after_data::text FROM business_audit_log WHERE action='ROLE_UPDATE' AND resource_id=?", String.class, roleId.toString());
        assertThat(snapshot).contains("permissionIds");
        mvc.perform(get(ROOT + "/audit").cookie(admin.session())).andExpect(status().isOk()).andExpect(jsonPath("$.data").isArray());
    }

    @Test void passwordResetAndExplicitRevocationHaveImmediateEffect() throws Exception {
        String name = "reset-" + UUID.randomUUID(); UUID id = seedEmployee(name, "PROJECT_MEMBER"); Browser user = login(name, PASSWORD, null);
        perform(post(ROOT + "/employees/" + id + "/password"), Map.of("revision", revision("iam_employee", id), "reason", "员工核验后重置", "password", "Reset-password-2026"), admin).andExpect(status().isOk());
        mvc.perform(get("/api/v1/auth/me").cookie(user.session())).andExpect(status().isUnauthorized());
        rawLogin(name, PASSWORD, null, null, false).andExpect(status().isUnauthorized());
        Browser reset = login(name, "Reset-password-2026", null);
        mvc.perform(get("/api/v1/auth/me").cookie(reset.session())).andExpect(jsonPath("$.data.passwordChangeRequired").value(true));
        perform(post(ROOT + "/employees/" + id + "/sessions/revoke"), Map.of("revision", revision("iam_employee", id), "reason", "员工要求退出全部设备"), admin).andExpect(status().isOk());
        assertThat(sessions.findByPrincipalName(name)).isEmpty();
    }

    /** 已有验证器资料与重要角色标记均不再触发 MFA，密码和权限校验仍生效。 */
    @Test void existingAuthenticatorDoesNotRequireMfa() throws Exception {
        String name="legacy-mfa-"+UUID.randomUUID(); UUID id=seedEmployee(name,"COMPANY_LEADER"); seedMfa(id);
        rawLogin(name,PASSWORD,null,null,false).andExpect(status().isOk()).andExpect(jsonPath("$.data.recoveryCodes").doesNotExist());
        rawLogin(name,"incorrect-password",null,null,false).andExpect(status().isUnauthorized());
    }

    /** 两名管理员同时停用对方时，等锁期间被撤权的一方不能继续提交。 */
    @Test void queuedAdministratorWriteRechecksItsCurrentAuthority() throws Exception {
        String secondName = "second-admin-" + UUID.randomUUID(); UUID secondId = seedEmployee(secondName, "SYSTEM_ADMIN"); String secret = seedMfa(secondId);
        Browser secondAdmin = login(secondName, PASSWORD, Totp.code(secret, Instant.now().getEpochSecond() / 30));
        var disableSecond = employeeBody(secondName, department, "SYSTEM_ADMIN"); disableSecond.remove("initialPassword"); disableSecond.put("status", "DISABLED"); disableSecond.put("revision", revision("iam_employee", secondId));
        var disableFirst = employeeBody(adminName, department, "SYSTEM_ADMIN"); disableFirst.remove("initialPassword"); disableFirst.put("status", "DISABLED"); disableFirst.put("revision", revision("iam_employee", administrator));
        try (var pool = java.util.concurrent.Executors.newFixedThreadPool(2)) {
            var start = new java.util.concurrent.CountDownLatch(1);
            var first = pool.submit(() -> { start.await(); return perform(put(ROOT + "/employees/" + secondId), disableSecond, admin).andReturn().getResponse().getStatus(); });
            var second = pool.submit(() -> { start.await(); return perform(put(ROOT + "/employees/" + administrator), disableFirst, secondAdmin).andReturn().getResponse().getStatus(); });
            start.countDown();
            assertThat(List.of(first.get(30, java.util.concurrent.TimeUnit.SECONDS), second.get(30, java.util.concurrent.TimeUnit.SECONDS))).containsExactlyInAnyOrder(200, 401);
            assertThat(jdbc.queryForObject("SELECT count(*) FROM iam_employee WHERE id IN (?,?) AND status='ACTIVE'", Long.class, administrator, secondId)).isEqualTo(1);
        }
    }

    @Test void rejectsNullBatchRowsAndPasswordsThatBcryptWouldTruncate() throws Exception {
        perform(post(ROOT + "/employees/batch"), Map.of("employees", Arrays.asList((Object) null)), admin).andExpect(status().isBadRequest());
        var body = employeeBody("long-password-" + UUID.randomUUID(), department, "PROJECT_MEMBER"); body.put("initialPassword", "密码".repeat(15));
        perform(post(ROOT + "/employees"), body, admin).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("PASSWORD_POLICY"));
    }

    /** 岗位创建、员工分配、停用保留、清空及修订冲突均通过真实安全链与事务验证。 */
    @Test void positionLifecyclePreservesAssignmentsAndDoesNotGrantPermissions() throws Exception {
        var position=new HashMap<String,Object>(Map.of("code","POST_"+UUID.randomUUID().toString().replace("-",""),"name","模拟项目统筹岗位","description","测试内部职责","status","ACTIVE","sortOrder",1,"revision",0));
        UUID id=created(perform(post(ROOT+"/positions"),position,admin));
        String username="position-"+UUID.randomUUID();var employee=employeeBody(username,department,"PROJECT_MEMBER");employee.put("positionIds",List.of(id));
        UUID person=created(perform(post(ROOT+"/employees"),employee,admin));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM iam_employee_position WHERE employee_id=? AND position_id=?",Long.class,person,id)).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM iam_employee_role er JOIN iam_role r ON r.id=er.role_id WHERE er.employee_id=? AND r.code='SYSTEM_ADMIN'",Long.class,person)).isZero();
        position.put("revision",1);position.put("status","DISABLED");perform(put(ROOT+"/positions/"+id),position,admin).andExpect(status().isOk());
        perform(put(ROOT+"/positions/"+id),position,admin).andExpect(status().isConflict());
        var rejected=employeeBody("rejected-"+UUID.randomUUID(),department,"PROJECT_MEMBER");rejected.put("positionIds",List.of(id));
        perform(post(ROOT+"/employees"),rejected,admin).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("POSITION_DISABLED"));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM iam_employee WHERE username=?",Long.class,rejected.get("username"))).isZero();
        employee.remove("initialPassword");employee.remove("positionIds");employee.put("revision",revision("iam_employee",person));
        perform(put(ROOT+"/employees/"+person),employee,admin).andExpect(status().isOk());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM iam_employee_position WHERE employee_id=?",Long.class,person)).isEqualTo(1);
        employee.put("positionIds",List.of());employee.put("revision",revision("iam_employee",person));perform(put(ROOT+"/employees/"+person),employee,admin).andExpect(status().isOk());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM iam_employee_position WHERE employee_id=?",Long.class,person)).isZero();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM business_audit_log WHERE resource_id=? AND action IN ('POSITION_CREATE','POSITION_UPDATE')",Long.class,id.toString())).isEqualTo(2);
    }

    /** 测试夹具用真实 BCrypt 和角色关系创建员工，不依赖本地引导账号。 */
    UUID seedEmployee(String username, String role) {
        UUID id = UUID.randomUUID(); jdbc.update("INSERT INTO iam_employee(id,department_id,username,display_name,password_hash) VALUES (?,?,?,?,?)", id, department, username, "测试员工", passwords.encode(PASSWORD));
        jdbc.update("INSERT INTO iam_employee_role(employee_id,role_id) SELECT ?,id FROM iam_role WHERE code=?", id, role); return id;
    }
    String seedMfa(UUID employee) { String secret = Totp.newSecret(); jdbc.update("INSERT INTO iam_mfa(employee_id,encrypted_secret) VALUES (?,?)", employee, cipher.encrypt(employee, secret)); return secret; }
    UUID roleId(String code) { return jdbc.queryForObject("SELECT id FROM iam_role WHERE code=?", UUID.class, code); }
    long revision(String table, UUID id) { return jdbc.queryForObject("SELECT revision FROM " + table + " WHERE id=?", Long.class, id); }
    Map<String,Object> departmentBody(String name, String code, UUID parent) { var body = new HashMap<String,Object>(); body.put("name", name); body.put("code", code); body.put("parentId", parent); body.put("status", "ACTIVE"); body.put("sortOrder", 0); body.put("revision", 0); body.put("reason", "集成测试组织调整"); return body; }
    Map<String,Object> employeeBody(String name, UUID departmentId, String role) { var body = new HashMap<String,Object>(); body.put("username", name); body.put("displayName", "测试新员工"); body.put("departmentId", departmentId); body.put("roleIds", List.of(roleId(role))); body.put("status", "ACTIVE"); body.put("revision", 0); body.put("reason", "内部员工入职"); body.put("initialPassword", PASSWORD); return body; }
    Map<String,Object> roleBody(String code) { var body = new HashMap<String,Object>(); body.put("code", code.toUpperCase(Locale.ROOT)); body.put("name", "业务协作角色"); body.put("status", "ACTIVE"); body.put("revision", 0); body.put("reason", "配置业务职责"); body.put("permissionIds", List.of()); return body; }
    record Browser(Cookie session, Cookie csrf, String token, String header) {}
    Browser login(String username, String password, String code) throws Exception {
        Cookie session = rawLogin(username, password, code, null, false).andExpect(status().isOk()).andReturn().getResponse().getCookie("RUNSHANG_SESSION");
        var result = mvc.perform(get("/api/v1/auth/csrf").cookie(session)).andExpect(status().isOk()).andReturn();
        JsonNode csrf = mapper.readTree(result.getResponse().getContentAsString()).path("data");
        return new Browser(session, result.getResponse().getCookie("XSRF-TOKEN"), csrf.path("token").asText(), csrf.path("headerName").asText());
    }
    ResultActions rawLogin(String username, String password, String code, String token, boolean enroll) throws Exception {
        var body = new HashMap<String,Object>(); body.put("username", username); body.put("password", password); body.put("rememberMe", false); body.put("mfaCode", code); body.put("setupToken", token); body.put("enrollMfa", enroll);
        return mvc.perform(SlideFixture.login(mvc,body,redis));
    }
    ResultActions perform(MockHttpServletRequestBuilder request, Object body, Browser user) throws Exception { return mvc.perform(request.cookie(user.session(), user.csrf()).header(user.header(), user.token()).contentType("application/json").content(mapper.writeValueAsString(body))); }
    UUID created(ResultActions result) throws Exception { return UUID.fromString(mapper.readTree(result.andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).path("data").asText()); }
}
