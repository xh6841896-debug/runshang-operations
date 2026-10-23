package com.runshang.ops;

import static org.assertj.core.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.runshang.ops.project.files.PrivateObjectStore;
import jakarta.servlet.http.Cookie;
import java.util.*;
import java.util.concurrent.*;
import java.util.stream.IntStream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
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

/** 使用隔离的真实数据库与员工会话，核对线上新版的发布、活动副本、账号模板和双屏协议。 */
@SpringBootTest(properties={"app.security.mfa.enforcement-enabled=true","app.bootstrap-admin.enabled=false"})
@AutoConfigureMockMvc
@org.springframework.test.annotation.DirtiesContext(classMode=org.springframework.test.annotation.DirtiesContext.ClassMode.AFTER_CLASS)
@Testcontainers(disabledWithoutDocker=true)
class OnlineVersionIntegrationTest {
    // 默认使用发布加固镜像；显式覆盖仅用于本机功能回归，不能作为生产镜像安全验收。
    @Container static final PostgreSQLContainer<?> POSTGRES=new PostgreSQLContainer<>(DockerImageName.parse(System.getProperty("runshang.test.postgres-image","runshang/postgres:17.11-hardened-20261002")).asCompatibleSubstituteFor("postgres"))
        .withInitScript("sql/project_runtime_defaults.sql").withStartupTimeout(java.time.Duration.ofMinutes(3));
    @Container static final GenericContainer<?> REDIS=new GenericContainer<>(DockerImageName.parse(System.getProperty("runshang.test.redis-image","runshang/redis:8.10.2-hardened-20261003"))).withExposedPorts(6379);
    @DynamicPropertySource static void properties(DynamicPropertyRegistry r) {
        r.add("spring.datasource.url",POSTGRES::getJdbcUrl); r.add("spring.datasource.username",POSTGRES::getUsername); r.add("spring.datasource.password",POSTGRES::getPassword);
        r.add("spring.flyway.user",POSTGRES::getUsername); r.add("spring.flyway.password",POSTGRES::getPassword);
        r.add("spring.data.redis.host",REDIS::getHost); r.add("spring.data.redis.port",()->REDIS.getMappedPort(6379)); r.add("spring.data.redis.password",()->"");
        r.add("app.security.mfa.encryption-key",()->Base64.getEncoder().encodeToString(new byte[32]));
    }
    @Autowired MockMvc mvc; @Autowired JdbcTemplate jdbc; @Autowired ObjectMapper mapper;
    @Autowired PasswordEncoder passwords; @Autowired StringRedisTemplate redis;
    @org.springframework.test.context.bean.override.mockito.MockitoBean PrivateObjectStore objects;
    @org.springframework.test.context.bean.override.mockito.MockitoSpyBean com.runshang.ops.project.files.FileSafety safety;
    UUID department; User owner;
    @BeforeEach void setup() throws Exception { department=department(); owner=user("SYSTEM_ADMIN",department); }

