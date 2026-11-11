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

/** 真实 PostgreSQL、Redis 和完整认证链验证模板版本、项目范围及授权撤销，不依赖模拟权限。 */
@SpringBootTest(properties={"app.security.mfa.enforcement-enabled=true","app.bootstrap-admin.enabled=false"})
@AutoConfigureMockMvc
@org.springframework.test.annotation.DirtiesContext(classMode=org.springframework.test.annotation.DirtiesContext.ClassMode.AFTER_CLASS)
@Testcontainers(disabledWithoutDocker=true)
class ProjectIntegrationTest {
    // 默认验证加固镜像；本机功能回归可显式覆盖镜像，不能把该覆盖结果当作正式镜像安全门禁。
    @Container static final PostgreSQLContainer<?> POSTGRES=new PostgreSQLContainer<>(DockerImageName.parse(System.getProperty("runshang.test.postgres-image","runshang/postgres:17.11-hardened-20261002")).asCompatibleSubstituteFor("postgres"))
            // 小内存维护电脑冷启动较慢，仍要求真实数据库就绪，不以跳过测试掩盖启动失败。
            .withInitScript("sql/project_runtime_defaults.sql").withStartupTimeout(java.time.Duration.ofMinutes(3));
    // 默认沿用 Redis 加固镜像验证会话与权限；显式本机镜像覆盖仅用于功能回归。
    @Container static final GenericContainer<?> REDIS=new GenericContainer<>(DockerImageName.parse(System.getProperty("runshang.test.redis-image","runshang/redis:8.10.2-hardened-20261003"))).withExposedPorts(6379);
    static final String PASSWORD="Project-test-password-2026";
    static final String ROOT="/api/v1/projects", TEMPLATES="/api/v1/admin/project-templates";
    @DynamicPropertySource static void properties(DynamicPropertyRegistry r) {
        r.add("spring.datasource.url",POSTGRES::getJdbcUrl); r.add("spring.datasource.username",POSTGRES::getUsername); r.add("spring.datasource.password",POSTGRES::getPassword);
        r.add("spring.flyway.user",POSTGRES::getUsername); r.add("spring.flyway.password",POSTGRES::getPassword);
        r.add("spring.data.redis.host",REDIS::getHost); r.add("spring.data.redis.port",()->REDIS.getMappedPort(6379)); r.add("spring.data.redis.password",()->"");
        r.add("app.security.mfa.encryption-key",()->Base64.getEncoder().encodeToString(new byte[32]));
    }
    @Autowired org.springframework.data.redis.core.StringRedisTemplate redis;
    @Autowired MockMvc mvc; @Autowired JdbcTemplate jdbc; @Autowired ObjectMapper mapper;
    @Autowired PasswordEncoder passwords; @Autowired MfaSecretCipher cipher;
    @org.springframework.test.context.bean.override.mockito.MockitoBean com.runshang.ops.project.files.PrivateObjectStore objectStore;
    UUID department; User admin,manager; UUID type,template,version;
    @BeforeEach void setup() throws Exception {
        department=department(null); admin=user("SYSTEM_ADMIN",department); manager=user("PROJECT_MANAGER",department);
        type=created(write(post(TEMPLATES+"/types"),typeBody("ACTIVE"),admin));
        template=created(write(post(TEMPLATES+"/templates"),templateBody("ACTIVE"),admin));
        version=created(write(post(TEMPLATES+"/templates/"+template+"/publish"),revisionBody(0),admin));
    }

    /** 真实授权链覆盖图片预览、项目快照截止时间及默认禁止上传；仅模拟外部对象存储签名。 */
    @Test void resourceImagesRespectProjectSnapshotAndUploadGate() throws Exception {
        UUID resource=UUID.randomUUID(), oldFile=UUID.randomUUID(), newFile=UUID.randomUUID(), usage=UUID.randomUUID();
        jdbc.update("INSERT INTO business_resource(id,kind,name,profile,status) VALUES (?,'LECTURER','测试讲师','{}','ACTIVE')",resource);
        for(UUID file:List.of(oldFile,newFile)) jdbc.update("INSERT INTO resource_file_version(id,resource_id,name,category,object_key,filename,content_type,size_bytes,sha256,description,uploaded_by,uploaded_at) VALUES (?,?,'讲师照片','讲师照片',?,'photo.png','image/png',100,?,'测试图片',?,?)",file,resource,file.toString(),"0".repeat(64),admin.id(),java.time.OffsetDateTime.now().minusMinutes(file.equals(oldFile)?2:0));
        org.mockito.Mockito.when(objectStore.preview(org.mockito.ArgumentMatchers.anyString(),org.mockito.ArgumentMatchers.anyString(),org.mockito.ArgumentMatchers.eq("image/png"))).thenReturn("https://private.example.test/image?short-lived-test-signature");
        String preview="/api/v1/resources/"+resource+"/files/"+oldFile+"/preview";
        write(post(preview),Map.of(),manager).andExpect(status().isOk()).andExpect(header().string("Cache-Control","no-store"));
        UUID project=create(); User member=user("PROJECT_MEMBER",department);
        write(post(ROOT+"/"+project+"/members"),memberBody(member,"MEMBER",0),manager).andExpect(status().isOk());
        jdbc.update("INSERT INTO project_resource_usage(id,project_id,resource_id,source_resource_id,subject_kind,subject_id,snapshot,created_at) VALUES (?,?,?,?,'RESOURCE',?,'{}',now()-interval '1 minute')",usage,project,resource,resource,resource);
        // 共享资源权限独立开放给成员；项目入口仍只允许查看关联时的快照文件。
        write(post(preview),Map.of(),member).andExpect(status().isOk());
        String snapshot=ROOT+"/"+project+"/resource-usages/"+usage+"/files/";
        write(post(snapshot+oldFile+"/preview"),Map.of(),member).andExpect(status().isOk());
        write(post(snapshot+newFile+"/preview"),Map.of(),member).andExpect(status().isNotFound());
        User outsider=user("PROJECT_MEMBER",department(null));
        write(post(snapshot+oldFile+"/preview"),Map.of(),outsider).andExpect(status().isNotFound());
        getAs("/api/v1/resources?kind=LECTURER&search=测试讲师",manager).andExpect(status().isOk()).andExpect(jsonPath("$.data.items[0].coverId").value(newFile.toString()));
        getAs("/api/v1/resource-files/policy",admin).andExpect(jsonPath("$.data.available").value(false)).andExpect(jsonPath("$.data.secretKey").doesNotExist());
        // 元数据不合规时先返回具体字段，不能误报为文件安全拒绝，也不回传原始输入。
        mvc.perform(multipart("/api/v1/resources/"+resource+"/files").file(new org.springframework.mock.web.MockMultipartFile("file","photo.png","image/png",new byte[]{1}))
            .param("name","名".repeat(161)).param("category","讲师照片").cookie(admin.session(),admin.csrf()).header("X-XSRF-TOKEN",admin.token()))
            .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
            .andExpect(jsonPath("$.data.name").value("资料名称不能超过 160 个字符"));
        mvc.perform(multipart("/api/v1/resources/"+resource+"/files").file(new org.springframework.mock.web.MockMultipartFile("file","photo.png","image/png",new byte[]{1}))
            .param("name","照片").param("category","讲师照片").param("reason","测试默认关闭").cookie(admin.session(),admin.csrf()).header("X-XSRF-TOKEN",admin.token()))
            .andExpect(status().isServiceUnavailable()).andExpect(jsonPath("$.code").value("FILES_UNAVAILABLE"));
        org.mockito.Mockito.verify(objectStore,org.mockito.Mockito.never()).put(org.mockito.ArgumentMatchers.anyString(),org.mockito.ArgumentMatchers.any(),org.mockito.ArgumentMatchers.anyString());
    }

    /** 项目成员可维护共享主档及上传资料，不能因此创建项目、管理身份或合并全库企业。 */
    @Test void projectMembersMaintainSharedResourcesWithoutProjectManagementEscalation() throws Exception {
        User member=user("PROJECT_MEMBER",department);
        var profile=Map.ofEntries(Map.entry("contact","联系人"),Map.entry("phone",""),Map.entry("address",""),Map.entry("industry",""),
            Map.entry("businessStatus",""),Map.entry("expertise",""),Map.entry("organization",""),Map.entry("resourceType",""),
            Map.entry("capacity",0),Map.entry("facilities",""),Map.entry("logistics",""),Map.entry("notes",""));
        var body=new HashMap<String,Object>(Map.of("kind","ENTERPRISE","name","成员录入企业-"+UUID.randomUUID(),"region","福建省 / 福州市 / 鼓楼区", "creditCode","", "profile",profile,"status","ACTIVE","revision",0,"duplicateReviewed",true));
        UUID resource=created(write(post("/api/v1/resources"),body,member));
        getAs("/api/v1/resources?kind=ENTERPRISE&search="+body.get("name"),member).andExpect(status().isOk()).andExpect(jsonPath("$.data.items[0].id").value(resource.toString()));
        body.put("revision",0); body.put("name","主管维护企业-"+UUID.randomUUID());
        write(put("/api/v1/resources/"+resource),body,manager).andExpect(status().isOk());
        body.put("revision",1); body.put("status","DISABLED");
        write(put("/api/v1/resources/"+resource),body,member).andExpect(status().isOk());
        getAs("/api/v1/resources?kind=ENTERPRISE&search="+body.get("name"),member).andExpect(status().isOk()).andExpect(jsonPath("$.data.items[0].status").value("DISABLED"));
        getAs("/api/v1/resources/"+resource+"/files",member).andExpect(status().isOk());
        mvc.perform(multipart("/api/v1/resources/"+resource+"/files").file(new org.springframework.mock.web.MockMultipartFile("file","file.png","image/png",new byte[]{1}))
            .param("name","资源图片").param("category","资料").cookie(member.session(),member.csrf()).header("X-XSRF-TOKEN",member.token()))
            .andExpect(status().isServiceUnavailable()).andExpect(jsonPath("$.code").value("FILES_UNAVAILABLE"));
        write(post(ROOT),createBody(),member).andExpect(status().isForbidden());
        getAs("/api/v1/admin/identity",member).andExpect(status().isForbidden());
        getAs("/api/v1/resources/"+resource+"/merge-preview?targetId="+resource,member).andExpect(status().isForbidden());
        User director=user("DEPARTMENT_MANAGER",department);
        getAs("/api/v1/resources?kind=ENTERPRISE",director).andExpect(status().isForbidden());
    }

