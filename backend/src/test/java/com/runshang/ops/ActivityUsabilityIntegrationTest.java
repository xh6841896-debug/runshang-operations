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
@SpringBootTest(properties={"app.bootstrap-admin.enabled=false","app.registration.public-base-url=https://survey.example.test/hwpx"})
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
    /** 活动完成后可扫码匿名作答；重试不重复入库，内部统计和 Excel 能读取同一结果，停收与结项即时生效。 */
    @Test void publicSurveySupportsAnonymousCollectionResultsAndExport() throws Exception {
        send(put(root()+"/modules"),Map.of("modules",List.of("activities","roster","attendance","evaluation"),"revision",revision())).andExpect(status().isOk());
        UUID activity=activity(Map.of());jdbc.update("UPDATE project_activity SET status='COMPLETED' WHERE id=?",activity);
        var questions=List.of(Map.of("code","S1","title","总体满意度","type","SCORE","required",true,"options",List.of()),Map.of("code","O1","title","内容是否实用","type","SINGLE","required",true,"options",List.of("实用","一般")),Map.of("code","M1","title","关注的内容","type","MULTI","required",true,"options",List.of("政策","实操")),Map.of("code","T1","title","建议","type","TEXT","required",false,"options",List.of()));
        String surveys=root()+"/activities/"+activity+"/surveys";var surveyBody=new HashMap<String,Object>(Map.of("name","活动满意度调查","targetKind","ACTIVITY","questions",questions,"enabled",true,"revision",0));UUID survey=id(send(post(surveys),surveyBody));String publication=surveys+"/"+survey+"/publication";
        var published=data(send(post(publication),Map.of("enabled",true,"revision",0)));String url=published.path("url").asText(),token=url.substring(url.lastIndexOf('/')+1),path="/api/v1/public/surveys/"+token;
        assertThat(url).startsWith("https://survey.example.test/hwpx/survey/");assertThat(published.path("qr").asText()).startsWith("data:image/svg+xml;base64,");assertThat(published.path("accepting").asBoolean()).isTrue();
        mvc.perform(get(path)).andExpect(status().isOk()).andExpect(header().string("Cache-Control","no-store")).andExpect(jsonPath("$.data.questions.length()").value(4)).andExpect(jsonPath("$.data.projectId").doesNotExist()).andExpect(jsonPath("$.data.results").doesNotExist());
        UUID submission=UUID.randomUUID();var body=Map.of("submissionId",submission,"revision",1,"answers",Map.of("S1",5,"O1","实用","M1",List.of("政策","实操"),"T1","安排清晰"));
        mvc.perform(post(path).contentType("application/json").content(mapper.writeValueAsString(body))).andExpect(status().isForbidden());
        anonymous(post(path),body).andExpect(status().isOk()).andExpect(jsonPath("$.data.submitted").value(true));anonymous(post(path),body).andExpect(status().isOk());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM evaluation_response WHERE survey_id=?",Long.class,survey)).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT actor_id FROM evaluation_response WHERE survey_id=?",UUID.class,survey)).isNull();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM business_audit_log WHERE project_id=? AND action='PUBLIC_EVALUATION'",Long.class,project)).isEqualTo(1);
        send(get(surveys+"/"+survey+"/responses"),Map.of()).andExpect(jsonPath("$.data.total").value(1)).andExpect(jsonPath("$.data.scores[0].average").value(5));
        mvc.perform(get(surveys+"/"+survey+"/responses")).andExpect(status().isUnauthorized());mvc.perform(get(path+"/responses")).andExpect(status().isUnauthorized());
        anonymous(post(path),Map.of("submissionId",UUID.randomUUID(),"revision",1,"answers",Map.of("S1",6,"O1","实用","M1",List.of("政策")))).andExpect(status().isBadRequest());
        anonymous(post(path),Map.of("submissionId",UUID.randomUUID(),"revision",1,"answers",Map.of("S1",5,"O1","实用","M1",List.of()))).andExpect(status().isBadRequest());
        var changed=new HashMap<String,Object>(questions.getFirst());changed.put("title","不应改写历史题目");surveyBody.put("revision",1);surveyBody.put("questions",List.of(changed));send(put(surveys+"/"+survey),surveyBody).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("SURVEY_HAS_RESPONSES"));
        byte[] workbook=send(post(root()+"/export?kind=EVALUATION&activityId="+activity+"&subjectId="+survey),Map.of()).andExpect(status().isOk()).andReturn().getResponse().getContentAsByteArray();try(var excel=new XSSFWorkbook(new ByteArrayInputStream(workbook))){assertThat(excel.getSheetAt(0).getLastRowNum()).isEqualTo(1);assertThat(excel.getSheet("问卷题目").getRow(1).getCell(1).getStringCellValue()).isEqualTo("总体满意度");}
        send(post(publication),Map.of("enabled",false,"revision",1)).andExpect(status().isOk());mvc.perform(get(path)).andExpect(status().isNotFound());
        send(post(publication),Map.of("enabled",true,"revision",2)).andExpect(status().isOk()).andExpect(jsonPath("$.data.url").value(url));
        anonymous(post(path),Map.of("submissionId",UUID.randomUUID(),"revision",1,"answers",body.get("answers"))).andExpect(status().isConflict());
        anonymous(post(path),Map.of("large","x".repeat(530000))).andExpect(status().isPayloadTooLarge());
        jdbc.update("UPDATE project_record SET status='CLOSED' WHERE id=?",project);mvc.perform(get(path)).andExpect(status().isNotFound());
    }
    /** 多角色的查看范围不能扩大另一角色的维护、原件读取和批量导出范围。 */
    @Test void viewAllScopeDoesNotWidenOwnedWriteOrFileActions() throws Exception {
        UUID department=jdbc.queryForObject("SELECT department_id FROM iam_employee WHERE id=?",UUID.class,employee);
        UUID type=jdbc.queryForObject("SELECT type_id FROM project_record WHERE id=?",UUID.class,project);
        UUID other=id(send(post("/api/v1/projects"),Map.of("typeId",type,"details",Map.of("name","只读对照项目"))));
        Set<UUID> readIds=new HashSet<>(jdbc.queryForList("SELECT id FROM iam_permission WHERE code='project:read'",UUID.class));
        Set<UUID> writeIds=new HashSet<>(jdbc.queryForList("SELECT id FROM iam_permission WHERE code IN ('project:read','project:manage','project:execute','project:file:read','project:export','project:file:trash')",UUID.class));
        var readRole=new HashMap<String,Object>(Map.of("code","VIEW_"+UUID.randomUUID().toString().replace("-","").toUpperCase(Locale.ROOT),"name","公司只读","description","","importantRole",false,"status","ACTIVE","permissionIds",readIds,"revision",0,"readScope","COMPANY","writeScope","NONE"));
        var writeRole=new HashMap<>(readRole);writeRole.put("code","OWN_"+UUID.randomUUID().toString().replace("-","").toUpperCase(Locale.ROOT));writeRole.put("name","项目负责人");writeRole.put("permissionIds",writeIds);writeRole.put("readScope","PARTICIPATING");writeRole.put("writeScope","RESPONSIBLE");
        UUID read=id(send(post("/api/v1/admin/identity/roles"),readRole)),write=id(send(post("/api/v1/admin/identity/roles"),writeRole));
        String username="scope-"+UUID.randomUUID();UUID user=id(send(post("/api/v1/admin/identity/employees"),Map.of("username",username,"displayName","范围测试员工","departmentId",department,"roleIds",List.of(read,write),"status","ACTIVE","initialPassword","Scope-test-2026","revision",0)));
        jdbc.update("UPDATE iam_employee SET password_change_required=false WHERE id=?",user);
        jdbc.update("INSERT INTO project_membership(project_id,employee_id,responsibility,duties) VALUES (?,?,'MANAGER','范围测试')",project,user);
        send(post("/api/v1/admin/identity/permission-preview"),Map.of("employeeId",user,"departmentId",department,"roleIds",List.of(read,write))).andExpect(status().isOk()).andExpect(jsonPath("$.data.manageableProjects").value(1));
        UUID material=UUID.randomUUID(),file=UUID.randomUUID();
        jdbc.update("INSERT INTO project_material(id,project_id,name) VALUES (?,?,?)",material,other,"只读材料");
        jdbc.update("INSERT INTO material_file_version(id,project_id,material_id,version,object_key,filename,content_type,size_bytes,sha256,description,uploaded_by) VALUES (?,?,?,1,?,'只读.pdf','application/pdf',3,?,'定向夹具',?)",file,other,material,file.toString(),"0".repeat(64),employee);
        loginAs(username,"Scope-test-2026");
        send(get("/api/v1/projects/"+other),Map.of()).andExpect(jsonPath("$.data.canManage").value(false));
        send(get(root()),Map.of()).andExpect(jsonPath("$.data.canManage").value(true));
        send(put("/api/v1/projects/"+other),Map.of("details",Map.of("name","不应修改"),"revision",0)).andExpect(status().isForbidden());
        send(post("/api/v1/projects/"+other+"/materials/"+material+"/files/"+file+"/download"),Map.of()).andExpect(status().isForbidden());
        send(get("/api/v1/files/browse?folder=PROJECT/"+other+"/project/uncategorized"),Map.of()).andExpect(jsonPath("$.data.items[0].canDownload").value(false)).andExpect(jsonPath("$.data.items[0].canManage").value(false));
        send(post("/api/v1/files/archive"),Map.of("folder","PROJECT/"+other,"ids",List.of(),"source","PROJECT")).andExpect(status().isForbidden());
        send(post("/api/v1/files/PROJECT/"+file+"/trash"),Map.of("revision",0)).andExpect(status().isForbidden());
        // 明确指定项目可独立授予管理职责，保存范围只推进一个修订号，并撤销旧会话。
        Cookie oldSession=session;loginAs(jdbc.queryForObject("SELECT username FROM iam_employee WHERE id=?",String.class,employee),"Activity-test-2026");
        long before=jdbc.queryForObject("SELECT revision FROM iam_role WHERE id=?",Long.class,write);
        writeRole.put("revision",before);writeRole.put("readScope","SELECTED");writeRole.put("writeScope","SELECTED");writeRole.put("readProjectIds",List.of(project,other));writeRole.put("writeProjectIds",List.of(other));
        send(post("/api/v1/admin/identity/permission-preview"),Map.of("roleId",write,"role",writeRole)).andExpect(status().isOk()).andExpect(jsonPath("$.data.writeProjects[0].id").value(other.toString()));
        send(put("/api/v1/admin/identity/roles/"+write),writeRole).andExpect(status().isOk());
        assertThat(jdbc.queryForObject("SELECT revision FROM iam_role WHERE id=?",Long.class,write)).isEqualTo(before+1);
        mvc.perform(get(root()).cookie(oldSession)).andExpect(status().isUnauthorized());
        loginAs(username,"Scope-test-2026");send(get(root()),Map.of()).andExpect(jsonPath("$.data.canManage").value(false));
        send(get("/api/v1/projects/"+other),Map.of()).andExpect(jsonPath("$.data.canManage").value(true));

    }
    /** 场次清单先筛选再分页；日期与格式筛选的目录包只包含命中文件。 */
    @Test void materialAndFileQueriesFilterBeforePaging() throws Exception {
        UUID first=activity(Map.of()),second=activity(Map.of());
        jdbc.update("INSERT INTO project_material(project_id,activity_id,name) SELECT ?,?,'目标材料'||n FROM generate_series(1,30) n",project,first);
        jdbc.update("INSERT INTO project_material(project_id,activity_id,name) SELECT ?,?,'其他材料'||n FROM generate_series(1,10) n",project,second);
        send(get(root()+"/materials?activityId="+first),Map.of()).andExpect(jsonPath("$.data.total").value(30)).andExpect(jsonPath("$.data.items.length()").value(25));
        send(get(root()+"/materials?activityId="+first+"&page=1"),Map.of()).andExpect(jsonPath("$.data.total").value(30)).andExpect(jsonPath("$.data.items.length()").value(5));
        UUID material=UUID.randomUUID();jdbc.update("INSERT INTO project_material(id,project_id,name) VALUES (?,?,?)",material,project,"文件筛选");
        for(int index=0;index<3;index++){
            UUID file=UUID.randomUUID();String filename=index==1?"表格.xlsx":index==0?"当天.pdf":"前一天.pdf";
            jdbc.update("INSERT INTO material_file_version(id,project_id,material_id,version,object_key,filename,content_type,size_bytes,sha256,description,uploaded_by,uploaded_at) VALUES (?,?,?,?,?,?,'application/octet-stream',3,?,'定向夹具',?,?::timestamptz)",file,project,material,index+1,file.toString(),filename,"0".repeat(64),employee,index==2?"2026-11-03T15:59:59Z":"2026-11-04T02:00:00Z");
        }
        send(get("/api/v1/files/browse?folder=PROJECT/"+project+"&extension=pdf&uploadedAfter=2026-11-04&uploadedBefore=2026-11-04"),Map.of()).andExpect(jsonPath("$.data.items[0].count").value(1));
        when(store.read(anyString(),anyLong())).thenReturn(new byte[]{1,2,3});
        byte[] archive=send(post("/api/v1/files/archive"),Map.of("folder","PROJECT/"+project,"ids",List.of(),"source","PROJECT","filters",Map.of("extension","pdf","uploadedAfter","2026-11-04","uploadedBefore","2026-11-04"))).andExpect(status().isOk()).andReturn().getResponse().getContentAsByteArray();
        try(var zip=new java.util.zip.ZipInputStream(new ByteArrayInputStream(archive))){assertThat(zip.getNextEntry().getName()).endsWith("/当天.pdf");assertThat(zip.readAllBytes()).containsExactly(1,2,3);assertThat(zip.getNextEntry()).isNull();}
        send(get("/api/v1/files/browse?uploadedAfter=2026-11-05&uploadedBefore=2026-11-04"),Map.of()).andExpect(status().isBadRequest());
    }
    /** 个人常用项和收藏不跨账号返回；部门常用项可共享，但普通成员不能修改。 */
    @Test void commonChoicesAndFavoritesRemainAccountAndDepartmentScoped() throws Exception {
        UUID department=jdbc.queryForObject("SELECT department_id FROM iam_employee WHERE id=?",UUID.class,employee);
        send(post("/api/v1/common-text/agendaKind"),Map.of("value","个人圆桌","department",false)).andExpect(status().isOk());
        send(post("/api/v1/common-text/agendaKind"),Map.of("value","部门圆桌","department",true)).andExpect(status().isOk());
        UUID material=UUID.randomUUID(),file=UUID.randomUUID();jdbc.update("INSERT INTO project_material(id,project_id,name) VALUES (?,?,?)",material,project,"收藏文件");
        jdbc.update("INSERT INTO material_file_version(id,project_id,material_id,version,object_key,filename,content_type,size_bytes,sha256,description,uploaded_by) VALUES (?,?,?,1,?,'收藏.pdf','application/pdf',3,?,'定向夹具',?)",file,project,material,file.toString(),"0".repeat(64),employee);
        send(post("/api/v1/files/favorites"),Map.of("folder","PROJECT/"+project)).andExpect(status().isOk());
        send(get("/api/v1/files/favorites"),Map.of()).andExpect(jsonPath("$.data.length()").value(1));
        UUID member=UUID.randomUUID();String username="preference-"+member;
        jdbc.update("INSERT INTO iam_employee(id,department_id,username,display_name,password_hash) VALUES (?,?,?,'常用项测试成员',?)",member,department,username,passwords.encode("Preference-test-2026"));
        jdbc.update("INSERT INTO iam_employee_role(employee_id,role_id) SELECT ?,id FROM iam_role WHERE code='PROJECT_MEMBER'",member);
        loginAs(username,"Preference-test-2026");
        var choices=data(send(get("/api/v1/common-text/agendaKind"),Map.of()));assertThat(choices.path("items").size()).isEqualTo(1);assertThat(choices.path("items").get(0).path("value").asText()).isEqualTo("部门圆桌");assertThat(choices.path("items").get(0).path("canDelete").asBoolean()).isFalse();
        send(post("/api/v1/common-text/agendaKind"),Map.of("value","不应共享","department",true)).andExpect(status().isBadRequest());
        send(delete("/api/v1/common-text/"+choices.path("items").get(0).path("id").asText()),Map.of()).andExpect(status().isOk());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM common_text_option WHERE department_id=?",Long.class,department)).isEqualTo(1);
        send(get("/api/v1/files/favorites"),Map.of()).andExpect(jsonPath("$.data.length()").value(0));
        send(post("/api/v1/files/favorites"),Map.of("folder","PROJECT/"+project)).andExpect(status().isNotFound());
        // 拆分管理范围后，已指派成员仍能上传本人材料，不能上传他人材料。
        jdbc.update("INSERT INTO project_membership(project_id,employee_id,responsibility,duties) VALUES (?,?,'MEMBER','本人材料')",project,member);
        UUID own=UUID.randomUUID();jdbc.update("INSERT INTO project_material(id,project_id,name,owner_id) VALUES (?,?,?,?)",own,project,"本人负责材料",member);
        send(get(root()+"/materials"),Map.of()).andExpect(jsonPath("$.data.items[?(@.id=='"+own+"')].canUpload").value(org.hamcrest.Matchers.contains(true)))
            .andExpect(jsonPath("$.data.items[?(@.id=='"+material+"')].canUpload").value(org.hamcrest.Matchers.contains(false)));

    }
    /** 自定义模块按项目冻结、按编号关联；议程自定义文字和旧课程预设都可往返。 */
    @Test void customMaterialModulesAndAgendaKindsRemainProjectScoped() throws Exception {
        UUID module=UUID.randomUUID();var custom=Map.of("id",module,"name","宣传资料","description","活动海报和新闻稿");
        UUID type=id(send(post("/api/v1/admin/project-templates/types"),Map.of("name","自定义资料测试","description","","status","ACTIVE","sortOrder",0,"modules",List.of(),"customModules",List.of(custom))));
        UUID target=id(send(post("/api/v1/projects"),Map.of("typeId",type,"details",Map.of("name","自定义资料项目"))));
        String path="/api/v1/projects/"+target;
        send(get(path),Map.of()).andExpect(jsonPath("$.data.customModules[0].name").value("宣传资料"));
        var item=new HashMap<String,Object>(Map.of("name","宣传海报","description","首版","required",false,"directoryName","宣传资料","revision",0,"customModuleId",module));
        UUID material=id(send(post(path+"/materials"),item));
        send(get(path+"/materials?customModuleId="+module),Map.of()).andExpect(jsonPath("$.data.total").value(1)).andExpect(jsonPath("$.data.items[0].id").value(material.toString()));
        item.put("customModuleId",UUID.randomUUID());
        send(post(path+"/materials"),item).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("CUSTOM_MODULE_SCOPE"));
        send(put(path+"/modules"),Map.of("modules",List.of(),"revision",0,"customModules",List.of())).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("MODULE_HAS_DATA"));
        send(put(path+"/modules"),Map.of("modules",List.of(),"revision",0,"customModules",List.of(Map.of("id",module,"name","成果宣传","description","改名保留资料")))).andExpect(status().isOk());
        send(get(path+"/materials?customModuleId="+module),Map.of()).andExpect(jsonPath("$.data.total").value(1));
        mvc.perform(get(path+"/materials?customModuleId="+module)).andExpect(status().isUnauthorized());
        var activityInput=activityBody();UUID activity=id(send(post(root()+"/activities"),activityInput));
        var agenda=new HashMap<String,Object>(Map.of("name","圆桌讨论","kind","圆桌论坛","sortOrder",1,"startsAt",activityInput.get("startsAt"),"endsAt",activityInput.get("endsAt"),"revision",0));
        send(post(root()+"/activities/"+activity+"/agenda"),agenda).andExpect(status().isOk());
        send(get(root()+"/activities/"+activity),Map.of()).andExpect(jsonPath("$.data.agenda[0].kind").value("圆桌论坛"));
        agenda.put("kind","COURSE");agenda.put("sortOrder",2);
        send(post(root()+"/activities/"+activity+"/agenda"),agenda).andExpect(status().isOk());
        send(get(root()+"/activities/"+activity),Map.of()).andExpect(jsonPath("$.data.agenda[1].kind").value("COURSE"));
    }
    /** 自定义列名和省略非必填列仍写入正确业务字段，模板及材料包带可阅读排版。 */
    @Test void configuredSpreadsheetRoundTripsAndArchiveIsReadable() throws Exception {
        String config="/api/v1/spreadsheet-layouts/ROSTER";
        var columns=new ArrayList<Map<String,Object>>();
        var fields=data(send(get(config),Map.of())).path("fields");
        columns.add(Map.of("key","姓名","label","参会姓名","width",32,"enabled",true));
        for(var field:fields)if(!field.asText().equals("姓名"))columns.add(Map.of("key",field.asText(),"label",field.asText(),"width",24,"enabled",false));
        var body=Map.of("revision",0,"configuration",Map.of("rowHeight",36,"headerHeight",42,"columns",columns));
        send(put(config),body).andExpect(status().isOk());
        send(put(config),body).andExpect(status().isConflict());
        UUID activity=activity(Map.of());
        byte[] template=send(post(root()+"/export?kind=ROSTER&template=true&activityId="+activity),Map.of()).andExpect(status().isOk()).andReturn().getResponse().getContentAsByteArray();
        byte[] upload;
        try(var workbook=new XSSFWorkbook(new ByteArrayInputStream(template));var bytes=new java.io.ByteArrayOutputStream()) {
            var sheet=workbook.getSheetAt(0);
            assertThat(sheet.getRow(0).getCell(0).getStringCellValue()).isEqualTo("参会姓名");
            assertThat(sheet.getRow(0).getLastCellNum()).isEqualTo((short)1);
            assertThat(sheet.getRow(0).getHeightInPoints()).isEqualTo(42f);
            assertThat(sheet.getColumnWidth(0)).isEqualTo(32*256);
            sheet.createRow(1).createCell(0).setCellValue("模板报名测试");workbook.write(bytes);upload=bytes.toByteArray();
        }
        var preview=data(mvc.perform(multipart(root()+"/imports").file(new org.springframework.mock.web.MockMultipartFile("file","名单.xlsx","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",upload)).param("kind","ROSTER").param("activityId",activity.toString()).cookie(session,csrf).header("X-XSRF-TOKEN",token)));
        assertThat(preview.path("rows").get(0).path("error").asText()).isEmpty();
        assertThat(preview.path("rows").get(0).path("data").path("参会姓名").asText()).isEqualTo("模板报名测试");
        send(post(root()+"/imports/commit"),Map.of("batchId",preview.path("batchId").asText(),"rows",List.of(2),"duplicatesConfirmed",false,"reason","")).andExpect(status().isOk()).andExpect(jsonPath("$.data[0].success").value(true));
        assertThat(jdbc.queryForObject("SELECT name FROM activity_roster WHERE activity_id=?",String.class,activity)).isEqualTo("模板报名测试");
        byte[] archive=send(post(root()+"/material-archive"),Map.of()).andExpect(status().isOk()).andReturn().getResponse().getContentAsByteArray();
        var entries=new HashSet<String>();
        try(var zip=new java.util.zip.ZipInputStream(new ByteArrayInputStream(archive))) {java.util.zip.ZipEntry entry;while((entry=zip.getNextEntry())!=null){entries.add(entry.getName());if(entry.getName().equals("材料清单.xlsx")){try(var workbook=new XSSFWorkbook(new ByteArrayInputStream(zip.readAllBytes()))){assertThat(workbook.getNumberOfSheets()).isEqualTo(4);assertThat(workbook.getSheetAt(0).getRow(0).getHeightInPoints()).isGreaterThanOrEqualTo(30f);}}}}
        assertThat(entries).contains("材料清单.xlsx","阅读说明.txt","材料清单与统计.json");
        mvc.perform(get(config)).andExpect(status().isUnauthorized());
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
    /** 地区在真实创建、更新入口均必填；拒绝空白时不产生活动或修改现有资料。 */
    @Test void activityRegionIsRequiredForCreateAndEdit() throws Exception {
        for(String region:List.of("", "   ")) {
            var body=activityBody();body.put("region",region);
            send(post(root()+"/activities"),body).andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.data.region").value("请选择地区"));
        }
        var missing=activityBody();missing.remove("region");
        send(post(root()+"/activities"),missing).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.data.region").value("请选择地区"));
        UUID id=activity(Map.of("region","福建省 / 福州市"));
        send(put(root()+"/activities/"+id),missing).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.data.region").value("请选择地区"));
        assertThat(jdbc.queryForObject("SELECT region FROM project_activity WHERE id=?",String.class,id)).isEqualTo("福建省 / 福州市");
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
    /** 一万名虚构员工跨十个导出批次，核对末页、签到与实际工作簿，防止分页丢人或重复。 */
    @Test void largeAttendanceExportMatchesEveryFormalParticipant() throws Exception {
        UUID activity = activity(Map.of());
        jdbc.update("INSERT INTO activity_roster(project_id, activity_id, name, status) SELECT ?, ?, '测试人员' || n, 'FORMAL' FROM generate_series(1,10000) n", project, activity);
        String path = root() + "/activities/" + activity;
        UUID node = id(send(post(path + "/attendance"), Map.of("name", "签到对账", "occursAt", Instant.now().toString())));
        UUID present = jdbc.queryForObject("SELECT id FROM activity_roster WHERE activity_id=? AND name='测试人员1'", UUID.class, activity);
        send(post(path + "/attendance/" + node), Map.of("rosterIds", List.of(present), "status", "PRESENT", "confirmed", true)).andExpect(status().isOk());
        long start = System.nanoTime();
        send(get(path + "/roster?page=399&status=FORMAL"), Map.of()).andExpect(jsonPath("$.data.total").value(10000)).andExpect(jsonPath("$.data.items.length()").value(25));
        long pageMillis = (System.nanoTime() - start) / 1000000;
        var expected = new java.util.HashSet<>(jdbc.queryForList("SELECT id::text FROM activity_roster WHERE activity_id=?", String.class, activity));
        start = System.nanoTime();
        byte[] bytes = send(post(root() + "/export?kind=ATTENDANCE&activityId=" + activity + "&subjectId=" + node), Map.of())
            .andExpect(status().isOk()).andReturn().getResponse().getContentAsByteArray();
        long exportMillis = (System.nanoTime() - start) / 1000000;
        try (var workbook = new XSSFWorkbook(new ByteArrayInputStream(bytes))) {
            var sheet = workbook.getSheet("数据");
            assertThat(sheet.getLastRowNum()).isEqualTo(10000);
            for (int index = 1; index <= sheet.getLastRowNum(); index++) {
                var row = sheet.getRow(index);
                String personId = row.getCell(0).getStringCellValue();
                assertThat(expected.remove(personId)).isTrue();
                assertThat(row.getCell(2).getStringCellValue()).isEqualTo(personId.equals(present.toString()) ? "PRESENT" : "未登记");
            }
            assertThat(expected).isEmpty();
        }
        System.out.printf("AUDIT_10000 page_ms=%d export_ms=%d bytes=%d%n", pageMillis, exportMillis, bytes.length);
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
    /** 发布版约束真实匿名提交，重试保持幂等，字段改名和恢复不会重解释历史答案。 */
    @Test void registrationDesignVersionsProtectSubmittedAnswers() throws Exception {
        UUID activity=activity(Map.of()); String internal=root()+"/activities/"+activity, path=internal+"/registration-page", publicToken="d".repeat(43);
        jdbc.update("INSERT INTO activity_registration_link(project_id,activity_id,token,created_by) VALUES (?,?,?,?)",project,activity,publicToken,employee);
        String external="/api/v1/public/registrations/"+publicToken;
        var definition=(com.fasterxml.jackson.databind.node.ObjectNode)data(send(get(path),Map.of())).path("draft").deepCopy();
        ((com.fasterxml.jackson.databind.node.ArrayNode)definition.path("fields")).add(mapper.valueToTree(Map.of("id","custom_industry1","scope","ENTERPRISE","type","SELECT","label","所属行业","required",true,"placeholder","请选择","options",List.of("制造业","服务业"))));
        send(put(path),Map.of("revision",0,"definition",definition)).andExpect(status().isOk()).andExpect(jsonPath("$.data.revision").value(1));
        mvc.perform(get(external)).andExpect(status().isOk()).andExpect(jsonPath("$.data.design.version").value(0));
        send(post(path+"/publish"),Map.of("revision",1)).andExpect(status().isOk()).andExpect(jsonPath("$.data.publishedVersion").value(1));
        send(put(path),Map.of("revision",1,"definition",definition)).andExpect(status().isConflict());
        var body=new HashMap<String,Object>(Map.of("submissionId",UUID.randomUUID(),"enterpriseName","配置测试企业","participants",List.of(Map.of("name","配置报名人","phone","13800004001","position","")),"consent",true));
        // 使用原编号查验，待确认状态与事务真正提交后的回执必须明确区分。
        var lookup=Map.of("submissionId",body.get("submissionId").toString());
        anonymous(post(external+"/receipt"),lookup).andExpect(status().isOk()).andExpect(jsonPath("$.data").doesNotExist());
        body.put("custom",Map.of("version",1,"data",Map.of("enterprise",Map.of(),"participants",List.of(Map.of()))));
        anonymous(post(external),body).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("REGISTRATION_PAGE_INVALID"));
        body.put("custom",Map.of("version",1,"data",Map.of("enterprise",Map.of("custom_industry1","制造业"),"participants",List.of(Map.of()))));
        anonymous(post(external),body).andExpect(status().isOk()).andExpect(jsonPath("$.data.participants").value(1)).andExpect(jsonPath("$.data.enterprise").doesNotExist());
        anonymous(post(external),body).andExpect(status().isOk());
        anonymous(post(external+"/receipt"),lookup).andExpect(status().isOk()).andExpect(jsonPath("$.data.number").value(lookup.get("submissionId")))
            .andExpect(jsonPath("$.data.participants").value(1)).andExpect(jsonPath("$.data.bindingLinks").isEmpty());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM activity_roster WHERE activity_id=?",Integer.class,activity)).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT page_version FROM activity_registration_submission WHERE activity_id=?",Integer.class,activity)).isEqualTo(1);
        send(get(internal+"/roster"),Map.of()).andExpect(status().isOk()).andExpect(jsonPath("$.data.items[0].registrationData.enterprise.custom_industry1").value("制造业"));
        ((com.fasterxml.jackson.databind.node.ObjectNode)definition.path("fields").get(4)).put("label","企业分类");
        send(put(path),Map.of("revision",2,"definition",definition)).andExpect(status().isOk());
        mvc.perform(get(external)).andExpect(jsonPath("$.data.design.definition.fields[4].label").value("所属行业"));
        send(post(path+"/publish"),Map.of("revision",3)).andExpect(status().isOk());
        // 已成功提交的原编号可取回回执，新提交必须使用最新版本。
        anonymous(post(external),body).andExpect(status().isOk()); body.put("submissionId",UUID.randomUUID());
        anonymous(post(external),body).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("REGISTRATION_PAGE_CHANGED"));
        send(post(path+"/restore"),Map.of("revision",4,"version",1)).andExpect(status().isOk()).andExpect(jsonPath("$.data.publishedVersion").value(3));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM activity_registration_page_version WHERE activity_id=?",Integer.class,activity)).isEqualTo(3);
        assertThat(jdbc.queryForObject("SELECT registration_data->'fields'->4->>'label' FROM activity_roster WHERE activity_id=?",String.class,activity)).isEqualTo("所属行业");
        UUID person=jdbc.queryForObject("SELECT id FROM activity_roster WHERE activity_id=?",UUID.class,activity);
        // 名单与附表同源，历史字段名及答案按名单 ID 对齐，发布新版本不能覆盖旧 Excel 内容。
        var exported=send(post(root()+"/export?kind=ROSTER&activityId="+activity+"&status=PENDING"),Map.of())
            .andExpect(status().isOk()).andReturn().getResponse().getContentAsByteArray();
        try (var workbook=new XSSFWorkbook(new ByteArrayInputStream(exported))) {
            assertThat(workbook.getSheet("数据").getLastRowNum()).isEqualTo(1);
            var answer=workbook.getSheet("报名补充资料").getRow(1);
            assertThat(answer.getCell(0).getStringCellValue()).isEqualTo(person.toString());
            assertThat(answer.getCell(4).getStringCellValue()).isEqualTo("所属行业");
            assertThat(answer.getCell(5).getStringCellValue()).isEqualTo("制造业");
        }
        formal(activity,person).andExpect(status().isOk());
        String audit=jdbc.queryForObject("SELECT before_data::text FROM business_audit_log WHERE resource_id=? AND action='ROSTER_STATE'",String.class,person.toString());
        assertThat(audit).doesNotContain("制造业").contains("报名资料已省略");
        UUID saved=id(send(post(path+"/templates"),Map.of("name","企业报名通用模板","definition",definition)));
        send(get("/api/v1/registration-page-templates"),Map.of()).andExpect(jsonPath("$.data[0].id").value(saved.toString()));
    }

    /** 场地副本可独立修改，真实数据库验证修订冲突、模板复用和活动场地同步。 */
    @Test void venueLayoutSnapshotsAndBoundsAreIndependent() throws Exception {
        UUID venue=UUID.randomUUID(); jdbc.update("INSERT INTO business_resource(id,kind,name,profile,status) VALUES (?,'VENUE','真实尺寸测试场地','{}','ACTIVE')",venue);
        String path="/api/v1/resources/"+venue+"/layout";
        var doc=(com.fasterxml.jackson.databind.node.ObjectNode)data(send(get(path),Map.of())).path("document").deepCopy();
        ((com.fasterxml.jackson.databind.node.ObjectNode)doc.path("room")).put("estimated",false);
        ((com.fasterxml.jackson.databind.node.ArrayNode)doc.path("objects")).add(mapper.valueToTree(Map.ofEntries(Map.entry("id","table_1"),Map.entry("type","TABLE"),Map.entry("x",3),Map.entry("y",4),Map.entry("width",1.8),Map.entry("length",.6),Map.entry("height",.75),Map.entry("rotation",0),Map.entry("label","主桌"),Map.entry("color","#b8a48a"),Map.entry("locked",false),Map.entry("groupId",""),Map.entry("seats",0))));
        send(put(path),Map.of("revision",0,"document",doc)).andExpect(status().isOk()).andExpect(jsonPath("$.data.revision").value(1));
        send(put(path),Map.of("revision",0,"document",doc)).andExpect(status().isConflict());
        UUID template=id(send(post(path+"/templates"),Map.of("name","培训布局","document",doc)));
        send(get(path),Map.of()).andExpect(jsonPath("$.data.templates[0].id").value(template.toString()));
        UUID first=activity(Map.of("venueId",venue)),second=activity(Map.of("venueId",venue));
        String firstPath=root()+"/activities/"+first+"/venue-layout",secondPath=root()+"/activities/"+second+"/venue-layout";
        // 读取底图时活动尚无修订号，不能误用共享底图的修订号。
        send(get(firstPath),Map.of()).andExpect(jsonPath("$.data.revision").value(0)).andExpect(jsonPath("$.data.activitySnapshot").value(false));
        send(put(firstPath),Map.of("revision",0,"venueId",venue,"document",doc)).andExpect(status().isOk());
        send(put(secondPath),Map.of("revision",0,"venueId",venue,"document",doc)).andExpect(status().isOk());
        ((com.fasterxml.jackson.databind.node.ObjectNode)doc.path("objects").get(0)).put("label","活动一专用桌");
        send(put(firstPath),Map.of("revision",1,"venueId",venue,"document",doc)).andExpect(status().isOk());
        send(get(secondPath),Map.of()).andExpect(jsonPath("$.data.document.objects[0].label").value("主桌"));
        send(get(path),Map.of()).andExpect(jsonPath("$.data.document.objects[0].label").value("主桌"));
        ((com.fasterxml.jackson.databind.node.ObjectNode)doc.path("objects").get(0)).put("x",.1);
        send(put(firstPath),Map.of("revision",2,"venueId",venue,"document",doc)).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VENUE_LAYOUT_INVALID"));
        assertThat(jdbc.queryForObject("SELECT venue_id FROM project_activity WHERE id=?",UUID.class,first)).isEqualTo(venue);
        jdbc.update("UPDATE project_activity SET status='COMPLETED' WHERE id=?",first);
        send(put(firstPath),Map.of("revision",2,"venueId",venue,"document",doc)).andExpect(status().isBadRequest());
        mvc.perform(get(firstPath)).andExpect(status().isUnauthorized());
        // 普通项目成员没有本项目成员关系时，不得读取设计及桌签快照。
        UUID outsider=UUID.randomUUID(),department=UUID.randomUUID(); String username="design-outsider-"+outsider;
        jdbc.update("INSERT INTO iam_department(id,code,name) VALUES (?,?,'外部测试部门')",department,"D-"+department);
        jdbc.update("INSERT INTO iam_employee(id,department_id,username,display_name,password_hash) VALUES (?,?,?,'范围测试员工',?)",outsider,department,username,passwords.encode("Design-test-2026"));
        jdbc.update("INSERT INTO iam_employee_role(employee_id,role_id) SELECT ?,id FROM iam_role WHERE code='PROJECT_MEMBER'",outsider);
        var login=mvc.perform(SlideFixture.login(mvc,Map.of("username",username,"password","Design-test-2026"),redis)).andExpect(status().isOk()).andReturn();
        Cookie outsiderSession=login.getResponse().getCookie("RUNSHANG_SESSION");
        mvc.perform(get(firstPath).cookie(outsiderSession)).andExpect(status().isNotFound());
        mvc.perform(get(root()+"/activities/"+first+"/registration-page").cookie(outsiderSession)).andExpect(status().isNotFound());
    }
    /** 外部请求只携带双提交 CSRF 凭证，不携带内部员工登录会话。 */
    ResultActions anonymous(MockHttpServletRequestBuilder request,Object body) throws Exception { return mvc.perform(request.cookie(csrf).header("X-XSRF-TOKEN",token).contentType("application/json").content(mapper.writeValueAsString(body))); }
    // 复用既有滑块登录夹具，只切换真实会话，不伪造安全主体。
    void loginAs(String username,String password) throws Exception {
        var login=mvc.perform(SlideFixture.login(mvc,Map.of("username",username,"password",password),redis)).andExpect(status().isOk()).andReturn();session=login.getResponse().getCookie("RUNSHANG_SESSION");
        var result=mvc.perform(get("/api/v1/auth/csrf").cookie(session)).andExpect(status().isOk()).andReturn();csrf=result.getResponse().getCookie("XSRF-TOKEN");token=mapper.readTree(result.getResponse().getContentAsString()).path("data").path("token").asText();
    }
    String root() { return "/api/v1/projects/"+project; }
    long revision() { return jdbc.queryForObject("SELECT revision FROM project_record WHERE id=?",Long.class,project); }
    Map<String,Object> activityBody() { return new HashMap<>(Map.of("name","活动简化测试","region","福州","startsAt",Instant.now().plusSeconds(3600).toString(),"endsAt",Instant.now().plusSeconds(7200).toString(),"revision",0)); }
    UUID activity(Map<String,Object> extra) throws Exception { var input=activityBody(); input.putAll(extra); return id(send(post(root()+"/activities"),input)); }
    UUID person(UUID activity,String name) throws Exception { return id(send(post(root()+"/activities/"+activity+"/roster"),Map.of("name",name,"phone","","enterpriseName","","position","","source","","revision",0))); }
    ResultActions formal(UUID activity,UUID person) throws Exception { return send(post(root()+"/activities/"+activity+"/roster/"+person+"/state"),Map.of("status","FORMAL","revision",0)); }
    Map<String,Object> archive(UUID activity,String kind,UUID node,String search) { var input=new HashMap<String,Object>(Map.of("kind",kind,"activityId",activity,"name","归档报表","search",search,"status","")); if(node!=null) input.put("subjectId",node); return input; }
    ResultActions send(MockHttpServletRequestBuilder request,Object body) throws Exception { return mvc.perform(request.cookie(session,csrf).header("X-XSRF-TOKEN",token).contentType("application/json").content(mapper.writeValueAsString(body))); }
    JsonNode data(ResultActions result) throws Exception { return mapper.readTree(result.andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).path("data"); }
    UUID id(ResultActions result) throws Exception { return UUID.fromString(data(result).asText()); }
}
