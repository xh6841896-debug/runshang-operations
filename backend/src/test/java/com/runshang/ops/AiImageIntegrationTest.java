package com.runshang.ops;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.runshang.ops.project.files.FileSafety;
import jakarta.servlet.http.Cookie;
import java.util.Base64;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.DockerImageName;

/** 真实 PostgreSQL 和 Redis 会话验证独立身份边界、单卡领取和任务归属。 */
@SpringBootTest(properties={"app.bootstrap-admin.enabled=false","app.security.mfa.enforcement-enabled=true"})
@AutoConfigureMockMvc
@Testcontainers
class AiImageIntegrationTest {
    private static final String TOKEN = "fixture-ai-worker-token-00000000000000000000";
    private static final String EMPLOYEE = "/api/v1/ai-images/jobs";
    private static final String WORKER = "/api/v1/ai-worker";
    @Container static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>(
        DockerImageName.parse(System.getProperty("runshang.test.postgres-image","runshang/postgres:17.11-hardened-20261002"))
            .asCompatibleSubstituteFor("postgres"));
    @Container static final GenericContainer<?> REDIS = new GenericContainer<>(
        DockerImageName.parse(System.getProperty("runshang.test.redis-image","runshang/redis:8.10.2-hardened-20261003")))
            .withExposedPorts(6379);

    @DynamicPropertySource static void properties(DynamicPropertyRegistry r) {
        r.add("spring.datasource.url",POSTGRES::getJdbcUrl);
        r.add("spring.datasource.username",POSTGRES::getUsername);
        r.add("spring.datasource.password",POSTGRES::getPassword);
        r.add("spring.flyway.user",POSTGRES::getUsername);
        r.add("spring.flyway.password",POSTGRES::getPassword);
        r.add("spring.data.redis.host",REDIS::getHost);
        r.add("spring.data.redis.port",()->REDIS.getMappedPort(6379));
        r.add("spring.data.redis.password",()->"");
        r.add("app.security.mfa.encryption-key",()->Base64.getEncoder().encodeToString(new byte[32]));
        r.add("APP_AI_IMAGE_WORKER_TOKEN",()->TOKEN);
    }

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate db;
    @Autowired ObjectMapper mapper;
    @Autowired PasswordEncoder passwords;
    @Autowired StringRedisTemplate redis;
    @MockitoBean FileSafety files;

    @Test void employeeAndWorkerCredentialsAreSeparatedAndQueueIsSerial() throws Exception {
        when(files.available()).thenReturn(true);
        var owner = signIn();
        var other = signIn();
        mvc.perform(get(EMPLOYEE).header("X-AI-Worker-Token",TOKEN)).andExpect(status().isUnauthorized());
        mvc.perform(post(WORKER+"/claim").cookie(owner.session())).andExpect(status().isForbidden());
        mvc.perform(multipart(EMPLOYEE).param("kind","GENERATE").param("prompt","主视觉").cookie(owner.session()))
            .andExpect(status().isForbidden());
        var created=mvc.perform(multipart(EMPLOYEE).param("kind","GENERATE").param("prompt","主视觉")
                .cookie(owner.session(),owner.csrf()).header("X-XSRF-TOKEN",owner.csrfToken()))
            .andExpect(status().isAccepted()).andReturn();
        String id=mapper.readTree(created.getResponse().getContentAsString()).path("data").asText();
        assertThat(id).matches("[a-f0-9-]{36}");
        mvc.perform(get(EMPLOYEE).cookie(owner.session())).andExpect(jsonPath("$.data[0].id").value(id));
        mvc.perform(get(EMPLOYEE).cookie(other.session())).andExpect(jsonPath("$.data").isEmpty());
        mvc.perform(get(EMPLOYEE+"/"+id+"/image").cookie(other.session())).andExpect(status().isNotFound());
        var claimed=mvc.perform(post(WORKER+"/claim").header("X-AI-Worker-Token",TOKEN))
            .andExpect(status().isOk()).andExpect(jsonPath("$.id").value(id)).andReturn();
        String lease=mapper.readTree(claimed.getResponse().getContentAsString()).path("lease").asText();
        mvc.perform(post(WORKER+"/claim").header("X-AI-Worker-Token",TOKEN)).andExpect(status().isNoContent());
        mvc.perform(post(WORKER+"/"+id+"/failed").header("X-AI-Worker-Token",TOKEN)
                .header("X-AI-Job-Lease",UUID.randomUUID())).andExpect(status().isNotFound());
        mvc.perform(post(WORKER+"/"+id+"/failed").header("X-AI-Worker-Token",TOKEN)
                .header("X-AI-Job-Lease",lease)).andExpect(status().isNoContent());
        mvc.perform(get(EMPLOYEE).cookie(owner.session())).andExpect(jsonPath("$.data[0].status").value("FAILED"));
    }

    /** 在临时数据库建立普通成员，通过现有登录夹具取得正式会话和 CSRF。 */
    private Employee signIn() throws Exception {
        UUID department=UUID.randomUUID(), id=UUID.randomUUID();
        String name="ai-fixture-"+id, password="Ai-image-fixture-2026";
        db.update("INSERT INTO iam_department(id,code,name) VALUES (?,?,?)",department,department.toString(),"图片工具测试部门");
        db.update("INSERT INTO iam_employee(id,department_id,username,display_name,password_hash) VALUES (?,?,?,?,?)",
            id,department,name,"图片工具测试员工",passwords.encode(password));
        db.update("INSERT INTO iam_employee_role(employee_id,role_id) SELECT ?,id FROM iam_role WHERE code='PROJECT_MEMBER'",id);
        var login=mvc.perform(SlideFixture.login(mvc,new HashMap<>(Map.of("username",name,"password",password)),redis))
            .andExpect(status().isOk()).andReturn();
        Cookie session=login.getResponse().getCookie("RUNSHANG_SESSION");
        var csrf=mvc.perform(get("/api/v1/auth/csrf").cookie(session)).andExpect(status().isOk()).andReturn();
        return new Employee(session,csrf.getResponse().getCookie("XSRF-TOKEN"),
            mapper.readTree(csrf.getResponse().getContentAsString()).path("data").path("token").asText());
    }

    private record Employee(Cookie session, Cookie csrf, String csrfToken) {}
}
