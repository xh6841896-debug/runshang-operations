package com.runshang.ops;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.project.files.FileSafety;
import com.runshang.ops.project.files.PrivateObjectStore;
import jakarta.servlet.http.Cookie;
import java.io.ByteArrayInputStream;
import java.time.Instant;
import java.util.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.web.multipart.MultipartFile;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.DockerImageName;

/** 简化表单仍通过真实登录、CSRF 和 PostgreSQL 验证；仅隔离外部扫描与对象存储传输。 */
@SpringBootTest(properties={"app.bootstrap-admin.enabled=false"})
@AutoConfigureMockMvc
@org.springframework.test.annotation.DirtiesContext(classMode=org.springframework.test.annotation.DirtiesContext.ClassMode.AFTER_CLASS)
@Testcontainers(disabledWithoutDocker=true)
class ActivityUsabilityIntegrationTest {
    // 默认使用加固镜像；显式本机镜像覆盖只证明功能兼容，不能替代正式镜像安全审计。
    @Container static final PostgreSQLContainer<?> POSTGRES=new PostgreSQLContainer<>(DockerImageName.parse(System.getProperty("runshang.test.postgres-image","runshang/postgres:17.11-hardened-20261002")).asCompatibleSubstituteFor("postgres")).withInitScript("sql/project_runtime_defaults.sql");
    @Container static final GenericContainer<?> REDIS=new GenericContainer<>(DockerImageName.parse(System.getProperty("runshang.test.redis-image","runshang/redis:8.10.2-hardened-20261003"))).withExposedPorts(6379);
    @DynamicPropertySource static void properties(DynamicPropertyRegistry r) {
        r.add("spring.datasource.url",POSTGRES::getJdbcUrl); r.add("spring.datasource.username",POSTGRES::getUsername); r.add("spring.datasource.password",POSTGRES::getPassword);
        r.add("spring.flyway.user",POSTGRES::getUsername); r.add("spring.flyway.password",POSTGRES::getPassword);
        r.add("spring.data.redis.host",REDIS::getHost); r.add("spring.data.redis.port",()->REDIS.getMappedPort(6379)); r.add("spring.data.redis.password",()->"");
        r.add("app.security.mfa.encryption-key",()->Base64.getEncoder().encodeToString(new byte[32]));
    }
    @Autowired MockMvc mvc; @Autowired JdbcTemplate jdbc; @Autowired ObjectMapper mapper;
    @Autowired PasswordEncoder passwords; @Autowired org.springframework.data.redis.core.StringRedisTemplate redis;
    @MockitoBean FileSafety safety; @MockitoBean PrivateObjectStore store;
    UUID employee,project; Cookie session,csrf; String token;
    @BeforeEach void setup() throws Exception {
        UUID department=UUID.randomUUID(); employee=UUID.randomUUID(); String username="activity-"+employee;
        jdbc.update("INSERT INTO iam_department(id,code,name) VALUES (?,?,'活动测试部门')",department,"D-"+department);
        jdbc.update("INSERT INTO iam_employee(id,department_id,username,display_name,password_hash) VALUES (?,?,?,'活动测试管理员',?)",employee,department,username,passwords.encode("Activity-test-2026"));
        jdbc.update("INSERT INTO iam_employee_role(employee_id,role_id) SELECT ?,id FROM iam_role WHERE code='SYSTEM_ADMIN'",employee);
        var login=mvc.perform(SlideFixture.login(mvc,Map.of("username",username,"password","Activity-test-2026"),redis)).andExpect(status().isOk()).andReturn(); session=login.getResponse().getCookie("RUNSHANG_SESSION");
        var csrfResult=mvc.perform(get("/api/v1/auth/csrf").cookie(session)).andExpect(status().isOk()).andReturn(); csrf=csrfResult.getResponse().getCookie("XSRF-TOKEN"); token=mapper.readTree(csrfResult.getResponse().getContentAsString()).path("data").path("token").asText();
        UUID type=id(send(post("/api/v1/admin/project-templates/types"),Map.of("name","活动测试类型","description","","status","ACTIVE","sortOrder",0,"modules",List.of("activities","roster","attendance"))));
        project=id(send(post("/api/v1/projects"),Map.of("typeId",type,"details",Map.of("name","活动流程测试"))));
        send(post(root()+"/transition"),Map.of("revision",revision(),"action","SUBMIT","confirmerId",employee)).andExpect(status().isOk());
        send(post(root()+"/transition"),Map.of("revision",revision(),"action","CONFIRM")).andExpect(status().isOk());
        when(safety.available()).thenReturn(true);
        when(safety.prepare(any())).thenAnswer(call -> { MultipartFile file=call.getArgument(0); return new FileSafety.CleanFile(file.getOriginalFilename(),file.getContentType(),file.getBytes()); });
    }
    /** 跨字段日期规则返回准确字段，不把组合提示全部压到长表单顶部。 */
    @Test void invalidActivityDatesPointToTheResponsibleField() throws Exception {
        var invalidEnd=activityBody(); invalidEnd.put("endsAt",invalidEnd.get("startsAt"));
        send(post(root()+"/activities"),invalidEnd).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.data.endsAt").value("结束时间须晚于开始时间"))
                .andExpect(jsonPath("$.data.rosterDeadline").doesNotExist());
        var invalidDeadline=activityBody(); invalidDeadline.put("rosterDeadline",invalidDeadline.get("endsAt"));
        send(post(root()+"/activities"),invalidDeadline).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.data.rosterDeadline").value("名单截止不能晚于活动开始"))
                .andExpect(jsonPath("$.data.endsAt").doesNotExist());
    }
    @Test void minimalActivityAcceptsOptionalFieldsAndUnlimitedFormalRoster() throws Exception {
        UUID activity=activity(Map.of());
        var row=jdbc.queryForMap("SELECT * FROM project_activity WHERE id=?",activity);
        assertThat(row.get("capacity")).isNull(); assertThat(row.get("delivery_mode")).isEqualTo("OFFLINE");
        UUID first=person(activity,"张三"),second=person(activity,"李四"); formal(activity,first).andExpect(status().isOk()); formal(activity,second).andExpect(status().isOk());
        var smaller=activityBody(); smaller.put("capacity",1);
        send(put(root()+"/activities/"+activity),smaller).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("CAPACITY_TOO_SMALL"));
        send(post(root()+"/activities/"+activity+"/state"),Map.of("revision",0,"status","COMPLETED")).andExpect(status().isOk());
    }
    @Test void explicitLimitsStillApplyAndCanBeChangedToUnlimited() throws Exception {
        UUID activity=activity(Map.of("capacity",1)); UUID first=person(activity,"张三"),second=person(activity,"李四");
        formal(activity,first).andExpect(status().isOk()); formal(activity,second).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("ROSTER_FULL"));
        send(put(root()+"/activities/"+activity),activityBody()).andExpect(status().isOk()); formal(activity,second).andExpect(status().isOk());
        UUID closedSlots=activity(Map.of("capacity",0)); formal(closedSlots,person(closedSlots,"零容量人员")).andExpect(status().isBadRequest());
    }
    @Test void customBusinessTypeAndLegacyOnlineModeKeepHttpsBoundary() throws Exception {
        UUID activity=activity(Map.of("kind","客户研讨会","deliveryMode","HYBRID","meetingUrl","https://meeting.example.com/room"));
        assertThat(jdbc.queryForMap("SELECT kind,delivery_mode FROM project_activity WHERE id=?",activity)).containsEntry("kind","客户研讨会").containsEntry("delivery_mode","HYBRID");
        UUID legacy=activity(Map.of("kind","ONLINE")); assertThat(jdbc.queryForObject("SELECT delivery_mode FROM project_activity WHERE id=?",String.class,legacy)).isEqualTo("ONLINE");
        var unsafe=activityBody(); unsafe.put("meetingUrl","http://meeting.example.com");
        send(post(root()+"/activities"),unsafe).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("MEETING_URL"));
        send(post(root()+"/activities/"+activity+"/agenda"),Map.of("name","交流议程","kind","COURSE","sortOrder",0,"startsAt",Instant.now().plusSeconds(3700).toString(),"endsAt",Instant.now().plusSeconds(4000).toString(),"revision",0)).andExpect(status().isOk());
    }
    @Test void rosterArchiveUsesExactFilterAndCreatesScannedFinalPrivateVersion() throws Exception {
        UUID activity=activity(Map.of()); person(activity,"=1+1"); person(activity,"其他人员");
        JsonNode result=data(send(post(root()+"/generated-materials"),archive(activity,"ROSTER",null,"=1+1")));
        UUID material=UUID.fromString(result.path("materialId").asText()),version=UUID.fromString(result.path("versionId").asText());
        assertThat(jdbc.queryForMap("SELECT status,final_version_id,activity_id FROM project_material WHERE id=?",material)).containsEntry("status","COMPLETED").containsEntry("final_version_id",version).containsEntry("activity_id",activity);
        var bytes=org.mockito.ArgumentCaptor.forClass(byte[].class); verify(store).put(eq("materials/"+project+"/"+version),bytes.capture(),eq("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")); verify(safety).prepare(any());
        try(var workbook=new XSSFWorkbook(new ByteArrayInputStream(bytes.getValue()))) {
            assertThat(workbook.getSheetAt(0).getLastRowNum()).isEqualTo(1);
            var cell=workbook.getSheetAt(0).getRow(1).getCell(0); assertThat(cell.getStringCellValue()).isEqualTo("=1+1"); assertThat(cell.getCellType()).isEqualTo(org.apache.poi.ss.usermodel.CellType.STRING);
        }
        assertThat(result.toString()).doesNotContain("object_key","materials/","https://");
    }
    @Test void completedActivityAttendanceCanArchiveIntoExistingMaterial() throws Exception {
        UUID activity=activity(Map.of()); UUID attendee=person(activity,"签到人员"); formal(activity,attendee).andExpect(status().isOk());
        UUID node=id(send(post(root()+"/activities/"+activity+"/attendance"),Map.of("name","入场","occursAt",Instant.now().toString())));
        send(post(root()+"/activities/"+activity+"/attendance/"+node),Map.of("rosterIds",List.of(attendee),"status","PRESENT","confirmed",true)).andExpect(status().isOk());
        UUID category=jdbc.queryForObject("SELECT id FROM material_category WHERE name='过程记录'",UUID.class);
        UUID material=id(send(post(root()+"/materials"),Map.of("name","培训签到表","description","","required",true,"categoryId",category,"directoryName","活动材料","revision",0)));
        send(post(root()+"/activities/"+activity+"/state"),Map.of("revision",0,"status","COMPLETED")).andExpect(status().isOk());
        var input=archive(activity,"ATTENDANCE",node,"签到"); input.put("materialId",material); input.put("revision",0);
        assertThat(data(send(post(root()+"/generated-materials"),input)).path("materialId").asText()).isEqualTo(material.toString());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM material_file_version WHERE material_id=?",Long.class,material)).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT status FROM project_material WHERE id=?",String.class,material)).isEqualTo("COMPLETED");
        send(post(root()+"/generated-materials"),input).andExpect(status().isConflict());
    }
    @Test void scanFailureNeverCreatesMaterialOrPrivateObject() throws Exception {
        UUID activity=activity(Map.of()); doThrow(new ApiException("SCAN_UNAVAILABLE","扫描不可用",HttpStatus.SERVICE_UNAVAILABLE)).when(safety).prepare(any());
        long before=jdbc.queryForObject("SELECT count(*) FROM project_material WHERE project_id=?",Long.class,project);
        send(post(root()+"/generated-materials"),archive(activity,"ROSTER",null,"")).andExpect(status().isServiceUnavailable());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM project_material WHERE project_id=?",Long.class,project)).isEqualTo(before); verifyNoInteractions(store);
    }
    @Test void revokedAccessDuringScanCannotPublishDatabaseReference() throws Exception {
        UUID activity=activity(Map.of());
        doAnswer(call -> { MultipartFile file=call.getArgument(0); jdbc.update("UPDATE iam_employee SET security_version=security_version+1 WHERE id=?",employee); return new FileSafety.CleanFile(file.getOriginalFilename(),file.getContentType(),file.getBytes()); }).when(safety).prepare(any());
        send(post(root()+"/generated-materials"),archive(activity,"ROSTER",null,"")).andExpect(status().isUnauthorized());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM material_file_version WHERE project_id=?",Long.class,project)).isZero();
        verifyNoInteractions(store);
    }
    /** 签到固定只含正式名单，同时与当前状态筛选取交集，不得把待核验筛选静默换成正式人员。 */
    @Test void attendanceArchiveIntersectsStatusFilterWithFormalRoster() throws Exception {
        UUID activity=activity(Map.of()); UUID attendee=person(activity,"正式人员"); formal(activity,attendee).andExpect(status().isOk()); person(activity,"待核验人员");
        UUID node=id(send(post(root()+"/activities/"+activity+"/attendance"),Map.of("name","入场","occursAt",Instant.now().toString())));
        var input=archive(activity,"ATTENDANCE",node,""); input.put("status","PENDING");
        send(post(root()+"/generated-materials"),input).andExpect(status().isOk());
        var bytes=org.mockito.ArgumentCaptor.forClass(byte[].class); verify(store).put(anyString(),bytes.capture(),anyString());
        try(var workbook=new XSSFWorkbook(new ByteArrayInputStream(bytes.getValue()))) { assertThat(workbook.getSheetAt(0).getLastRowNum()).isZero(); }
    }
    @Test void foreignNodeAndClosedProjectCannotReachScanner() throws Exception {
        UUID activity=activity(Map.of()); clearInvocations(safety,store);
        send(post(root()+"/generated-materials"),archive(activity,"ATTENDANCE",UUID.randomUUID(),"")).andExpect(status().isBadRequest());
        jdbc.update("UPDATE project_record SET status='CLOSED' WHERE id=?",project);
        send(post(root()+"/generated-materials"),archive(activity,"ROSTER",null,"")).andExpect(status().isBadRequest());
        verify(safety,never()).prepare(any()); verifyNoInteractions(store);
    }
    String root() { return "/api/v1/projects/"+project; }
    long revision() { return jdbc.queryForObject("SELECT revision FROM project_record WHERE id=?",Long.class,project); }
    Map<String,Object> activityBody() { return new HashMap<>(Map.of("name","活动简化测试","startsAt",Instant.now().plusSeconds(3600).toString(),"endsAt",Instant.now().plusSeconds(7200).toString(),"revision",0)); }
    UUID activity(Map<String,Object> extra) throws Exception { var input=activityBody(); input.putAll(extra); return id(send(post(root()+"/activities"),input)); }
    UUID person(UUID activity,String name) throws Exception { return id(send(post(root()+"/activities/"+activity+"/roster"),Map.of("name",name,"phone","","enterpriseName","","position","","source","","revision",0))); }
    ResultActions formal(UUID activity,UUID person) throws Exception { return send(post(root()+"/activities/"+activity+"/roster/"+person+"/state"),Map.of("status","FORMAL","revision",0)); }
    Map<String,Object> archive(UUID activity,String kind,UUID node,String search) { var input=new HashMap<String,Object>(Map.of("kind",kind,"activityId",activity,"name","归档报表","search",search,"status","")); if(node!=null) input.put("subjectId",node); return input; }
    ResultActions send(MockHttpServletRequestBuilder request,Object body) throws Exception { return mvc.perform(request.cookie(session,csrf).header("X-XSRF-TOKEN",token).contentType("application/json").content(mapper.writeValueAsString(body))); }
    JsonNode data(ResultActions result) throws Exception { return mapper.readTree(result.andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).path("data"); }
    UUID id(ResultActions result) throws Exception { return UUID.fromString(data(result).asText()); }
}