    @Test void adminOnlyTemplatesCsrfAndAtomicPermissionBoundary() throws Exception {
        mvc.perform(get(TEMPLATES)).andExpect(status().isUnauthorized());
        getAs(TEMPLATES,manager).andExpect(status().isForbidden());
        write(post(TEMPLATES+"/types"),typeBody("ACTIVE"),manager).andExpect(status().isForbidden());
        mvc.perform(post(ROOT).cookie(manager.session()).contentType("application/json").content(mapper.writeValueAsString(createBody())))
                .andExpect(status().isForbidden());
        User member=user("PROJECT_MEMBER",department);
        write(post(ROOT),createBody(),member).andExpect(status().isForbidden());
        getAs(ROOT+"/options",member).andExpect(status().isForbidden());
    }

    /** 普通员工和项目经理均不能维护全公司模板；误授原子权限也不能绕过管理员角色门禁。 */
    @Test void everyTemplateWriteRequiresSystemAdministratorEvenWhenPermissionIsMisassigned() throws Exception {
        UUID mistakenRole=UUID.randomUUID(); String mistakenCode="MISASSIGNED_"+mistakenRole.toString().replace("-","").toUpperCase(Locale.ROOT);
        // 只给本用例的新角色误授权限，不修改全局角色种子；登录时才装载真实权限快照。
        jdbc.update("INSERT INTO iam_role(id,code,name) VALUES (?,?,?)",mistakenRole,mistakenCode,"测试误授模板权限角色");
        jdbc.update("INSERT INTO iam_role_permission(role_id,permission_id) SELECT ?,id FROM iam_permission WHERE code='template:manage'",mistakenRole);
        User mistaken=user(mistakenCode,department), member=user("PROJECT_MEMBER",department);
        var identity=data(getAs("/api/v1/auth/me",mistaken));
        assertThat(identity.path("permissions").toString()).contains("template:manage");
        assertThat(identity.path("roles").toString()).doesNotContain("SYSTEM_ADMIN");
        for (User ordinary:List.of(member,manager,mistaken)) {
            getAs(TEMPLATES,ordinary).andExpect(status().isForbidden());
            getAs(TEMPLATES+"/templates/"+template+"/versions",ordinary).andExpect(status().isForbidden());
            var typeUpdate=typeBody("ACTIVE"); typeUpdate.put("revision",0);
            var templateUpdate=templateBody("ACTIVE"); templateUpdate.put("revision",1);
            write(post(TEMPLATES+"/types"),typeBody("ACTIVE"),ordinary).andExpect(status().isForbidden());
            write(put(TEMPLATES+"/types/"+type),typeUpdate,ordinary).andExpect(status().isForbidden());
            write(post(TEMPLATES+"/templates"),templateBody("ACTIVE"),ordinary).andExpect(status().isForbidden());
            write(put(TEMPLATES+"/templates/"+template),templateUpdate,ordinary).andExpect(status().isForbidden());
            write(post(TEMPLATES+"/templates/"+template+"/publish"),revisionBody(1),ordinary).andExpect(status().isForbidden());
            assertThat(jdbc.queryForObject("SELECT count(*) FROM business_audit_log WHERE actor_employee_id=?",Long.class,ordinary.id())).isZero();
        }
        assertThat(jdbc.queryForObject("SELECT revision FROM project_type WHERE id=?",Long.class,type)).isZero();
        assertThat(jdbc.queryForObject("SELECT revision FROM project_template WHERE id=?",Long.class,template)).isEqualTo(1L);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM project_template_version WHERE template_id=?",Long.class,template)).isEqualTo(1L);
    }