    @Test void registrationDraftDoesNotChangePublishedPageAndStaleWritesConflict() throws Exception {
        UUID[] ids=projectActivity(); String url="/api/v1/projects/"+ids[0]+"/activities/"+ids[1]+"/registration-page";
        var definition=data(getAs(url,owner)).path("draft").deepCopy();
        ((com.fasterxml.jackson.databind.node.ObjectNode)definition).put("title","第一次发布");
        write(put(url),Map.of("revision",0,"definition",definition),owner).andExpect(status().isOk());
        long revision=data(getAs(url,owner)).path("revision").asLong();
        write(post(url+"/publish"),Map.of("revision",revision),owner).andExpect(status().isOk()).andExpect(jsonPath("$.data.publishedVersion").value(1));
        revision=data(getAs(url,owner)).path("revision").asLong();
        ((com.fasterxml.jackson.databind.node.ObjectNode)definition).put("title","尚未发布的草稿");
        write(put(url),Map.of("revision",revision,"definition",definition),owner).andExpect(status().isOk());
        write(put(url),Map.of("revision",revision,"definition",definition),owner).andExpect(status().isConflict());
        assertThat(jdbc.queryForObject("SELECT definition->>'title' FROM activity_registration_page_version WHERE activity_id=? AND version=1",String.class,ids[1])).isEqualTo("第一次发布");
        User outside=user("PROJECT_MEMBER",department());
        getAs(url,outside).andExpect(status().isNotFound());
    }
    @Test void activityVenueSnapshotIsIndependentFromFutureSharedLayoutChanges() throws Exception {
        UUID[] ids=projectActivity(); UUID venue=UUID.randomUUID();
        jdbc.update("INSERT INTO business_resource(id,kind,name,profile,status) VALUES (?,'VENUE','新版场地','{}','ACTIVE')",venue);
        String base="/api/v1/resources/"+venue+"/layout", activity="/api/v1/projects/"+ids[0]+"/activities/"+ids[1]+"/venue-layout";
        var doc=data(getAs(base,owner)).path("document").deepCopy();
        write(put(base),Map.of("revision",0,"document",doc),owner).andExpect(status().isOk());
        write(put(activity),Map.of("revision",0,"venueId",venue,"document",doc),owner).andExpect(status().isOk()).andExpect(jsonPath("$.data.activitySnapshot").value(true));
        long revision=data(getAs(base,owner)).path("revision").asLong();
        ((com.fasterxml.jackson.databind.node.ObjectNode)doc.path("room")).put("width",20);
        write(put(base),Map.of("revision",revision,"document",doc),owner).andExpect(status().isOk());
        getAs(activity,owner).andExpect(jsonPath("$.data.document.room.width").value(12));
        getAs(base,owner).andExpect(jsonPath("$.data.document.room.width").value(20));
    }
    @Test void spreadsheetPreferencesAreAccountIsolatedAndPlaybackReportsFollowSavedLayouts() throws Exception {
        String sheet="/api/v1/spreadsheet-layouts/ROSTER";
        var configuration=data(getAs(sheet,owner)).path("configuration").deepCopy();
        ((com.fasterxml.jackson.databind.node.ObjectNode)configuration).put("rowHeight",40);
        write(put(sheet),Map.of("revision",0,"configuration",configuration),owner).andExpect(status().isOk());
        User other=user("PROJECT_MEMBER",department);
        getAs(sheet,other).andExpect(jsonPath("$.data.configuration.rowHeight").value(30));
        getAs(sheet,owner).andExpect(jsonPath("$.data.configuration.rowHeight").value(40));
        UUID race=create(); String url="/api/v1/races/"+race;
        var left=Map.of("width",1920,"height",1080,"fit","CONTAIN","zoom",100,"offsetX",0,"offsetY",0);
        var right=Map.of("width",1280,"height",1152,"fit","COVER","zoom",110,"offsetX",2,"offsetY",-2);
        write(put(url+"/layouts"),Map.of("revision",0,"left",left,"right",right),owner).andExpect(status().isOk()).andExpect(jsonPath("$.data.state.rightLayout.zoom").value(110));
        long revision=data(getAs(url,owner)).path("revision").asLong();
        write(post(url+"/playback"),Map.of("receivedRevision",revision,"appliedRevision",revision,"state","READY","visible",true,"fullscreen",true,"screen","both"),owner).andExpect(status().isOk());
        getAs(url+"/playback",owner).andExpect(header().string("Cache-Control","no-store")).andExpect(jsonPath("$.data.players[0].playback.state").value("READY"));
        getAs(url+"/playback",other).andExpect(status().isForbidden());
    }
    /** 只在隔离测试库建立活动；新版编辑器必须同时满足活动和名单模块开关。 */
    UUID[] projectActivity() {
        UUID type=UUID.randomUUID(), project=UUID.randomUUID(), activity=UUID.randomUUID();
        jdbc.update("INSERT INTO project_type(id,code,name,status) VALUES (?,?,?,'ACTIVE')",type,"ONLINE_"+type,"线上版本回归");
        jdbc.update("INSERT INTO project_record(id,type_id,template_snapshot,name,status,department_id,manager_id,created_by) VALUES (?,?,'{\"source\":\"TYPE\",\"definition\":{\"modules\":[\"activities\",\"roster\"]}}','新版项目','ACTIVE',?,?,?)",project,type,department,owner.id(),owner.id());
        jdbc.update("INSERT INTO project_activity(id,project_id,name,kind,starts_at,ends_at,region,capacity) VALUES (?,?,'新版活动','TRAINING',now()+interval '1 day',now()+interval '2 days','测试地区',50)",activity,project);
        return new UUID[]{project,activity};
    }
    UUID department() { UUID id=UUID.randomUUID(); jdbc.update("INSERT INTO iam_department(id,code,name) VALUES (?,?,?)",id,"R-"+id,"赛事测试部门"); return id; }
    User user(String role,UUID dept) throws Exception {
        UUID id=UUID.randomUUID(); String username="race-"+id, password="Race-test-password-2026";
        jdbc.update("INSERT INTO iam_employee(id,department_id,username,display_name,password_hash) VALUES (?,?,?,?,?)",id,dept,username,"赛事测试员工",passwords.encode(password));
        jdbc.update("INSERT INTO iam_employee_role(employee_id,role_id) SELECT ?,id FROM iam_role WHERE code=?",id,role);
        return signIn(id);
    }
    // 对同一员工重新执行正式登录，获得互不共享 Cookie 的第二浏览器会话。
    User signIn(UUID id) throws Exception {
        String username="race-"+id, password="Race-test-password-2026";
        var login=mvc.perform(SlideFixture.login(mvc,new HashMap<>(Map.of("username",username,"password",password)),redis)).andExpect(status().isOk()).andReturn();
        Cookie session=login.getResponse().getCookie("RUNSHANG_SESSION"); var csrf=mvc.perform(get("/api/v1/auth/csrf").cookie(session)).andExpect(status().isOk()).andReturn();
        return new User(id,session,csrf.getResponse().getCookie("XSRF-TOKEN"),mapper.readTree(csrf.getResponse().getContentAsString()).path("data").path("token").asText());
    }
    Map<String,Object> input(UUID project) { var body=new HashMap<String,Object>(Map.of("name","独立比赛","teams",IntStream.rangeClosed(1,10).mapToObj(n->"队伍"+n).toList(),"revision",0)); body.put("projectId",project); return body; }
    Map<String,Object> command(long revision,int delta) { return Map.of("commandId",UUID.randomUUID(),"revision",revision,"action","SCORE","teamNo",1,"delta",delta,"reason","人工计分复核"); }
    UUID create() throws Exception { return UUID.fromString(data(write(post("/api/v1/races"),input(null),owner)).asText()); }
    ResultActions upload(String url,String screen,long revision) throws Exception { return mvc.perform(multipart(url+"/backgrounds/"+screen).file(new org.springframework.mock.web.MockMultipartFile("file","背景.png","image/png",new byte[]{1})).param("revision",String.valueOf(revision)).cookie(owner.session(),owner.csrf()).header("X-XSRF-TOKEN",owner.token())); }
    ResultActions getAs(String url,User user) throws Exception { return mvc.perform(get(url).cookie(user.session())); }
    ResultActions write(MockHttpServletRequestBuilder request,Object body,User user) throws Exception { return mvc.perform(request.cookie(user.session(),user.csrf()).header("X-XSRF-TOKEN",user.token()).contentType("application/json").content(mapper.writeValueAsString(body))); }
    JsonNode data(ResultActions result) throws Exception { return mapper.readTree(result.andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).path("data"); }
    record User(UUID id,Cookie session,Cookie csrf,String token) {}
}
