package com.runshang.ops;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.Cookie;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.DockerImageName;

/** 实际 MVC 路由经过登录、会话和 CSRF，验证协议错误不会被兜底异常处理改成服务器故障。 */
@SpringBootTest(properties={"app.bootstrap-admin.enabled=false"})
@AutoConfigureMockMvc
@org.springframework.test.annotation.DirtiesContext(classMode=org.springframework.test.annotation.DirtiesContext.ClassMode.AFTER_CLASS)
@Testcontainers(disabledWithoutDocker=true)
class HttpErrorIntegrationTest {
    // 默认共用加固镜像；本机覆盖仅做功能回归，不绕开安全过滤器或模拟路由异常。
    @Container static final PostgreSQLContainer<?> POSTGRES=new PostgreSQLContainer<>(DockerImageName.parse(System.getProperty("runshang.test.postgres-image","runshang/postgres:17.11-hardened-20261002")).asCompatibleSubstituteFor("postgres"));
    @Container static final GenericContainer<?> REDIS=new GenericContainer<>(DockerImageName.parse(System.getProperty("runshang.test.redis-image","runshang/redis:8.10.2-hardened-20261003"))).withExposedPorts(6379);
    @DynamicPropertySource static void properties(DynamicPropertyRegistry r) {
        r.add("spring.datasource.url",POSTGRES::getJdbcUrl); r.add("spring.datasource.username",POSTGRES::getUsername); r.add("spring.datasource.password",POSTGRES::getPassword);
        r.add("spring.flyway.user",POSTGRES::getUsername); r.add("spring.flyway.password",POSTGRES::getPassword);
        r.add("spring.data.redis.host",REDIS::getHost); r.add("spring.data.redis.port",()->REDIS.getMappedPort(6379)); r.add("spring.data.redis.password",()->"");
    }
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;
    @Autowired ObjectMapper mapper;
    @Autowired PasswordEncoder passwords;
    @Autowired StringRedisTemplate redis;
    Cookie session,csrf;
    String token;

    /** 每次使用独立内部管理员和真实一次性滑动校验建立会话，避免鉴权失败掩盖 MVC 错误。 */
    @BeforeEach void login() throws Exception {
        UUID department=UUID.randomUUID(),employee=UUID.randomUUID(); String username="http-"+employee,password="Http-error-test-password-2026";
        jdbc.update("INSERT INTO iam_department(id,code,name) VALUES (?,?,'HTTP测试部门')",department,"HTTP-"+department);
        jdbc.update("INSERT INTO iam_employee(id,department_id,username,display_name,password_hash) VALUES (?,?,?,'HTTP测试管理员',?)",employee,department,username,passwords.encode(password));
        jdbc.update("INSERT INTO iam_employee_role(employee_id,role_id) SELECT ?,id FROM iam_role WHERE code='SYSTEM_ADMIN'",employee);
        session=mvc.perform(SlideFixture.login(mvc,Map.of("username",username,"password",password),redis)).andExpect(status().isOk()).andReturn().getResponse().getCookie("RUNSHANG_SESSION");
        var response=mvc.perform(get("/api/v1/auth/csrf").cookie(session)).andExpect(status().isOk()).andReturn().getResponse();
        csrf=response.getCookie("XSRF-TOKEN"); token=mapper.readTree(response.getContentAsString()).path("data").path("token").asText();
    }

    @Test void unknownApiReturns404WithoutExposingTheRequestedPath() throws Exception {
        error(mvc.perform(get("/api/v1/not-a-route/private-internal-path").cookie(session)),404,"NOT_FOUND");
    }
    @Test void wrongMethodReturns405AndAdvertisesAllowedMethods() throws Exception {
        error(mvc.perform(put("/api/v1/auth/me").cookie(session,csrf).header("X-XSRF-TOKEN",token)),405,"METHOD_NOT_ALLOWED")
            .andExpect(header().string("Allow",org.hamcrest.Matchers.containsString("GET")));
    }
    @Test void missingRequiredQueryParameterReturns400() throws Exception {
        error(mvc.perform(get("/api/v1/resources").cookie(session)),400,"INVALID_REQUEST");
    }
    @Test void unsupportedRequestMediaTypeReturns415() throws Exception {
        error(mvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_XML).content("<private>secret-input</private>")),415,"UNSUPPORTED_MEDIA_TYPE");
    }
    @Test void unacceptableResponseTypeStillReturnsSafeJsonWith406() throws Exception {
        error(mvc.perform(get("/api/v1/auth/me").cookie(session).accept(MediaType.TEXT_PLAIN)),406,"NOT_ACCEPTABLE");
    }
    @Test void malformedJsonKeepsItsExisting400Contract() throws Exception {
        error(mvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON).content("{")),400,"INVALID_REQUEST");
    }
    @Test void routingChangesDoNotBypassAuthenticationOrCsrf() throws Exception {
        mvc.perform(get("/api/v1/not-a-route")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/v1/auth/logout").cookie(session)).andExpect(status().isForbidden());
    }

    /** 统一响应只提供稳定提示和请求标识，不包含框架异常、堆栈、路径或原始输入。 */
    private ResultActions error(ResultActions result,int statusCode,String code) throws Exception {
        result.andExpect(status().is(statusCode)).andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
            .andExpect(jsonPath("$.code").value(code)).andExpect(jsonPath("$.message").isNotEmpty())
            .andExpect(jsonPath("$.timestamp").isNotEmpty()).andExpect(jsonPath("$.requestId").isNotEmpty());
        assertThat(result.andReturn().getResponse().getContentAsString()).doesNotContain("Exception","stackTrace","com.runshang","private-internal-path","secret-input");
        return result;
    }
}