    /** 角色配置只能由管理员执行，管理员也不能把模板管理权限下放给自定义业务角色。 */
    @Test void ordinaryEmployeesCannotConfigureRolesAndTemplatePermissionRemainsReserved() throws Exception {
        String identityRoot="/api/v1/admin/identity/roles"; UUID target=UUID.randomUUID();
        String code="BUSINESS_"+target.toString().replace("-","").toUpperCase(Locale.ROOT);
        jdbc.update("INSERT INTO iam_role(id,code,name) VALUES (?,?,?)",target,code,"测试业务角色");
        UUID workspacePermission=jdbc.queryForObject("SELECT id FROM iam_permission WHERE code='workspace:view'",UUID.class);
        var body=new HashMap<String,Object>(Map.of("code",code,"name","测试业务角色","description","测试职责","status","ACTIVE","importantRole",false,"permissionIds",List.of(workspacePermission),"revision",0,"reason","权限边界测试"));
        User member=user("PROJECT_MEMBER",department);
        for (User ordinary:List.of(member,manager)) {
            write(post(identityRoot),body,ordinary).andExpect(status().isForbidden());
            write(put(identityRoot+"/"+target),body,ordinary).andExpect(status().isForbidden());
        }
        UUID templatePermission=jdbc.queryForObject("SELECT id FROM iam_permission WHERE code='template:manage'",UUID.class);
        body.put("code","RESERVED_"+UUID.randomUUID().toString().replace("-","").toUpperCase(Locale.ROOT));
        body.put("permissionIds",List.of(templatePermission));
        write(post(identityRoot),body,admin).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("ADMIN_PERMISSION_RESERVED"));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM iam_role WHERE code=?",Long.class,body.get("code"))).isZero();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM iam_role_permission WHERE role_id=?",Long.class,target)).isZero();
    }

    @Test void creationCapturesCompletePublishedDefinitionAndInitialManager() throws Exception {
        UUID project=create(); JsonNode detail=data(getAs(ROOT+"/"+project,manager));
        assertThat(detail.path("status").asText()).isEqualTo("DRAFT");
        // 编号改版后沿用上海业务年份规则；历史项目编号不参与本次新建断言。
        int year=java.time.LocalDate.now(java.time.ZoneId.of("Asia/Shanghai")).getYear();
        assertThat(detail.path("code").asText()).matches("RS-"+year+"-[0-9]{3,}");
        assertThat(detail.path("snapshot").path("definition").path("materials").get(0).path("required").asBoolean()).isTrue();
        assertThat(detail.path("snapshot").path("definition").path("indicators").get(0).path("calculation").asText()).isEqualTo("按已确认服务记录去重");
        assertThat(detail.path("members").get(0).path("employeeId").asText()).isEqualTo(manager.id().toString());
        assertThat(detail.path("canManage").asBoolean()).isTrue();
        JsonNode log=data(getAs(ROOT+"/"+project+"/audit",manager));
        assertThat(log.path("items").get(0).path("action").asText()).isEqualTo("PROJECT_CREATE");
        assertThat(log.toString()).doesNotContain("password_hash","encrypted_secret",PASSWORD);
    }

    /** 类型为服务端共享目录；同一管理员的独立会话读取相同项目，普通员工须先加入项目。 */
    @Test void categoriesAndProjectsAreSharedAcrossSessionsWithinTheirAuthorization() throws Exception {
        User second=signIn(admin.id()), employee=user("PROJECT_MEMBER",department(null));
        assertThat(second.session().getValue()).isNotEqualTo(admin.session().getValue());
        for(User reader:List.of(second,manager,employee))
            getAs(ROOT+"/catalog",reader).andExpect(jsonPath("$.data.types[?(@.id=='"+type+"')]").isNotEmpty());
        var body=createBody(); var detail=details(); detail.put("managerId",admin.id()); body.put("details",detail);
        UUID project=created(write(post(ROOT),body,admin)); String url=ROOT+"/"+project;
        getAs(url,second).andExpect(status().isOk());
        getAs(ROOT,second).andExpect(jsonPath("$.data.items[?(@.id=='"+project+"')]").isNotEmpty());
        getAs(url,employee).andExpect(status().isNotFound());
        write(post(url+"/members"),memberBody(employee,"MEMBER",0),second).andExpect(status().isOk());
        getAs(url,employee).andExpect(status().isOk()).andExpect(jsonPath("$.data.canManage").value(false));
        getAs(ROOT,employee).andExpect(jsonPath("$.data.items[?(@.id=='"+project+"')]").isNotEmpty());
    }

    /** 模板发布和项目创建都允许选填原因，实际操作审计及发布快照不受影响。 */
    @Test void optionalReasonsWorkForTemplatePublicationAndProjectCreation() throws Exception {
        for (String mode:List.of("omitted","null","empty","blank")) {
            var body=templateBody("ACTIVE"); body.remove("reason");
            if (!mode.equals("omitted")) body.put("reason",mode.equals("null")?null:mode.equals("empty")?"":"  ");
            UUID currentTemplate=created(write(post(TEMPLATES+"/templates"),body,admin));
            var publish=new HashMap<String,Object>(); publish.put("revision",0);
            if (!mode.equals("omitted")) publish.put("reason",body.get("reason"));
            UUID currentVersion=created(write(post(TEMPLATES+"/templates/"+currentTemplate+"/publish"),publish,admin));
            var projectBody=createBody(); projectBody.put("templateVersionId",currentVersion); projectBody.remove("reason");
            if (!mode.equals("omitted")) projectBody.put("reason",body.get("reason"));
            UUID project=created(write(post(ROOT),projectBody,manager));
            var log=jdbc.queryForMap("SELECT actor_employee_id,request_id,reason,after_data::text FROM business_audit_log WHERE action='PROJECT_CREATE' AND resource_id=?",project.toString());
            assertThat(log.get("actor_employee_id")).isEqualTo(manager.id());
            assertThat(log.get("request_id").toString()).isNotBlank();
            assertThat(log.get("reason")).isEqualTo("");
            assertThat(log.get("after_data").toString()).contains(currentTemplate.toString());
            assertThat(jdbc.queryForObject("SELECT template_version_id FROM project_record WHERE id=?",UUID.class,project)).isEqualTo(currentVersion);
            assertThat(jdbc.queryForObject("SELECT reason FROM business_audit_log WHERE action='TEMPLATE_PUBLISH' AND resource_id=?",String.class,currentTemplate.toString())).isEmpty();
        }
        var oversized=createBody(); oversized.put("reason","a".repeat(1001));
        write(post(ROOT),oversized,manager).andExpect(status().isBadRequest());
    }

    /** 豁免原因选填后数据库仍强制保留确认人和确认时间，撤销与再次豁免继续有前后审计。 */
    @Test void materialExemptionWithoutReasonPreservesAccountability() throws Exception {
        UUID project=create();
        UUID material=jdbc.queryForObject("SELECT id FROM project_material WHERE project_id=?",UUID.class,project);
        String url=ROOT+"/"+project+"/materials/"+material;
        write(post(url+"/exemption").param("enabled","true"),Map.of("revision",0),manager).andExpect(status().isOk());
        var saved=jdbc.queryForMap("SELECT status,exemption_reason,exempted_by,exempted_at FROM project_material WHERE id=?",material);
        assertThat(saved.get("status")).isEqualTo("EXEMPT"); assertThat(saved.get("exemption_reason")).isEqualTo("");
        assertThat(saved.get("exempted_by")).isEqualTo(manager.id()); assertThat(saved.get("exempted_at")).isNotNull();
        assertThatThrownBy(()->jdbc.update("UPDATE project_material SET exempted_by=NULL WHERE id=?",material)).isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
        write(post(url+"/exemption").param("enabled","false"),Map.of("revision",1,"reason",""),manager).andExpect(status().isOk());
        var log=jdbc.queryForMap("SELECT reason,before_data::text,after_data::text FROM business_audit_log WHERE action='MATERIAL_RESTORE' AND resource_id=?",material.toString());
        assertThat(log.get("reason")).isEqualTo(""); assertThat(log.get("before_data").toString()).contains("EXEMPT"); assertThat(log.get("after_data").toString()).contains("MISSING");
    }

    @Test void draftEditsAndPublicationNeverMutateExistingProjectSnapshot() throws Exception {
        UUID project=create(); String original=data(getAs(ROOT+"/"+project,manager)).path("snapshot").toString();
        var updated=templateBody("ACTIVE"); updated.put("name","新版模板"); updated.put("revision",1);
        write(put(TEMPLATES+"/templates/"+template),updated,admin).andExpect(status().isOk());
        // 未发布草稿仍使用原发布版；发布后旧选择票据必须失败，避免浏览器悄悄换版。
        UUID duringDraft=create(); assertThat(data(getAs(ROOT+"/"+duringDraft,manager)).path("snapshot").toString()).isEqualTo(original);
        UUID second=created(write(post(TEMPLATES+"/templates/"+template+"/publish"),revisionBody(2),admin));
        write(post(ROOT),createBody(),manager).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("TEMPLATE_UNAVAILABLE"));
        version=second; UUID next=create();
        assertThat(data(getAs(ROOT+"/"+next,manager)).path("snapshot").path("version").asInt()).isEqualTo(2);
        assertThat(data(getAs(ROOT+"/"+project,manager)).path("snapshot").toString()).isEqualTo(original);
        assertThat(data(getAs(TEMPLATES+"/templates/"+template+"/versions",admin))).hasSize(2);
    }

    @Test void disabledTypesAndTemplatesRejectNewProjectsButKeepHistoryReadable() throws Exception {
        UUID project=create(); var body=templateBody("DISABLED"); body.put("revision",1);
        write(put(TEMPLATES+"/templates/"+template),body,admin).andExpect(status().isOk());
        write(post(ROOT),createBody(),manager).andExpect(status().isConflict());
        getAs(ROOT+"/"+project,manager).andExpect(status().isOk());
        write(post(TEMPLATES+"/templates/"+template+"/publish"),revisionBody(2),admin).andExpect(status().isBadRequest());
        var typeUpdate=typeBody("DISABLED"); typeUpdate.put("revision",0);
        write(put(TEMPLATES+"/types/"+type),typeUpdate,admin).andExpect(status().isOk());
        assertThat(data(getAs(ROOT+"/catalog",manager)).path("versions").toString()).doesNotContain(version.toString());
        getAs(ROOT+"/"+project,manager).andExpect(status().isOk());
    }

    @Test void templateValidationRejectsModuleDependenciesUnknownStagesAndDuplicateNames() throws Exception {
        var definition=definition(); definition.put("modules",List.of("attendance"));
        var body=templateBody("ACTIVE"); body.put("definition",definition);
        write(post(TEMPLATES+"/templates"),body,admin).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("MODULE_DEPENDENCY"));
        definition=definition(); definition.put("tasks",List.of(Map.of("name","任务","stageCode","MISSING","description",""))); body.put("definition",definition);
        write(post(TEMPLATES+"/templates"),body,admin).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("UNKNOWN_STAGE"));
        definition=definition(); definition.put("materials",List.of(Map.of("name","材料","required",true,"description",""),Map.of("name"," 材料 ","required",false,"description",""))); body.put("definition",definition);
        write(post(TEMPLATES+"/templates"),body,admin).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("DUPLICATE_PRESET"));
        definition.put("materials",Arrays.asList((Object)null));
        write(post(TEMPLATES+"/templates"),body,admin).andExpect(status().isBadRequest());
    }

    @Test void sameDepartmentOrdinaryUsersAndUnassignedLeadersCannotDiscoverProjects() throws Exception {
        UUID project=create(); String name=data(getAs(ROOT+"/"+project,manager)).path("name").asText();
        for (String role:List.of("PROJECT_MEMBER","COMPANY_LEADER","CHAIRMAN","PROJECT_MANAGER")) {
            User other=user(role,department);
            getAs(ROOT+"/"+project,other).andExpect(status().isNotFound());
            getAs(ROOT+"/"+project+"/audit",other).andExpect(status().isNotFound());
            assertThat(data(getAs(ROOT+"?search="+name,other)).path("total").asLong()).isZero();
        }
        getAs(ROOT+"/"+project,admin).andExpect(status().isOk());
    }

    @Test void departmentScopeIsExactAndReadOnlyWithoutImplicitChildDepartments() throws Exception {
        UUID project=create(); User deptManager=user("DEPARTMENT_MANAGER",department);
        getAs(ROOT+"/"+project,deptManager).andExpect(status().isOk()).andExpect(jsonPath("$.data.canManage").value(false));
        write(put(ROOT+"/"+project),Map.of("details",details(),"revision",0,"reason","越权测试"),deptManager).andExpect(status().isForbidden());
        UUID parent=department(null); jdbc.update("UPDATE iam_department SET parent_id=? WHERE id=?",parent,department);
        User parentManager=user("DEPARTMENT_MANAGER",parent);
        getAs(ROOT+"/"+project,parentManager).andExpect(status().isNotFound());
    }

    /** 总监可被选为负责人，但部门查看权不会变成任意项目编辑权，也不获得全局共享资源管理权。 */
    @Test void directorsCanOwnAndManageAssignedProjectsWithoutGlobalResourceAuthority() throws Exception {
        User director=user("DEPARTMENT_MANAGER",department),member=user("PROJECT_MEMBER",department);
        var options=data(getAs(ROOT+"/options",admin)).path("employees");
        assertThat(options.findValues("id").stream().map(JsonNode::asText)).contains(director.id().toString());
        for (JsonNode row:options) if (row.path("id").asText().equals(director.id().toString())) assertThat(row.path("canManage").asBoolean()).isTrue();
        var d=details(); d.put("managerId",director.id()); var body=createBody(); body.put("details",d);
        UUID p=created(write(post(ROOT),body,admin));
        getAs(ROOT+"/"+p,director).andExpect(jsonPath("$.data.canManage").value(true));
        write(post(ROOT+"/"+p+"/members/batch"),Map.of("employeeIds",List.of(member.id()),"responsibility","MEMBER","revision",0),director).andExpect(status().isOk());
        getAs("/api/v1/resources?kind=ENTERPRISE",director).andExpect(status().isForbidden());
        d.put("managerId",director.id()); body.put("details",d);
        write(post(ROOT),body,director).andExpect(status().isOk());
        d.put("managerId",manager.id()); body.put("details",d);
        write(post(ROOT),body,director).andExpect(status().isForbidden());
    }

    /** 批量采用全有或全无语义，版本只递增一次，重复勾选不会重建或降级现有负责人关系。 */
    @Test void batchMembersAreAtomicAndDoNotDowngradeExistingManagement() throws Exception {
        UUID p=create(); User first=user("PROJECT_MEMBER",department),second=user("PROJECT_MEMBER",department),disabled=user("PROJECT_MEMBER",department);
        jdbc.update("UPDATE iam_employee SET status='DISABLED' WHERE id=?",disabled.id());
        write(post(ROOT+"/"+p+"/members/batch"),Map.of("employeeIds",List.of(first.id(),disabled.id()),"responsibility","MEMBER","revision",0),manager).andExpect(status().isBadRequest());
        getAs(ROOT+"/"+p,manager).andExpect(jsonPath("$.data.revision").value(0)).andExpect(jsonPath("$.data.members.length()").value(1));
        write(post(ROOT+"/"+p+"/members/batch"),Map.of("employeeIds",List.of(first.id(),second.id(),first.id(),manager.id()),"responsibility","MEMBER","revision",0),manager).andExpect(status().isOk());
        assertThat(jdbc.queryForObject("SELECT responsibility FROM project_membership WHERE project_id=? AND employee_id=? AND left_at IS NULL",String.class,p,manager.id())).isEqualTo("MANAGER");
        getAs(ROOT+"/"+p,manager).andExpect(jsonPath("$.data.revision").value(1)).andExpect(jsonPath("$.data.members.length()").value(3));
        write(post(ROOT+"/"+p+"/members/batch"),Map.of("employeeIds",List.of(disabled.id()),"responsibility","MEMBER","revision",0),manager).andExpect(status().isConflict());
        write(post(ROOT+"/"+p+"/members/batch"),Map.of("employeeIds",List.of(first.id()),"responsibility","MEMBER","revision",1),first).andExpect(status().isForbidden());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM business_audit_log WHERE project_id=? AND action='PROJECT_MEMBER_BATCH_ADD'",Long.class,p)).isEqualTo(1);
    }

    /** 日期兼容不影响新请求的分钟精度，同一天结束早于开始也必须拒绝。 */
    @Test void projectPeriodRoundTripsMinutesAndValidatesWithinSameDay() throws Exception {
        UUID p=create(); var d=details(); d.put("startDate","2026-10-10T09:35"); d.put("endDate","2026-10-10T17:45");
        write(put(ROOT+"/"+p),Map.of("details",d,"revision",0),manager).andExpect(status().isOk());
        getAs(ROOT+"/"+p,manager).andExpect(jsonPath("$.data.startDate").value("2026-10-10T09:35")).andExpect(jsonPath("$.data.endDate").value("2026-10-10T17:45"));
        d.put("endDate","2026-10-10T09:30");
        write(put(ROOT+"/"+p),Map.of("details",d,"revision",1),manager).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("PROJECT_DATE_RANGE"));
        d.put("startDate","2026-10-10"); d.put("endDate","2026-10-11");
        write(put(ROOT+"/"+p),Map.of("details",d,"revision",1),manager).andExpect(status().isOk());
        getAs(ROOT+"/"+p,manager).andExpect(jsonPath("$.data.startDate").value("2026-10-10T00:00"));
    }

    /** 董事长与总经理保留相同权限集合，不继承管理员的身份管理能力。 */
    @Test void renamedLeadershipRolesHaveSamePermissionsAndRemainDistinctSelections() {
        assertThat(jdbc.queryForObject("SELECT name FROM iam_role WHERE code='COMPANY_LEADER'",String.class)).isEqualTo("总经理");
        assertThat(jdbc.queryForObject("SELECT name FROM iam_role WHERE code='CHAIRMAN'",String.class)).isEqualTo("董事长");
        assertThat(jdbc.queryForObject("SELECT name FROM iam_role WHERE code='DEPARTMENT_MANAGER'",String.class)).isEqualTo("部门总监");
        assertThat(jdbc.queryForObject("SELECT name FROM iam_role WHERE code='PROJECT_MANAGER'",String.class)).isEqualTo("项目主管");
        var leader=jdbc.queryForList("SELECT p.code FROM iam_role_permission rp JOIN iam_role r ON r.id=rp.role_id JOIN iam_permission p ON p.id=rp.permission_id WHERE r.code='COMPANY_LEADER' ORDER BY p.code",String.class);
        var chairman=jdbc.queryForList("SELECT p.code FROM iam_role_permission rp JOIN iam_role r ON r.id=rp.role_id JOIN iam_permission p ON p.id=rp.permission_id WHERE r.code='CHAIRMAN' ORDER BY p.code",String.class);
        assertThat(chairman).containsExactlyElementsOf(leader).doesNotContain("identity:manage","project:manage","project:assigned-manage");
    }

    @Test void crossDepartmentMembershipGrantsOnlyReadAndRevocationAppliesImmediately() throws Exception {
        UUID project=create(); User colleague=user("PROJECT_MEMBER",department(null));
        write(post(ROOT+"/"+project+"/members"),memberBody(colleague,"MEMBER",0),manager).andExpect(status().isOk());
        getAs(ROOT+"/"+project,colleague).andExpect(status().isOk()).andExpect(jsonPath("$.data.canManage").value(false));
        write(put(ROOT+"/"+project),Map.of("details",details(),"revision",1,"reason","越权写入"),colleague).andExpect(status().isForbidden());
        write(post(ROOT+"/"+project+"/members/"+colleague.id()+"/remove"),revisionBody(1),manager).andExpect(status().isOk());
        getAs(ROOT+"/"+project,colleague).andExpect(status().isNotFound());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM project_membership WHERE project_id=? AND employee_id=? AND left_at IS NOT NULL",Long.class,project,colleague.id())).isEqualTo(1);
    }

    @Test void delegatedManagerRequiresGlobalPermissionAndLosesWriteAccessOnDemotion() throws Exception {
        UUID project=create(); User member=user("PROJECT_MEMBER",department(null));
        write(post(ROOT+"/"+project+"/members"),memberBody(member,"MANAGER",0),manager).andExpect(status().isBadRequest());
        User delegate=user("PROJECT_MANAGER",department(null));
        write(post(ROOT+"/"+project+"/members"),memberBody(delegate,"MANAGER",0),manager).andExpect(status().isOk());
        getAs(ROOT+"/"+project,delegate).andExpect(jsonPath("$.data.canManage").value(true));
        write(put(ROOT+"/"+project),Map.of("details",details(),"revision",1,"reason","授权管理者修改"),delegate).andExpect(status().isOk());
        write(post(ROOT+"/"+project+"/members"),memberBody(delegate,"MEMBER",2),manager).andExpect(status().isOk());
        write(put(ROOT+"/"+project),Map.of("details",details(),"revision",3,"reason","已撤销管理职责"),delegate).andExpect(status().isForbidden());
        getAs(ROOT+"/"+project,delegate).andExpect(status().isOk()).andExpect(jsonPath("$.data.canManage").value(false));
    }

    @Test void staleWritesAndInvalidDatesLeaveProjectAndAuditUnchanged() throws Exception {
        UUID project=create(); var d=details(); d.put("name","已修改");
        write(put(ROOT+"/"+project),Map.of("details",d,"revision",0,"reason","正常修改"),manager).andExpect(status().isOk());
        write(put(ROOT+"/"+project),Map.of("details",details(),"revision",0,"reason","过期表单"),manager).andExpect(status().isConflict());
        d.put("startDate","2026-10-02"); d.put("endDate","2026-10-01");
        write(put(ROOT+"/"+project),Map.of("details",d,"revision",1,"reason","日期错误"),manager).andExpect(status().isBadRequest());
        assertThat(data(getAs(ROOT+"/"+project,manager)).path("revision").asInt()).isEqualTo(1);
        assertThat(data(getAs(ROOT+"/"+project+"/audit",manager)).path("total").asInt()).isEqualTo(2);
    }

    @Test void ownerTransferDemotesPreviousOwnerAndPreventsRemovingCurrentOwner() throws Exception {
        UUID project=create(); User next=user("PROJECT_MANAGER",department(null));
        write(post(ROOT+"/"+project+"/members/"+manager.id()+"/remove"),revisionBody(0),manager).andExpect(status().isBadRequest());
        var d=details(); d.put("managerId",next.id());
        write(put(ROOT+"/"+project),Map.of("details",d,"revision",0,"reason","正式交接"),manager).andExpect(status().isOk());
        getAs(ROOT+"/"+project,next).andExpect(jsonPath("$.data.canManage").value(true));
        getAs(ROOT+"/"+project,manager).andExpect(jsonPath("$.data.canManage").value(false));
        write(put(ROOT+"/"+project),Map.of("details",details(),"revision",1,"reason","原负责人越权"),manager).andExpect(status().isForbidden());
    }

    @Test void creatorCannotForgeDepartmentOwnerOrMismatchedTemplate() throws Exception {
        // 部门与负责人先满足创建资料规则，再验证当前员工不能伪造跨部门创建范围。
        UUID otherDepartment=department(null);User otherManager=user("PROJECT_MANAGER",otherDepartment);
        var body=createBody(); var d=details(); d.put("departmentId",otherDepartment);d.put("managerId",otherManager.id()); body.put("details",d);
        write(post(ROOT),body,manager).andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("PROJECT_CREATE_SCOPE"));
        d=details(); d.put("managerId",admin.id()); body.put("details",d);
        write(post(ROOT),body,manager).andExpect(status().isForbidden());
        body=createBody(); body.put("typeId",UUID.randomUUID());
        write(post(ROOT),body,manager).andExpect(status().isConflict());
        body=createBody(); body.put("templateVersionId",null);
        write(post(ROOT),body,manager).andExpect(status().isOk());
    }

    /** 新建负责人限所选部门；管理员也不能提交跨部门负责人，后续跨部门协作不受此创建规则影响。 */
    @Test void creationRequiresManagerFromSelectedDepartment() throws Exception {
        UUID otherDepartment=department(null);User otherManager=user("PROJECT_MANAGER",otherDepartment);
        long before=jdbc.queryForObject("SELECT count(*) FROM project_record",Long.class);
        var input=createBody();var d=details();d.put("managerId",otherManager.id());input.put("details",d);
        write(post(ROOT),input,admin).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("PROJECT_MANAGER_DEPARTMENT"))
                .andExpect(jsonPath("$.data['details.managerId']").value("请选择所属部门内的负责人"));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM project_record",Long.class)).isEqualTo(before);
        d.put("departmentId",otherDepartment);UUID project=created(write(post(ROOT),input,admin));
        getAs(ROOT+"/"+project,admin).andExpect(jsonPath("$.data.departmentId").value(otherDepartment.toString())).andExpect(jsonPath("$.data.managerId").value(otherManager.id().toString()));
        // 缺省负责人及部门继续来自当前账号，不要求无意义的额外输入。
        UUID defaulted=created(write(post(ROOT),Map.of("typeId",type,"details",Map.of("name","默认本部门项目")),admin));
        getAs(ROOT+"/"+defaulted,admin).andExpect(jsonPath("$.data.departmentId").value(department.toString())).andExpect(jsonPath("$.data.managerId").value(admin.id().toString()));
    }
    /** 类型直接建项目不产生隐形模板；选填资料和组织缺省值在服务端也成立。 */
    @Test void typeCreatesIndependentProjectWithoutTemplatesAndKeepsOptionalDetailsOptional() throws Exception {
        long templateCount=jdbc.queryForObject("SELECT count(*) FROM project_template",Long.class);
        var input=typeBody("ACTIVE"); input.remove("code"); input.put("name","直接创建类型"); input.put("modules",List.of("activities"));
        UUID directType=created(write(post(TEMPLATES+"/types"),input,admin));
        String code=jdbc.queryForObject("SELECT code FROM project_type WHERE id=?",String.class,directType);
        assertThat(code).startsWith("TYPE_");
        UUID project=created(write(post(ROOT),Map.of("typeId",directType,"details",Map.of("name","仅名称和类型")),admin));
        var detail=data(getAs(ROOT+"/"+project,admin));
        assertThat(detail.path("snapshot").path("source").asText()).isEqualTo("TYPE");
        assertThat(detail.path("snapshot").has("templateId")).isFalse();
        assertThat(detail.path("snapshot").has("version")).isFalse();
        assertThat(detail.path("snapshot").path("definition").path("milestones")).isEmpty();
        assertThat(detail.path("departmentId").asText()).isEqualTo(department.toString());
        assertThat(detail.path("managerId").asText()).isEqualTo(admin.id().toString());
        assertThat(detail.path("objective").asText()).isEmpty();
        assertThat(jdbc.queryForObject("SELECT template_version_id FROM project_record WHERE id=?",UUID.class,project)).isNull();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM project_template",Long.class)).isEqualTo(templateCount);
        // 更新类型配置不得改变已创建项目；不完整的模块依赖仍拒绝写入。
        input.put("revision",0); input.put("modules",List.of());
        write(put(TEMPLATES+"/types/"+directType),input,admin).andExpect(status().isOk());
        assertThat(data(getAs(ROOT+"/"+project,admin)).path("enabledModules").toString()).contains("activities");
        input.put("revision",1); input.put("modules",List.of("attendance"));
        write(put(TEMPLATES+"/types/"+directType),input,admin).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("MODULE_DEPENDENCY"));
        write(post(ROOT+"/"+project+"/transition"),Map.of("revision",0,"action","SUBMIT","confirmerId",admin.id()),admin).andExpect(status().isOk());
        write(post(ROOT+"/"+project+"/transition"),Map.of("revision",1,"action","CONFIRM"),admin).andExpect(status().isOk());
        assertThat(data(getAs(ROOT+"/"+project,admin)).path("status").asText()).isEqualTo("ACTIVE");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM project_work WHERE project_id=?",Long.class,project)).isZero();
    }

    /** 结果不填也能完成任务，状态进度、终态重开与项目数据范围仍由正式执行接口校验。 */
    @Test void directProjectCanCompleteTaskWithoutResultAndUseGeneralExecutionType() throws Exception {
        UUID project=created(write(post(ROOT),Map.of("typeId",type,"details",Map.of("name","直接执行项目")),admin));
        write(post(ROOT+"/"+project+"/transition"),Map.of("revision",0,"action","SUBMIT","confirmerId",admin.id()),admin).andExpect(status().isOk());
        write(post(ROOT+"/"+project+"/transition"),Map.of("revision",1,"action","CONFIRM"),admin).andExpect(status().isOk());
        var work=new HashMap<String,Object>(Map.of("revision",0,"kind","TASK","name","最小任务","description","","executionType","","collaborators",List.of(),"priority","NORMAL","location","","participants",""));
        work.put("ownerId",admin.id());
        UUID task=created(write(post(ROOT+"/"+project+"/work"),work,admin));
        write(post(ROOT+"/"+project+"/work/"+task+"/progress"),Map.of("revision",0,"status","COMPLETED","progress",100),admin).andExpect(status().isOk());
        assertThat(jdbc.queryForObject("SELECT result FROM project_work WHERE id=?",String.class,task)).isEmpty();
        work.put("kind","EXECUTION"); work.put("executionType","通用事项");
        write(post(ROOT+"/"+project+"/work"),work,admin).andExpect(status().isOk());
        work.put("kind","MILESTONE"); work.put("executionType","");
        write(post(ROOT+"/"+project+"/work"),work,admin).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("WORK_KIND_DISABLED"));
    }


    /** 旧客户端省略编号继续可用，空编号与自动生成统一按上海业务年份分配，历史编号不改写。 */
    @Test void projectNumbersAcceptManualValuesAndRejectDuplicates() throws Exception {
        String manual="MANUAL_"+UUID.randomUUID().toString().replace("-","");
        var input=createBody(); input.put("code","  "+manual+"  ");
        UUID first=created(write(post(ROOT),input,manager));
        assertThat(data(getAs(ROOT+"/"+first,manager)).path("code").asText()).isEqualTo(manual);
        write(post(ROOT),input,manager).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("PROJECT_CODE_EXISTS"));
        input.put("code","   ");
        UUID automatic=created(write(post(ROOT),input,manager));
        int year=java.time.LocalDate.now(java.time.ZoneId.of("Asia/Shanghai")).getYear();
        assertThat(data(getAs(ROOT+"/"+automatic,manager)).path("code").asText()).matches("RS-"+year+"-[0-9]{3,}");
        input.put("code","非法编号");
        write(post(ROOT),input,manager).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("PROJECT_CODE_INVALID"));
        assertThat(data(getAs(ROOT+"/"+first,manager)).path("code").asText()).isEqualTo(manual);
    }

    /** 手工占用下一个标准编号时，自动分配跳过占用值而不是报错或覆盖现有项目。 */
    @Test void automaticProjectNumberSkipsManuallyReservedNumber() throws Exception {
        int year=java.time.LocalDate.now(java.time.ZoneId.of("Asia/Shanghai")).getYear();
        long next=Objects.requireNonNull(jdbc.queryForObject("SELECT coalesce((SELECT last_number FROM project_annual_number WHERE business_year=?),0)+1",Long.class,year));
        String reserved="RS-"+year+"-"+String.format(Locale.ROOT,"%03d",next);
        var input=createBody(); input.put("code",reserved);
        UUID manual=created(write(post(ROOT),input,manager));
        UUID automatic=create();
        String actual=data(getAs(ROOT+"/"+automatic,manager)).path("code").asText();
        assertThat(actual).isEqualTo("RS-"+year+"-"+String.format(Locale.ROOT,"%03d",next+1));
        assertThat(data(getAs(ROOT+"/"+manual,manager)).path("code").asText()).isEqualTo(reserved);
    }

    /** 并发请求通过真实认证、事务和唯一约束验证；自动编号不重复，手工重号明确返回冲突。 */
    @Test void concurrentProjectNumbersRemainUnique() throws Exception {
        try (var pool=java.util.concurrent.Executors.newFixedThreadPool(4)) {
            var start=new java.util.concurrent.CountDownLatch(1);
            var attempts=new ArrayList<java.util.concurrent.Future<UUID>>();
            for (int i=0;i<4;i++) attempts.add(pool.submit(()->{start.await(); return create();}));
            start.countDown();
            var ids=new ArrayList<UUID>();
            for (var attempt:attempts) ids.add(attempt.get(30,java.util.concurrent.TimeUnit.SECONDS));
            var codes=new HashSet<String>();
            for (UUID id:ids) codes.add(data(getAs(ROOT+"/"+id,manager)).path("code").asText());
            assertThat(codes).hasSize(4);
            var manual=createBody(); manual.put("code","CONCURRENT_"+UUID.randomUUID().toString().replace("-",""));
            var race=new java.util.concurrent.CountDownLatch(1);
            java.util.concurrent.Callable<Integer> request=()->{race.await(); return write(post(ROOT),manual,manager).andReturn().getResponse().getStatus();};
            var first=pool.submit(request); var second=pool.submit(request); race.countDown();
            assertThat(List.of(first.get(30,java.util.concurrent.TimeUnit.SECONDS),second.get(30,java.util.concurrent.TimeUnit.SECONDS))).containsExactlyInAnyOrder(200,409);
        }
    }

    /** 退役里程碑只退出当前操作口径，不删除历史；阶段与任务仍计入风险，分页和关闭检查使用同一业务边界。 */
    @Test void retiredMilestonesLeaveCurrentRiskAndClosureChecksWithoutDeletingHistory() throws Exception {
        UUID project=create(), milestone=UUID.randomUUID();
        // 项目已有的必交材料等风险继续保留，增量只计算本例新增的阶段和任务。
        int baselineRisks=data(getAs(ROOT+"/"+project+"/execution-overview",manager)).path("risks").path("total").asInt();
        for (String kind:List.of("MILESTONE","STAGE","TASK")) {
            UUID id=kind.equals("MILESTONE")?milestone:UUID.randomUUID();
            jdbc.update("INSERT INTO project_work(id,project_id,kind,name,status,progress,due_date) VALUES (?,?,?,?,'NOT_STARTED',0,'2000-01-01')",
                    id,project,kind,"历史执行记录"+kind);
        }
        JsonNode overview=data(getAs(ROOT+"/"+project+"/execution-overview",manager));
        assertThat(overview.path("counts").toString()).contains("STAGE","TASK").doesNotContain("MILESTONE");
        assertThat(overview.path("risks").path("items").toString()).contains("STAGE","TASK").doesNotContain(milestone.toString(),"MILESTONE");
        assertThat(overview.path("risks").path("total").asInt()).isEqualTo(baselineRisks+2);
        JsonNode closure=data(getAs(ROOT+"/"+project+"/closure",manager));
        assertThat(closure.path("risks").toString()).contains("STAGE","TASK").doesNotContain(milestone.toString(),"MILESTONE");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM project_work WHERE id=?",Integer.class,milestone)).isEqualTo(1);
    }

    /** 按已确认协作规则统计有效任务，取消任务退出分母；执行事项不混入，无任务返回 null。 */
    @Test void projectProgressUsesRealTaskCompletionCounts() throws Exception {
        UUID project=create();
        getAs(ROOT+"/"+project,manager).andExpect(jsonPath("$.data.taskTotal").value(0)).andExpect(jsonPath("$.data.progress").isEmpty());
        for (String state:List.of("COMPLETED","IN_PROGRESS","NOT_STARTED","CANCELLED"))
            jdbc.update("INSERT INTO project_work(project_id,kind,name,status,progress) VALUES (?,'TASK',?,?,?)",project,"真实任务"+state,state,state.equals("COMPLETED")?100:0);
        jdbc.update("INSERT INTO project_work(project_id,kind,name,status,progress) VALUES (?,'EXECUTION','排除执行事项','COMPLETED',100)",project);
        getAs(ROOT+"/"+project,manager).andExpect(jsonPath("$.data.taskTotal").value(3)).andExpect(jsonPath("$.data.taskCompleted").value(1)).andExpect(jsonPath("$.data.progress").value(33));
        getAs(ROOT+"?search="+details().get("name"),manager).andExpect(jsonPath("$.data.items[0].progress").value(33));
        getAs(ROOT+"/reports?projectId="+project,manager).andExpect(jsonPath("$.data.summary.tasks").value(3)).andExpect(jsonPath("$.data.summary.completed_tasks").value(1));
        assertThat(jdbc.queryForObject("SELECT has_table_privilege('runshang_runtime','project_annual_number','DELETE,TRUNCATE')",Boolean.class)).isFalse();
        assertThat(jdbc.queryForObject("SELECT has_function_privilege('runshang_runtime','next_project_code()','EXECUTE')",Boolean.class)).isTrue();
    }
    @Test void databaseProtectsReleasedVersionsAndProjectTemplateOrigin() throws Exception {
        UUID project=create();
        assertThatThrownBy(()->jdbc.update("UPDATE project_template_version SET snapshot='{}'::jsonb WHERE id=?",version)).isInstanceOf(org.springframework.dao.DataAccessException.class);
        assertThatThrownBy(()->jdbc.update("DELETE FROM project_template_version WHERE id=?",version)).isInstanceOf(org.springframework.dao.DataAccessException.class);
        assertThatThrownBy(()->jdbc.update("UPDATE project_record SET template_snapshot='{}'::jsonb WHERE id=?",project)).isInstanceOf(org.springframework.dao.DataAccessException.class);
    }

    @Test void runtimeRoleCannotPhysicallyDeleteProjectDataDespiteDeploymentDefaults() {
        for (String table:List.of("project_type","project_template","project_record","project_membership")) {
            assertThat(jdbc.queryForObject("SELECT has_table_privilege('runshang_runtime',?,'SELECT,INSERT,UPDATE')",Boolean.class,table)).isTrue();
            assertThat(jdbc.queryForObject("SELECT has_table_privilege('runshang_runtime',?,'DELETE,TRUNCATE')",Boolean.class,table)).isFalse();
        }
        assertThat(jdbc.queryForObject("SELECT has_table_privilege('runshang_runtime','project_template_version','UPDATE,DELETE,TRUNCATE')",Boolean.class)).isFalse();
        assertThat(jdbc.queryForObject("SELECT has_sequence_privilege('runshang_runtime','project_number','USAGE')",Boolean.class)).isTrue();
    }

    @Test void projectAssociationBlocksDepartmentDisableEvenWithoutActiveEmployees() throws Exception {
        UUID project=create(), emptyDepartment=department(null);
        var details=details(); details.put("departmentId",emptyDepartment);
        write(put(ROOT+"/"+project),Map.of("details",details,"revision",0,"reason","调整至独立项目部门"),admin).andExpect(status().isOk());
        // 组织页面必须提示项目关联，不能只检查员工和子部门。
        var response=write(put("/api/v1/admin/identity/departments/"+emptyDepartment),Map.of("code","KEEP-"+emptyDepartment,"name","项目部门","status","DISABLED","sortOrder",0,"revision",jdbc.queryForObject("SELECT revision FROM iam_department WHERE id=?",Long.class,emptyDepartment),"reason","停用校验"),admin);
        response.andExpect(status().isBadRequest()).andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("1 个未结束项目")));
    }

    @Test void concurrentPublicationProducesOneNewVersionAndOneConflict() throws Exception {
        try (var pool=java.util.concurrent.Executors.newFixedThreadPool(2)) {
            var start=new java.util.concurrent.CountDownLatch(1);
            java.util.concurrent.Callable<Integer> publish=()->{ start.await(); return write(post(TEMPLATES+"/templates/"+template+"/publish"),revisionBody(1),admin).andReturn().getResponse().getStatus(); };
            var first=pool.submit(publish); var second=pool.submit(publish); start.countDown();
            assertThat(List.of(first.get(30,java.util.concurrent.TimeUnit.SECONDS),second.get(30,java.util.concurrent.TimeUnit.SECONDS))).containsExactlyInAnyOrder(200,409);
        }
        assertThat(jdbc.queryForObject("SELECT count(*) FROM project_template_version WHERE template_id=?",Long.class,template)).isEqualTo(2);
    }

    /** 请求在写锁前通过认证也不够，取得锁后必须重新检查最新项目成员关系。 */
    @Test void queuedProjectWriteCannotOutliveMembershipRevocation() throws Exception {
        UUID project=create(); User delegate=user("PROJECT_MANAGER",department(null));
        write(post(ROOT+"/"+project+"/members"),memberBody(delegate,"MANAGER",0),manager).andExpect(status().isOk());
        try (var connection=Objects.requireNonNull(jdbc.getDataSource()).getConnection(); var pool=java.util.concurrent.Executors.newSingleThreadExecutor()) {
            connection.setAutoCommit(false);
            try (var lock=connection.createStatement()) { lock.execute("SELECT pg_advisory_xact_lock(712091008)"); }
            var attempt=pool.submit(()->write(put(ROOT+"/"+project),Map.of("details",details(),"revision",1,"reason","等待中的修改"),delegate).andReturn().getResponse().getStatus());
            boolean waiting=false;
            try {
                long deadline=System.nanoTime()+java.util.concurrent.TimeUnit.SECONDS.toNanos(10);
                while (System.nanoTime()<deadline) {
                    if (Objects.requireNonNull(jdbc.queryForObject("SELECT count(*) FROM pg_stat_activity WHERE wait_event='advisory'",Long.class))>0) { waiting=true; break; }
                    Thread.sleep(25);
                }
                try (var revoke=connection.prepareStatement("UPDATE project_membership SET left_at=now() WHERE project_id=? AND employee_id=? AND left_at IS NULL")) {
                    revoke.setObject(1,project); revoke.setObject(2,delegate.id()); revoke.executeUpdate();
                }
                connection.commit();
            } finally { connection.rollback(); }
            assertThat(waiting).as("请求实际等待项目写锁").isTrue();
            assertThat(attempt.get(30,java.util.concurrent.TimeUnit.SECONDS)).isEqualTo(404);
        }
        assertThat(data(getAs(ROOT+"/"+project,manager)).path("revision").asInt()).isEqualTo(1);
    }

    @Test void paginationAndLiteralSearchRemainInsideAuthorizedScope() throws Exception {
        for (int index=0;index<27;index++) create();
        var first=data(getAs(ROOT,manager)); var next=data(getAs(ROOT+"?page=1",manager));
        assertThat(first.path("total").asInt()).isEqualTo(27); assertThat(first.path("items")).hasSize(25); assertThat(next.path("items")).hasSize(2);
        Set<String> ids=new HashSet<>(); first.path("items").forEach(item->ids.add(item.path("id").asText()));
        next.path("items").forEach(item->assertThat(ids).doesNotContain(item.path("id").asText()));
        assertThat(data(mvc.perform(get(ROOT).param("search","%").cookie(manager.session()))).path("total").asLong()).isZero();
        getAs(ROOT+"?page=-1",manager).andExpect(status().isBadRequest());
    }

    /** 项目先取消再回收；旧详情、工作台统计和公开二维码均隐藏，恢复不清除名单或材料。 */
    @Test void cancelledProjectsRecycleAndRestoreWithoutLosingRelatedRecords() throws Exception {
        UUID project=create(), activity=UUID.randomUUID(), roster=UUID.randomUUID(), node=UUID.randomUUID();
        String endpoint="/api/v1/recycle-bin/PROJECT/"+project;
        write(post(endpoint+"/trash"),revisionBody(0),manager).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("PROJECT_NOT_CANCELLED"));
        write(post(ROOT+"/"+project+"/transition"),Map.of("action","CANCEL","revision",0,"reason","测试取消项目"),manager).andExpect(status().isOk());
        jdbc.update("INSERT INTO project_activity(id,project_id,name,kind,starts_at,ends_at,region,capacity) VALUES (?,?,'回收活动','TRAINING',now(),now()+interval '1 hour','测试地区',20)",activity,project);
        jdbc.update("INSERT INTO activity_roster(id,project_id,activity_id,name) VALUES (?,?,?,'回收测试参会人')",roster,project,activity);
        jdbc.update("INSERT INTO attendance_node(id,project_id,activity_id,name,occurs_at) VALUES (?,?,?,'测试签到',now())",node,project,activity);
        jdbc.update("INSERT INTO activity_registration_link(project_id,activity_id,token,created_by) VALUES (?,?,?,?)",project,activity,"r".repeat(43),manager.id());
        jdbc.update("INSERT INTO activity_wechat_binding(project_id,activity_id,roster_id,token) VALUES (?,?,?,?)",project,activity,roster,"b".repeat(43));
        jdbc.update("INSERT INTO activity_checkin_link(project_id,activity_id,node_id,token,starts_at,ends_at) VALUES (?,?,?,?,now(),now()+interval '1 hour')",project,activity,node,"c".repeat(43));
        long materials=jdbc.queryForObject("SELECT count(*) FROM project_material WHERE project_id=?",Long.class,project);
        write(post(endpoint+"/trash"),revisionBody(1),manager).andExpect(status().isOk());
        getAs(ROOT+"/"+project,manager).andExpect(status().isNotFound());
        getAs(ROOT+"/"+project+"/work?kind=TASK",manager).andExpect(status().isNotFound());
        assertThat(data(getAs(ROOT,manager)).path("total").asInt()).isZero();
        assertThat(data(getAs(ROOT+"/reports",manager)).path("summary").path("projects").asInt()).isZero();
        assertThat(data(getAs(ROOT+"/workspace",manager)).path("counts")).isEmpty();
        for (String url:List.of("registrations/"+"r".repeat(43),"participant-bindings/"+"b".repeat(43),"check-ins/"+"c".repeat(43)))
            mvc.perform(get("/api/v1/public/"+url)).andExpect(status().isNotFound());
        var recycled=data(getAs("/api/v1/recycle-bin?kind=PROJECT",manager));
        assertThat(recycled.path("items").get(0).path("id").asText()).isEqualTo(project.toString());
        assertThat(recycled.path("items").get(0).path("deletedBy").asText()).isNotBlank();
        write(post(endpoint+"/restore"),revisionBody(1),manager).andExpect(status().isConflict());
        write(post(endpoint+"/restore"),revisionBody(2),manager).andExpect(status().isOk());
        getAs(ROOT+"/"+project,manager).andExpect(status().isOk()).andExpect(jsonPath("$.data.status").value("CANCELLED"));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM project_material WHERE project_id=?",Long.class,project)).isEqualTo(materials);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM activity_roster WHERE project_id=?",Long.class,project)).isEqualTo(1L);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM business_audit_log WHERE project_id=? AND action IN ('PROJECT_TRASH','PROJECT_RESTORE')",Long.class,project)).isEqualTo(2L);
    }

    /** 普通成员、同部门只读总监、外部主管、失去管理职责者不能借回收入口越权。 */
    @Test void recycleBinChecksCsrfCurrentManagementAndOptimisticRevision() throws Exception {
        UUID project=create(); String endpoint="/api/v1/recycle-bin/PROJECT/"+project;
        User member=user("PROJECT_MEMBER",department), director=user("DEPARTMENT_MANAGER",department), outsider=user("PROJECT_MANAGER",department(null));
        write(post(ROOT+"/"+project+"/transition"),Map.of("action","CANCEL","revision",0),manager).andExpect(status().isOk());
        mvc.perform(get("/api/v1/recycle-bin?kind=PROJECT")).andExpect(status().isUnauthorized());
        mvc.perform(post(endpoint+"/trash").cookie(manager.session()).contentType("application/json").content("{\"revision\":1}")).andExpect(status().isForbidden());
        write(post(endpoint+"/trash"),revisionBody(1),member).andExpect(status().isForbidden());
        for (User user:List.of(director,outsider)) write(post(endpoint+"/trash"),revisionBody(1),user).andExpect(status().isNotFound());
        write(post(endpoint+"/trash"),revisionBody(0),manager).andExpect(status().isConflict());
        write(post(endpoint+"/trash"),revisionBody(1),manager).andExpect(status().isOk());
        for (User user:List.of(director,outsider)) {
            getAs("/api/v1/recycle-bin?kind=PROJECT",user).andExpect(jsonPath("$.data.total").value(0));
            write(post(endpoint+"/restore"),revisionBody(2),user).andExpect(status().isNotFound());
        }
        // 模拟职责变化，原项目负责人已转交；旧主管即使仍有原子权限也不能恢复该项目。
        jdbc.update("UPDATE project_record SET manager_id=? WHERE id=?",outsider.id(),project);
        jdbc.update("UPDATE project_membership SET left_at=now() WHERE project_id=? AND employee_id=?",project,manager.id());
        write(post(endpoint+"/restore"),revisionBody(2),manager).andExpect(status().isNotFound());
        write(post(endpoint+"/restore"),revisionBody(2),admin).andExpect(status().isOk());
    }

    /** 回收主档阻断新业务选用和全库文件入口，项目历史快照与附件仍可按原授权查看。 */
    @Test void sharedResourcesRecycleWithOriginalStatusAndSnapshotsIntact() throws Exception {
        UUID project=create(), resource=UUID.randomUUID(), usage=UUID.randomUUID(), file=UUID.randomUUID();
        User member=user("PROJECT_MEMBER",department), director=user("DEPARTMENT_MANAGER",department);
        jdbc.update("INSERT INTO business_resource(id,kind,name,profile,status) VALUES (?,'ENTERPRISE','回收测试企业','{}','DISABLED')",resource);
        jdbc.update("INSERT INTO resource_file_version(id,resource_id,name,category,object_key,filename,content_type,size_bytes,sha256,description,uploaded_by,uploaded_at) VALUES (?,?,'图片','图片',?,'photo.png','image/png',100,?,'测试附件',?,now()-interval '2 minutes')",file,resource,file.toString(),"0".repeat(64),admin.id());
        jdbc.update("INSERT INTO project_resource_usage(id,project_id,resource_id,source_resource_id,subject_kind,subject_id,snapshot) VALUES (?,?,?,?,'RESOURCE',?,'{\"name\":\"历史企业\"}')",usage,project,resource,resource,resource);
        String endpoint="/api/v1/recycle-bin/RESOURCE/"+resource;
        write(post(endpoint+"/trash"),revisionBody(0),director).andExpect(status().isForbidden());
        write(post(endpoint+"/trash"),revisionBody(0),member).andExpect(status().isOk());
        getAs("/api/v1/resources?kind=ENTERPRISE&search=回收测试企业",member).andExpect(jsonPath("$.data.total").value(0));
        getAs("/api/v1/resources/"+resource+"/files",member).andExpect(status().isNotFound());
        getAs(ROOT+"/"+project+"/resource-usages/"+usage+"/files",manager).andExpect(status().isOk()).andExpect(jsonPath("$.data[0].id").value(file.toString()));
        write(post(endpoint+"/restore"),revisionBody(1),member).andExpect(status().isOk());
        getAs("/api/v1/resources?kind=ENTERPRISE&search=回收测试企业",member).andExpect(jsonPath("$.data.items[0].status").value("DISABLED"));
        assertThat(jdbc.queryForObject("SELECT snapshot->>'name' FROM project_resource_usage WHERE id=?",String.class,usage)).isEqualTo("历史企业");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM resource_file_version WHERE resource_id=?",Long.class,resource)).isEqualTo(1L);
    }

    /** 回收类型不损坏已建项目，禁止新建及发布；恢复重新供新项目选用，且仅系统管理员可操作。 */
    @Test void projectTypesRecycleWithoutRewritingExistingProjects() throws Exception {
        UUID project=create(); String endpoint="/api/v1/recycle-bin/PROJECT_TYPE/"+type;
        write(post(endpoint+"/trash"),revisionBody(0),manager).andExpect(status().isForbidden());
        write(post(endpoint+"/trash"),revisionBody(0),admin).andExpect(status().isOk());
        getAs(ROOT+"/catalog",manager).andExpect(jsonPath("$.data.types[?(@.id=='"+type+"')]").isEmpty());
        getAs(TEMPLATES,admin).andExpect(jsonPath("$.data.types[?(@.id=='"+type+"')]").isEmpty());
        write(post(ROOT),createBody(),manager).andExpect(status().isConflict());
        write(post(TEMPLATES+"/templates/"+template+"/publish"),revisionBody(1),admin).andExpect(status().isNotFound());
        getAs(ROOT+"/"+project,manager).andExpect(status().isOk()).andExpect(jsonPath("$.data.snapshot.typeName").value("测试项目类型"));
        write(post(endpoint+"/restore"),revisionBody(1),admin).andExpect(status().isOk());
        write(post(ROOT),createBody(),manager).andExpect(status().isOk());
    }

    /** 回收列表使用真正的服务端分页，不能将全部记录塞在一页；请求类型及页容量均为白名单。 */
    @Test void recycleBinPaginationAndInputLimits() throws Exception {
        for (int index=0;index<12;index++) jdbc.update("INSERT INTO business_resource(kind,name,profile,status,deleted_at,deleted_by) VALUES ('VENUE',?,'{}','ACTIVE',now(),?)","分页回收场地"+index,admin.id());
        var first=data(getAs("/api/v1/recycle-bin?kind=RESOURCE&pageSize=10",admin));
        var second=data(getAs("/api/v1/recycle-bin?kind=RESOURCE&pageSize=10&page=1",admin));
        assertThat(first.path("total").asInt()).isEqualTo(12); assertThat(first.path("items")).hasSize(10); assertThat(second.path("items")).hasSize(2);
        Set<String> ids=new HashSet<>(); first.path("items").forEach(item->ids.add(item.path("id").asText()));
        second.path("items").forEach(item->assertThat(ids).doesNotContain(item.path("id").asText()));
        for (String query:List.of("kind=RESOURCE&page=-1","kind=RESOURCE&pageSize=1000","kind=NOT_A_TABLE")) getAs("/api/v1/recycle-bin?"+query,admin).andExpect(status().isBadRequest());
    }

    /** 夹具通过正式登录取得会话和 CSRF；所有角色均先完成短时滑动校验。 */
    UUID department(UUID parent) { UUID id=UUID.randomUUID(); jdbc.update("INSERT INTO iam_department(id,code,name,parent_id) VALUES (?,?,?,?)",id,"D-"+id,"测试部门",parent); return id; }
    User user(String role,UUID dept) throws Exception {
        UUID id=UUID.randomUUID(); String username="project-"+id;
        jdbc.update("INSERT INTO iam_employee(id,department_id,username,display_name,password_hash) VALUES (?,?,?,?,?)",id,dept,username,"测试"+role,passwords.encode(PASSWORD));
        jdbc.update("INSERT INTO iam_employee_role(employee_id,role_id) SELECT ?,id FROM iam_role WHERE code=?",id,role);
        return signIn(id);
    }
    // 独立登录复用正式账号，不能用同一 Cookie 的重复查询代替跨浏览器验证。
    User signIn(UUID id) throws Exception {
        String username="project-"+id;
        var body=new HashMap<String,Object>(); body.put("username",username); body.put("password",PASSWORD);
        var login=mvc.perform(SlideFixture.login(mvc,body,redis)).andExpect(status().isOk()).andReturn();
        Cookie session=login.getResponse().getCookie("RUNSHANG_SESSION");
        var csrf=mvc.perform(get("/api/v1/auth/csrf").cookie(session)).andExpect(status().isOk()).andReturn();
        return new User(id,session,csrf.getResponse().getCookie("XSRF-TOKEN"),mapper.readTree(csrf.getResponse().getContentAsString()).path("data").path("token").asText());
    }
    ResultActions getAs(String url,User user) throws Exception { return mvc.perform(get(url).cookie(user.session())); }
    ResultActions write(MockHttpServletRequestBuilder request,Object body,User user) throws Exception { return mvc.perform(request.cookie(user.session(),user.csrf()).header("X-XSRF-TOKEN",user.token()).contentType("application/json").content(mapper.writeValueAsString(body))); }
    JsonNode data(ResultActions result) throws Exception { return mapper.readTree(result.andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).path("data"); }
    UUID created(ResultActions result) throws Exception { return UUID.fromString(data(result).asText()); }
    UUID create() throws Exception { return created(write(post(ROOT),createBody(),manager)); }
    Map<String,Object> revisionBody(long revision) { return Map.of("revision",revision,"reason","测试确认操作"); }
    Map<String,Object> typeBody(String status) { return new HashMap<>(Map.of("code","TYPE_"+UUID.randomUUID().toString().replace("-","").toUpperCase(Locale.ROOT),"name","测试项目类型","description","临时配置","status",status,"sortOrder",0,"reason","测试创建类型")); }
    Map<String,Object> templateBody(String status) { return new HashMap<>(Map.of("typeId",type,"code","TPL_"+UUID.randomUUID().toString().replace("-","").toUpperCase(Locale.ROOT),"name","测试模板","description","模板快照测试","status",status,"definition",definition(),"reason","测试模板配置")); }
    Map<String,Object> definition() {
        return new HashMap<>(Map.of("modules",List.of(),"stages",List.of(Map.of("code","PREP","name","准备阶段","description","核对项目依据")),
                "milestones",List.of(Map.of("name","计划确认","stageCode","PREP","description","")),"tasks",List.of(Map.of("name","整理需求","stageCode","PREP","description","")),
                "indicators",List.of(Map.of("name","服务企业数","unit","家","target",10,"calculation","按已确认服务记录去重")),
                "materials",List.of(Map.of("name","项目方案","required",true,"description","核对最终版本")),
                "executionTypes",List.of(Map.of("name","走访","description","记录走访结果","fields",List.of("location","result"))),"confirmationRole","DEPARTMENT_MANAGER"));
    }
    Map<String,Object> details() { return new HashMap<>(Map.of("name","project"+department.toString().replace("-",""),"departmentId",department,"managerId",manager.id(),"serviceUnit","委托单位","region","测试地区","targetAudience","企业","objective","验证创建闭环")); }
    Map<String,Object> createBody() { return new HashMap<>(Map.of("typeId",type,"templateVersionId",version,"details",details(),"reason","测试新建项目")); }
    Map<String,Object> memberBody(User employee,String role,long revision) { return Map.of("employeeId",employee.id(),"responsibility",role,"duties","项目协作","revision",revision,"reason","测试项目授权"); }
    record User(UUID id,Cookie session,Cookie csrf,String token) {}
}
