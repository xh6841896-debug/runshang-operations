package com.runshang.ops;

import static org.assertj.core.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.runshang.ops.identity.mfa.MfaSecretCipher;
import com.runshang.ops.identity.mfa.Totp;
import com.runshang.ops.project.WechatIdentityService;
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

/** 通过真实认证、PostgreSQL 和 Redis 验证立项确认、分配撤销及执行风险闭环。 */
@SpringBootTest(properties={"app.security.mfa.enforcement-enabled=true","app.bootstrap-admin.enabled=false","app.registration.public-base-url=http://127.0.0.1:5173"})
@AutoConfigureMockMvc
@org.springframework.test.annotation.DirtiesContext(classMode=org.springframework.test.annotation.DirtiesContext.ClassMode.AFTER_CLASS)
@Testcontainers(disabledWithoutDocker=true)
class ProjectExecutionIntegrationTest {
    // 默认复验加固镜像；离线功能回归允许显式指定已有 PostgreSQL 17 镜像，不放宽数据库权限。
    @Container static final PostgreSQLContainer<?> POSTGRES=new PostgreSQLContainer<>(DockerImageName.parse(System.getProperty("runshang.test.postgres-image","runshang/postgres:17.11-hardened-20261002")).asCompatibleSubstituteFor("postgres"))
            .withInitScript("sql/project_runtime_defaults.sql");
    // 执行业务的会话、一次性凭证和 Lua 限流必须兼容部署采用的加固底座。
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
    // 只隔离外部微信服务；人员绑定、节点签到、权限、CSRF、事务和迁移均使用真实系统及数据库。
    @org.springframework.test.context.bean.override.mockito.MockitoBean WechatIdentityService wechat;
    @org.springframework.test.context.bean.override.mockito.MockitoBean com.runshang.ops.project.files.FileSafety fileSafety;
    @org.springframework.test.context.bean.override.mockito.MockitoBean com.runshang.ops.project.files.PrivateObjectStore objectStore;
    // 渲染集成只隔离付费云调用和后台调度，任务表、登录、授权与幂等都使用真实数据库。
    @org.springframework.test.context.bean.override.mockito.MockitoSpyBean com.runshang.ops.project.VenueRenderClient renderClient;
    @org.springframework.test.context.bean.override.mockito.MockitoBean com.runshang.ops.project.VenueRenderWorker renderWorker;
    @Autowired org.springframework.transaction.PlatformTransactionManager renderTransactions;
    UUID department; User admin,manager; UUID type,template,version;
    @BeforeEach void setup() throws Exception {
        department=department(null); admin=user("SYSTEM_ADMIN",department); manager=user("PROJECT_MANAGER",department);
        type=created(write(post(TEMPLATES+"/types"),typeBody("ACTIVE"),admin));
        template=created(write(post(TEMPLATES+"/templates"),templateBody("ACTIVE"),admin));
        version=created(write(post(TEMPLATES+"/templates/"+template+"/publish"),revisionBody(0),admin));
    }

    /** 项目资料允许后补，但确认人仍必须是项目成员并具有指定角色。 */
    @Test void confirmationAllowsOptionalDetailsButRequiresCurrentMemberAndExactTemplateRole() throws Exception {
        UUID p=create(); User leader=user("DEPARTMENT_MANAGER",department);
        transition(p,"SUBMIT",leader.id(),manager).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_CONFIRMER"));
        add(p,leader); transition(p,"SUBMIT",leader.id(),manager).andExpect(status().isOk());
        transition(p,"CONFIRM",null,manager).andExpect(status().isForbidden());
        transition(p,"CONFIRM",null,admin).andExpect(status().isForbidden());
        assertThat(data(getAs(ROOT+"/workspace",leader)).path("todos").path("items").toString()).contains("CONFIRMATION");
        transition(p,"CONFIRM",null,leader).andExpect(status().isOk());
        assertThat(data(getAs(ROOT+"/"+p,leader)).path("canManage").asBoolean()).isFalse();
        write(post(ROOT+"/"+p+"/work"),work("TASK",manager.id()),leader).andExpect(status().isForbidden());
        assertThat(data(getAs(ROOT+"/workspace",leader)).path("todos").path("total").asInt()).isZero();
    }

    /** 类型角色仍提供默认候选；额外指定员工后只产生该项目确认职责，领导角色兼容历史项目。 */
    @Test void eligibleConfirmersCanBeAddedDirectlyAndChairmanSharesLeadershipConfirmation() throws Exception {
        var typeInput=typeBody("ACTIVE"); typeInput.put("confirmationRole","COMPANY_LEADER");
        UUID leadershipType=created(write(post(TEMPLATES+"/types"),typeInput,admin));
        UUID p=created(write(post(ROOT),Map.of("typeId",leadershipType,"details",details()),manager));
        User chairman=user("CHAIRMAN",department(null)),generalManager=user("COMPANY_LEADER",department),ordinary=user("PROJECT_MEMBER",department);
        var initial=data(getAs(ROOT+"/"+p+"/confirmation",manager));
        assertThat(initial.path("confirmers")).isEmpty();
        assertThat(initial.path("eligibleEmployees").toString()).contains(chairman.id().toString(),generalManager.id().toString(),ordinary.id().toString());
        write(post(ROOT+"/"+p+"/confirmers"),Map.of("employeeId",chairman.id(),"revision",0),manager).andExpect(status().isOk());
        add(p,ordinary);
        assertThat(data(getAs(ROOT+"/"+p+"/confirmation",ordinary)).path("eligibleEmployees")).isEmpty();
        write(post(ROOT+"/"+p+"/confirmers"),Map.of("employeeId",generalManager.id(),"revision",rev(p)),ordinary).andExpect(status().isForbidden());
        transition(p,"SUBMIT",chairman.id(),manager).andExpect(status().isOk());
        assertThat(data(getAs(ROOT+"/workspace",chairman)).path("todos").path("items").toString()).contains("CONFIRMATION");
        transition(p,"CONFIRM",null,chairman).andExpect(status().isOk());
        getAs(ROOT+"/"+p,chairman).andExpect(jsonPath("$.data.canManage").value(false));
        write(post(ROOT+"/"+p+"/closure"),Map.of("action","SUBMIT","confirmerId",chairman.id(),"revision",rev(p),"acknowledged",true),manager).andExpect(status().isOk());
        assertThat(data(getAs(ROOT+"/workspace",chairman)).path("todos").path("items").toString()).contains("CLOSURE");
        write(post(ROOT+"/"+p+"/closure"),Map.of("action","CONFIRM","revision",rev(p),"acknowledged",true),chairman).andExpect(status().isOk());
        getAs(ROOT+"/"+p,manager).andExpect(jsonPath("$.data.status").value("CLOSED"));
    }

    /** 非管理员须经负责人明确指定，才可确认该项目；待办、关闭及撤销均复核当前有效成员。 */
    @Test void explicitlyAssignedEmployeeCanConfirmWithoutGlobalRoleOrManagementEscalation() throws Exception {
        var input=typeBody("ACTIVE"); input.put("confirmationRole","SYSTEM_ADMIN");
        UUID adminType=created(write(post(TEMPLATES+"/types"),input,admin));
        UUID p=created(write(post(ROOT),Map.of("typeId",adminType,"details",details()),manager));
        User employee=user("PROJECT_MEMBER",department(null)),other=user("PROJECT_MEMBER",department);
        assertThat(data(getAs(ROOT+"/"+p+"/confirmation",manager)).path("eligibleEmployees").toString()).contains(employee.id().toString());
        add(p,employee); add(p,other);
        transition(p,"SUBMIT",employee.id(),manager).andExpect(status().isBadRequest());
        write(post(ROOT+"/"+p+"/confirmers"),Map.of("employeeId",other.id(),"revision",rev(p)),employee).andExpect(status().isForbidden());
        long revision=rev(p);
        write(post(ROOT+"/"+p+"/confirmers"),Map.of("employeeId",employee.id(),"revision",revision),manager).andExpect(status().isOk());
        assertThat(rev(p)).isEqualTo(revision+1);
        assertThat(jdbc.queryForObject("SELECT confirmation_allowed FROM project_membership WHERE project_id=? AND employee_id=? AND left_at IS NULL",Boolean.class,p,employee.id())).isTrue();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM iam_employee_role er JOIN iam_role r ON r.id=er.role_id WHERE er.employee_id=? AND r.code='SYSTEM_ADMIN'",Long.class,employee.id())).isZero();
        UUID unrelated=create(); add(unrelated,employee);
        transition(unrelated,"SUBMIT",employee.id(),manager).andExpect(status().isBadRequest());
        write(post(ROOT+"/"+p+"/confirmers"),Map.of("employeeId",other.id(),"revision",revision),manager).andExpect(status().isConflict());
        transition(p,"SUBMIT",employee.id(),manager).andExpect(status().isOk());
        assertThat(data(getAs(ROOT+"/workspace",employee)).path("todos").path("items").toString()).contains("CONFIRMATION");
        transition(p,"CONFIRM",null,other).andExpect(status().isForbidden());
        transition(p,"CONFIRM",null,employee).andExpect(status().isOk());
        getAs(ROOT+"/"+p,employee).andExpect(jsonPath("$.data.canManage").value(false));
        write(post(ROOT+"/"+p+"/work"),work("TASK",employee.id()),employee).andExpect(status().isForbidden());
        write(post(ROOT+"/"+p+"/closure"),Map.of("action","SUBMIT","confirmerId",employee.id(),"revision",rev(p),"acknowledged",true),manager).andExpect(status().isOk());
        assertThat(data(getAs(ROOT+"/workspace",employee)).path("todos").path("items").toString()).contains("CLOSURE");
        write(post(ROOT+"/"+p+"/closure"),Map.of("action","RETURN","revision",rev(p),"acknowledged",true,"reason","继续执行"),employee).andExpect(status().isOk());
        write(post(ROOT+"/"+p+"/members/"+employee.id()+"/remove"),revisionBody(rev(p)),manager).andExpect(status().isOk());
        add(p,employee);
        assertThat(data(getAs(ROOT+"/"+p+"/confirmation",manager)).path("confirmers").toString()).doesNotContain(employee.id().toString());
        assertThat(jdbc.queryForObject("SELECT confirmation_allowed FROM project_membership WHERE project_id=? AND employee_id=? AND left_at IS NULL",Boolean.class,p,employee.id())).isFalse();
    }

    /** 指定确认人保留现有管理职责；停用员工或部门后不得继续加入确认候选。 */
    @Test void assigningConfirmerPreservesMembershipAndRejectsDisabledEmployees() throws Exception {
        UUID p=create(); User employee=user("PROJECT_MANAGER",department),disabled=user("PROJECT_MEMBER",department(null));
        write(post(ROOT+"/"+p+"/members"),memberBody(employee,"MANAGER",rev(p)),manager).andExpect(status().isOk());
        write(post(ROOT+"/"+p+"/confirmers"),Map.of("employeeId",employee.id(),"revision",rev(p)),manager).andExpect(status().isOk());
        assertThat(jdbc.queryForObject("SELECT responsibility FROM project_membership WHERE project_id=? AND employee_id=? AND left_at IS NULL",String.class,p,employee.id())).isEqualTo("MANAGER");
        write(post(ROOT+"/"+p+"/members"),memberBody(employee,"MANAGER",rev(p)),manager).andExpect(status().isOk());
        assertThat(jdbc.queryForObject("SELECT confirmation_allowed FROM project_membership WHERE project_id=? AND employee_id=? AND left_at IS NULL",Boolean.class,p,employee.id())).isTrue();
        jdbc.update("UPDATE iam_employee SET status='DISABLED' WHERE id=?",employee.id());
        assertThat(data(getAs(ROOT+"/"+p+"/confirmation",manager)).path("confirmers").toString()).doesNotContain(employee.id().toString());
        jdbc.update("UPDATE iam_employee SET status='DISABLED' WHERE id=?",disabled.id());
        write(post(ROOT+"/"+p+"/confirmers"),Map.of("employeeId",disabled.id(),"revision",rev(p)),manager).andExpect(status().isBadRequest());
        jdbc.update("UPDATE iam_employee SET status='ACTIVE' WHERE id=?",disabled.id());
        jdbc.update("UPDATE iam_department SET status='DISABLED' WHERE id=(SELECT department_id FROM iam_employee WHERE id=?)",disabled.id());
        write(post(ROOT+"/"+p+"/confirmers"),Map.of("employeeId",disabled.id(),"revision",rev(p)),manager).andExpect(status().isBadRequest());
        assertThat(data(getAs(ROOT+"/"+p+"/confirmation",manager)).path("eligibleEmployees").toString()).doesNotContain(disabled.id().toString());
    }

    /** 总监只能在自己可管理的项目选用启用资源，目录不泄露联系人；真实活动及任务关联也须可保存。 */
    @Test void directorCanSelectAndUseProjectResourcesWithoutOpeningGlobalDirectory() throws Exception {
        User director=user("DEPARTMENT_MANAGER",department),colleague=user("DEPARTMENT_MANAGER",department),outsider=user("DEPARTMENT_MANAGER",department(null));
        var d=details(); d.put("managerId",director.id()); var create=createBody(); create.put("details",d);
        UUID p=created(write(post(ROOT),create,admin));
        write(put(ROOT+"/"+p+"/modules"),Map.of("modules",List.of("activities"),"revision",0),director).andExpect(status().isOk());
        write(post(ROOT+"/"+p+"/transition"),Map.of("action","SUBMIT","revision",1,"confirmerId",director.id()),director).andExpect(status().isOk());
        write(post(ROOT+"/"+p+"/transition"),Map.of("action","CONFIRM","revision",2),director).andExpect(status().isOk());
        UUID venue=resource("VENUE","ACTIVE"),enterprise=resource("ENTERPRISE","ACTIVE");
        var choices=data(getAs(ROOT+"/"+p+"/resource-options?kind=VENUE",director));
        assertThat(choices.path("items").toString()).contains(venue.toString()).doesNotContain("profile","creditCode","coverId");
        getAs(ROOT+"/"+p+"/resource-options?kind=VENUE",colleague).andExpect(status().isForbidden());
        getAs(ROOT+"/"+p+"/resource-options?kind=VENUE",outsider).andExpect(status().isNotFound());
        getAs("/api/v1/resources?kind=VENUE",director).andExpect(status().isForbidden());
        // 活动地区已是必填项；资源权限测试仍须提交有效业务资料后再检查关联与授权。
        var activityInput=new HashMap<String,Object>(Map.of("name","总监场地关联测试","kind","TRAINING","region","福州","startsAt","2026-10-20T09:35:00+08:00","endsAt","2026-10-20T12:45:00+08:00","venueId",venue,"revision",0));
        UUID a=created(write(post(ROOT+"/"+p+"/activities"),activityInput,director));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM project_resource_usage WHERE project_id=? AND source_resource_id=? AND subject_id=?",Long.class,p,venue,a)).isEqualTo(1);
        var taskInput=work("TASK",director.id()); taskInput.put("enterpriseId",enterprise);
        UUID task=created(write(post(ROOT+"/"+p+"/work"),taskInput,director));
        assertThat(jdbc.queryForObject("SELECT enterprise_id FROM project_work WHERE id=?",UUID.class,task)).isEqualTo(enterprise);
    }
    @Test void rejectReturnWithdrawCancelReopenAndDuplicateSubmissionKeepOnePlanCopy() throws Exception {
        UUID p=create(); complete(p); User leader=user("DEPARTMENT_MANAGER",department); add(p,leader);
        transition(p,"SUBMIT",leader.id(),manager).andExpect(status().isOk());
        long revision=rev(p);
        write(post(ROOT+"/"+p+"/transition"),Map.of("revision",revision-1,"action","SUBMIT","confirmerId",leader.id(),"reason","重复提交"),manager).andExpect(status().isConflict());
        transition(p,"RETURN",null,leader).andExpect(status().isOk());
        transition(p,"SUBMIT",leader.id(),manager).andExpect(status().isOk());
        transition(p,"WITHDRAW",null,manager).andExpect(status().isOk());
        transition(p,"SUBMIT",leader.id(),manager).andExpect(status().isOk());
        transition(p,"CONFIRM",null,leader).andExpect(status().isOk());
        transition(p,"CANCEL",null,manager).andExpect(status().isOk());
        write(post(ROOT+"/"+p+"/work"),work("TASK",manager.id()),manager).andExpect(status().isBadRequest());
        transition(p,"REOPEN",null,manager).andExpect(status().isOk());
        transition(p,"SUBMIT",leader.id(),manager).andExpect(status().isOk());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM project_work WHERE project_id=?",Long.class,p)).isEqualTo(3);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM project_indicator WHERE project_id=?",Long.class,p)).isEqualTo(1);
    }
    @Test void removedConfirmationRoleCannotConfirmAndManagerCanWithdrawToRepair() throws Exception {
        UUID p=create(); complete(p); User leader=user("DEPARTMENT_MANAGER",department); add(p,leader);
        transition(p,"SUBMIT",leader.id(),manager).andExpect(status().isOk());
        jdbc.update("DELETE FROM iam_employee_role WHERE employee_id=?",leader.id());
        // 撤销角色会提升安全版本；旧会话应先被撤销，不能继续按已认证身份返回权限不足。
        transition(p,"CONFIRM",null,leader).andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("SESSION_REVOKED"));
        transition(p,"WITHDRAW",null,manager).andExpect(status().isOk());
    }
    @Test void assignedMemberCanExecuteButCannotEditPlanOrOthersWorkAndReassignmentRevokes() throws Exception {
        UUID p=active(); User member=user("PROJECT_MEMBER",department(null)); add(p,member);
        UUID w=created(write(post(ROOT+"/"+p+"/work"),work("TASK",member.id()),manager));
        write(post(ROOT+"/"+p+"/work/"+w+"/progress"),progress(0,"IN_PROGRESS",30),member).andExpect(status().isOk());
        var update=work("TASK",manager.id()); update.put("revision",1);
        write(put(ROOT+"/"+p+"/work/"+w),update,member).andExpect(status().isForbidden());
        write(post(ROOT+"/"+p+"/work/"+w+"/logs"),Map.of("content","已完成第一轮资料核对"),member).andExpect(status().isOk());
        write(put(ROOT+"/"+p+"/work/"+w),update,manager).andExpect(status().isOk());
        write(post(ROOT+"/"+p+"/work/"+w+"/progress"),progress(2,"COMPLETED",100),member).andExpect(status().isForbidden());
        write(post(ROOT+"/"+p+"/members/"+member.id()+"/remove"),revisionBody(rev(p)),manager).andExpect(status().isOk());
        getAs(ROOT+"/"+p+"/work?kind=TASK",member).andExpect(status().isNotFound());
        getAs(ROOT+"/"+p+"/work/"+w+"/logs",member).andExpect(status().isNotFound());
        assertThat(data(getAs(ROOT+"/workspace",member)).path("todos").path("total").asInt()).isZero();
    }
    @Test void collaborationAssignmentAndLeaderReadOnlyAreEnforcedSeparately() throws Exception {
        UUID p=active(); User member=user("PROJECT_MEMBER",department),leader=user("COMPANY_LEADER",department); add(p,member); add(p,leader);
        var body=work("TASK",manager.id()); body.put("collaborators",List.of(member.id(),leader.id()));
        UUID w=created(write(post(ROOT+"/"+p+"/work"),body,manager));
        write(post(ROOT+"/"+p+"/work/"+w+"/progress"),progress(0,"BLOCKED",20),member).andExpect(status().isOk());
        write(post(ROOT+"/"+p+"/work/"+w+"/progress"),progress(1,"IN_PROGRESS",30),leader).andExpect(status().isForbidden());
    }
    @Test void crossProjectReferencesAndUnknownExecutionTypesAreRejectedWithoutAudit() throws Exception {
        UUID p=active(),other=active();
        UUID stage=UUID.fromString(data(getAs(ROOT+"/"+other+"/work?kind=STAGE",manager)).path("items").get(0).path("id").asText());
        var body=work("TASK",manager.id()); body.put("stageId",stage);
        write(post(ROOT+"/"+p+"/work"),body,manager).andExpect(status().isBadRequest());
        body=work("EXECUTION",manager.id()); body.put("executionType","未启用事项");
        write(post(ROOT+"/"+p+"/work"),body,manager).andExpect(status().isBadRequest());
        body.put("executionType","走访"); body.put("participants","未启用字段");
        write(post(ROOT+"/"+p+"/work"),body,manager).andExpect(status().isBadRequest());
        body.put("participants",""); UUID w=created(write(post(ROOT+"/"+p+"/work"),body,manager));
        write(post(ROOT+"/"+other+"/work/"+w+"/progress"),progress(0,"IN_PROGRESS",20),manager).andExpect(status().isNotFound());
    }
    /** 关联保存、回显、清除与企业快照均走真实 API；旧任务无需关联仍可维护。 */
    @Test void taskBusinessRelationsRoundTripAndKeepEnterpriseSnapshot() throws Exception {
        UUID p=active(); enableModules(p,List.of("activities")); UUID a=activity(p),m=material(p),e=resource("ENTERPRISE","ACTIVE");
        var body=work("TASK",manager.id()); body.put("activityId",a); body.put("materialId",m); body.put("enterpriseId",e);
        UUID task=created(write(post(ROOT+"/"+p+"/work"),body,manager));
        var row=data(getAs(ROOT+"/"+p+"/work?kind=TASK",manager)).path("items");
        assertThat(row.toString()).contains(a.toString(),m.toString(),e.toString(),"关联测试企业");
        jdbc.update("UPDATE business_resource SET name='主档新名称',status='DISABLED' WHERE id=?",e);
        body.put("revision",1); // 先更新一次以核验乐观锁不能凭新版本跳过。
        write(put(ROOT+"/"+p+"/work/"+task),body,manager).andExpect(status().isConflict());
        body.put("revision",0); write(put(ROOT+"/"+p+"/work/"+task),body,manager).andExpect(status().isOk());
        assertThat(data(getAs(ROOT+"/"+p+"/work?kind=TASK",manager)).toString()).contains("关联测试企业").doesNotContain("主档新名称");
        body.put("revision",1); body.remove("activityId"); body.remove("materialId"); body.remove("enterpriseId");
        write(put(ROOT+"/"+p+"/work/"+task),body,manager).andExpect(status().isOk());
        var saved=jdbc.queryForMap("SELECT activity_id,enterprise_id,material_id FROM project_work WHERE id=?",task);
        assertThat(saved.values()).containsOnlyNulls();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM project_resource_usage WHERE project_id=? AND subject_id=? AND subject_kind='TASK_ENTERPRISE'",Long.class,p,task)).isEqualTo(1);
        assertThat(data(getAs(ROOT+"/"+p+"/audit",manager)).toString()).contains(a.toString(),m.toString(),e.toString());
    }
    /** 应用校验和数据库复合外键分别拒绝跨项目；模块关闭、错误资源与成员改计划不能写入。 */
    @Test void taskBusinessRelationsRejectInvalidScopeKindModuleAndResource() throws Exception {
        UUID p=active(),other=active(); enableModules(p,List.of("activities")); enableModules(other,List.of("activities"));
        UUID a=activity(other),m=material(other); var body=work("TASK",manager.id());
        body.put("activityId",a); write(post(ROOT+"/"+p+"/work"),body,manager).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_WORK_RELATION"));
        body.remove("activityId"); body.put("materialId",m); write(post(ROOT+"/"+p+"/work"),body,manager).andExpect(status().isBadRequest());
        body.remove("materialId"); body.put("enterpriseId",resource("LECTURER","ACTIVE")); write(post(ROOT+"/"+p+"/work"),body,manager).andExpect(status().isBadRequest());
        body.put("enterpriseId",resource("ENTERPRISE","DISABLED")); write(post(ROOT+"/"+p+"/work"),body,manager).andExpect(status().isBadRequest());
        body.put("enterpriseId",UUID.randomUUID()); write(post(ROOT+"/"+p+"/work"),body,manager).andExpect(status().isNotFound());
        body.remove("enterpriseId"); body.put("materialId",material(p)); body.put("kind","MILESTONE"); write(post(ROOT+"/"+p+"/work"),body,manager).andExpect(status().isBadRequest());
        body.remove("materialId"); body.put("kind","TASK"); body.put("activityId",activity(p)); UUID disabled=active();
        write(post(ROOT+"/"+disabled+"/work"),body,manager).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("MODULE_DISABLED"));
        var options=data(getAs(ROOT+"/"+p+"/work-options",manager)); assertThat(options.path("activities").size()).isEqualTo(1); assertThat(options.toString()).doesNotContain(a.toString(),m.toString());
        assertThat(data(getAs(ROOT+"/"+disabled+"/work-options",manager)).path("activities").isEmpty()).isTrue();
        UUID task=created(write(post(ROOT+"/"+p+"/work"),work("TASK",manager.id()),manager));
        assertThatThrownBy(()->jdbc.update("UPDATE project_work SET activity_id=? WHERE id=?",a,task)).isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
        assertThatThrownBy(()->jdbc.update("UPDATE project_work SET material_id=? WHERE id=?",m,task)).isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
        User member=user("PROJECT_MEMBER",department); add(p,member);
        write(put(ROOT+"/"+p+"/work/"+task),work("TASK",manager.id()),member).andExpect(status().isForbidden());
        User outsider=user("PROJECT_MANAGER",department(null)); getAs(ROOT+"/"+p+"/work-options",outsider).andExpect(status().isNotFound());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM business_audit_log WHERE project_id=? AND action='WORK_CREATE'",Long.class,p)).isEqualTo(1);
    }
    /** 实名名单关联和匿名答卷共同计数；其他活动、项目人员及未启用名单模块必须拒绝。 */
    @Test void evaluationRosterIsOptionalScopedAndIncludedInResults() throws Exception {
        UUID p=active(); enableModules(p,List.of("activities","roster","evaluation")); UUID a=activity(p),second=activity(p);
        String surveys=ROOT+"/"+p+"/activities/"+a+"/surveys";
        UUID survey=created(write(post(surveys),Map.of("name","关联评价","targetKind","ACTIVITY","questions",List.of(Map.of("code","score","title","满意度","type","SCORE","required",true,"options",List.of())),"enabled",true,"revision",0,"reason","登记评价问卷"),manager));
        UUID person=UUID.randomUUID(),wrongPerson=UUID.randomUUID();
        jdbc.update("INSERT INTO activity_roster(id,project_id,activity_id,name) VALUES (?,?,?,'当前场次人员'),(?,?,?,'其他场次人员')",person,p,a,wrongPerson,p,second);
        var response=new HashMap<String,Object>(Map.of("respondentName","","phone","","answers",Map.of("score",5),"duplicateAcknowledged",false,"reason","逐份录入评价"));
        UUID anonymous=created(write(post(surveys+"/"+survey+"/responses"),response,manager));
        response.put("rosterId",person); UUID linked=created(write(post(surveys+"/"+survey+"/responses"),response,manager));
        assertThat(jdbc.queryForObject("SELECT roster_id FROM evaluation_response WHERE id=?",UUID.class,anonymous)).isNull();
        assertThat(jdbc.queryForObject("SELECT roster_id FROM evaluation_response WHERE id=?",UUID.class,linked)).isEqualTo(person);
        response.put("rosterId",wrongPerson); write(post(surveys+"/"+survey+"/responses"),response,manager).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("SURVEY_ROSTER_SCOPE"));
        UUID other=active(); enableModules(other,List.of("activities","roster")); UUID otherActivity=activity(other),otherPerson=UUID.randomUUID();
        jdbc.update("INSERT INTO activity_roster(id,project_id,activity_id,name) VALUES (?,?,?,'其他项目人员')",otherPerson,other,otherActivity);
        response.put("rosterId",otherPerson); write(post(surveys+"/"+survey+"/responses"),response,manager).andExpect(status().isBadRequest());
        UUID noRoster=active(); enableModules(noRoster,List.of("activities","evaluation")); UUID noRosterActivity=activity(noRoster);
        String noRosterSurveys=ROOT+"/"+noRoster+"/activities/"+noRosterActivity+"/surveys";
        UUID noRosterSurvey=created(write(post(noRosterSurveys),Map.of("name","匿名评价","targetKind","ACTIVITY","questions",List.of(Map.of("code","score","title","满意度","type","SCORE","required",true,"options",List.of())),"enabled",true,"revision",0,"reason","登记匿名问卷"),manager));
        response.put("rosterId",person);
        write(post(noRosterSurveys+"/"+noRosterSurvey+"/responses"),response,manager).andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("MODULE_DISABLED"));
        response.remove("rosterId"); created(write(post(noRosterSurveys+"/"+noRosterSurvey+"/responses"),response,manager));
        var results=data(getAs(surveys+"/"+survey+"/responses",manager));
        assertThat(results.path("total").asInt()).isEqualTo(2); assertThat(results.path("items").toString()).contains(person.toString());
        assertThat(results.path("scores").get(0).path("count").asInt()).isEqualTo(2);
        User outsider=user("PROJECT_MANAGER",department(null)); write(post(surveys+"/"+survey+"/responses"),response,outsider).andExpect(status().isNotFound());
    }
    /** 巨整数不可截断成合法评分；历史上限以上的数据必须完整导出且保留文本单元格。 */
    @Test void scoreOverflowIsRejectedAndLargeEvaluationExportIsComplete() throws Exception {
        UUID p=active(); enableModules(p,List.of("activities","evaluation")); UUID a=activity(p);
        String surveys=ROOT+"/"+p+"/activities/"+a+"/surveys";
        UUID survey=created(write(post(surveys),Map.of("name","边界评价","targetKind","ACTIVITY","questions",List.of(Map.of("code","score","title","满意度","type","SCORE","required",true,"options",List.of())),"enabled",true,"revision",0,"reason","回归测试"),manager));
        write(post(surveys+"/"+survey+"/responses"),Map.of("respondentName","","phone","","answers",Map.of("score",4294967297L),"duplicateAcknowledged",false,"reason","溢出回归"),manager).andExpect(status().isBadRequest());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM evaluation_response WHERE survey_id=?",Integer.class,survey)).isZero();
        jdbc.update("INSERT INTO evaluation_response(project_id,activity_id,survey_id,respondent_name,phone,answers,actor_id) SELECT ?,?,?, '人员'||n,'','{\"score\":5}'::jsonb,? FROM generate_series(1,5001) n",p,a,survey,manager.id());
        byte[] bytes=write(post(ROOT+"/"+p+"/export?kind=EVALUATION&activityId="+a+"&subjectId="+survey),Map.of(),manager).andExpect(status().isOk()).andReturn().getResponse().getContentAsByteArray();
        try(var workbook=new org.apache.poi.xssf.usermodel.XSSFWorkbook(new java.io.ByteArrayInputStream(bytes))) {
            var sheet=workbook.getSheetAt(0); assertThat(sheet.getLastRowNum()).isEqualTo(5001);
            Set<String> names=new HashSet<>(); for(int i=1;i<=5001;i++) names.add(sheet.getRow(i).getCell(0).getStringCellValue());
            assertThat(names).hasSize(5001).contains("人员1","人员5001");
        }
    }
    /** 无 TTL 的历史限流键会恢复窗口，重复失败不会留下永久封禁。 */
    @Test void loginThrottleRepairsPersistentCountersAtomically() throws Exception {
        var properties=new com.runshang.ops.identity.config.SecurityProperties(List.of(),List.of(),new com.runshang.ops.identity.config.SecurityProperties.Login(5,20,java.time.Duration.ofMinutes(15)),new com.runshang.ops.identity.config.SecurityProperties.Mfa(true));
        var service=new com.runshang.ops.identity.auth.LoginThrottleService(redis,properties);
        String user="ttl-"+UUID.randomUUID(),ip="192.0.2.1";
        Set<String> existing=redis.keys("runshang:auth:failure:*");
        service.recordFailure(user,ip);
        Set<String> keys=redis.keys("runshang:auth:failure:*"); keys.removeAll(existing);
        // 从服务实际产生的键定位账号，避免把内部哈希算法复制进测试。
        assertThat(keys).hasSize(2);
        for(String key:keys) redis.persist(key);
        service.recordFailure(user,ip);
        assertThat(keys.stream().filter(key -> redis.getExpire(key)>0).count()).isEqualTo(2);
    }
    /** 普通项目事务共享身份锁；另一项目仍可写入，组织排他锁不能穿透在途事务。 */
    @Test void independentProjectWritesProceedWhileIdentityMutationWaits() throws Exception {
        UUID first=active(),second=active();
        try(var connection=Objects.requireNonNull(jdbc.getDataSource()).getConnection()) {
            connection.setAutoCommit(false);
            try(var statement=connection.createStatement()) { statement.execute("SELECT pg_advisory_xact_lock_shared(712091008)"); statement.execute("SELECT id FROM project_record WHERE id='"+first+"' FOR UPDATE"); }
            try(var executor=java.util.concurrent.Executors.newSingleThreadExecutor()) {
                var future=executor.submit(() -> write(post(ROOT+"/"+second+"/work"),work("TASK",manager.id()),manager).andExpect(status().isOk()));
                try { future.get(5,java.util.concurrent.TimeUnit.SECONDS); assertThat(jdbc.queryForObject("SELECT pg_try_advisory_xact_lock(712091008)",Boolean.class)).isFalse(); }
                finally { connection.rollback(); }
            }
        }
    }
    /** 未执行安排允许改讲师；已确认安排必须取消后另建，取消释放冲突并保留材料历史。 */
    @Test void agendaCorrectionAndCancellationRetainHistoryWithoutPhantomConflicts() throws Exception {
        UUID p=active(); enableModules(p,List.of("activities","lecturers","evaluation")); UUID a=activity(p);
        UUID lecturer=resource("LECTURER","ACTIVE"), replacement=resource("LECTURER","ACTIVE");
        var times=jdbc.queryForMap("SELECT starts_at,ends_at FROM project_activity WHERE id=?",a);
        var body=new HashMap<String,Object>(Map.of("name","待授课程","kind","COURSE","sortOrder",0,"startsAt",((java.sql.Timestamp)times.get("starts_at")).toInstant().toString(),"endsAt",((java.sql.Timestamp)times.get("ends_at")).toInstant().toString(),"lecturerId",lecturer,"description","","revision",0,"conflictAcknowledged",false,"reason","安排讲师"));
        String root=ROOT+"/"+p+"/activities/"+a+"/agenda";
        UUID agenda=created(write(post(root),body,manager)); body.put("lecturerId",replacement);
        write(put(root+"/"+agenda),body,manager).andExpect(status().isOk());
        write(post(root+"/"+agenda+"/confirm"),revisionBody(1),manager).andExpect(status().isOk());
        body.put("lecturerId",lecturer); body.put("revision",2);
        write(put(root+"/"+agenda),body,manager).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("LECTURER_HISTORY"));
        // 普通编辑重置当前确认状态后，历史确认仍阻止把旧安排改指另一讲师。
        body.put("lecturerId",replacement); write(put(root+"/"+agenda),body,manager).andExpect(status().isOk());
        body.put("lecturerId",lecturer); body.put("revision",3);
        write(put(root+"/"+agenda),body,manager).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("LECTURER_HISTORY"));
        write(post(root+"/"+agenda+"/cancel"),revisionBody(3),manager).andExpect(status().isOk());
        assertThat(jdbc.queryForObject("SELECT cancelled FROM activity_agenda WHERE id=?",Boolean.class,agenda)).isTrue();
        // 课件随取消转为免交；议程已不再自动生成聘请依据。
        assertThat(jdbc.queryForObject("SELECT count(*) FROM project_material WHERE agenda_id=? AND status='EXEMPT' AND agenda_material_kind='COURSEWARE'",Long.class,agenda)).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM project_material WHERE agenda_id=? AND agenda_material_kind='EVIDENCE'",Long.class,agenda)).isZero();
        body.put("lecturerId",replacement); body.put("revision",0); created(write(post(root),body,manager));
        write(post(root+"/"+agenda+"/confirm"),revisionBody(4),manager).andExpect(status().isBadRequest());
    }
    /** 多部分上传省略原因仍保留扫描流程、文件版本和审计；业务名称与超长原因继续受限。 */
    @Test void multipartMaterialUploadAllowsOmittedReason() throws Exception {
        UUID p=active(),m=material(p);
        org.mockito.Mockito.when(fileSafety.prepare(org.mockito.ArgumentMatchers.any())).thenReturn(new com.runshang.ops.project.files.FileSafety.CleanFile("test.pdf","application/pdf",new byte[]{1,2,3}));
        long revision=jdbc.queryForObject("SELECT revision FROM project_material WHERE id=?",Long.class,m);
        UUID file=created(mvc.perform(multipart(ROOT+"/"+p+"/materials/"+m+"/files").file(new org.springframework.mock.web.MockMultipartFile("file","test.pdf","application/pdf",new byte[]{1}))
            .param("revision",Long.toString(revision)).cookie(manager.session(),manager.csrf()).header("X-XSRF-TOKEN",manager.token())));
        assertThat(jdbc.queryForObject("SELECT description FROM material_file_version WHERE id=?",String.class,file)).isEmpty();
        var log=jdbc.queryForMap("SELECT actor_employee_id,request_id,reason,after_data::text FROM business_audit_log WHERE action='MATERIAL_FILE_UPLOAD' AND resource_id=?",file.toString());
        assertThat(log.get("actor_employee_id")).isEqualTo(manager.id()); assertThat(log.get("request_id").toString()).isNotBlank();
        assertThat(log.get("reason")).isEqualTo(""); assertThat(log.get("after_data").toString()).contains("test.pdf");
        mvc.perform(multipart(ROOT+"/"+p+"/materials/"+m+"/files").file(new org.springframework.mock.web.MockMultipartFile("file","test.pdf","application/pdf",new byte[]{1}))
            .param("revision",Long.toString(revision+1)).param("reason","a".repeat(1001)).cookie(manager.session(),manager.csrf()).header("X-XSRF-TOKEN",manager.token()))
            .andExpect(status().isBadRequest());
    }
    /** 指派成员可以向本人材料继续追加，旧定稿不会锁住收集，冻结和改派继续阻挡写入。 */
    @Test void assignedMaterialOwnerCanUploadWithoutGainingManagementRights() throws Exception {
        UUID p=active(),m=material(p); User assigned=user("PROJECT_MEMBER",department),other=user("PROJECT_MEMBER",department);
        add(p,assigned); add(p,other); jdbc.update("UPDATE project_material SET owner_id=? WHERE id=?",assigned.id(),m);
        org.mockito.Mockito.when(fileSafety.available()).thenReturn(true);
        org.mockito.Mockito.when(fileSafety.prepare(org.mockito.ArgumentMatchers.any())).thenReturn(new com.runshang.ops.project.files.FileSafety.CleanFile("test.pdf","application/pdf",new byte[]{1,2,3}));
        String root=ROOT+"/"+p+"/materials/"+m;
        getAs(ROOT+"/"+p+"/materials",assigned).andExpect(jsonPath("$.data.items[0].canUpload").value(true));
        getAs(root+"/files",other).andExpect(jsonPath("$.data.canUpload").value(false));
        long revision=jdbc.queryForObject("SELECT revision FROM project_material WHERE id=?",Long.class,m);
        UUID file=created(uploadMaterial(p,m,revision,assigned));
        assertThat(jdbc.queryForObject("SELECT uploaded_by FROM material_file_version WHERE id=?",UUID.class,file)).isEqualTo(assigned.id());
        uploadMaterial(p,m,revision+1,other).andExpect(status().isForbidden());
        write(post(root+"/final-version"),Map.of("versionId",file,"revision",revision+1),assigned).andExpect(status().isForbidden());
        jdbc.update("UPDATE project_material SET final_version_id=?,status='COMPLETED' WHERE id=?",file,m);
        getAs(root+"/files",assigned).andExpect(jsonPath("$.data.canUpload").value(true));
        created(uploadMaterial(p,m,revision+1,assigned));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM material_file_version WHERE material_id=?",Long.class,m)).isEqualTo(2L);
        jdbc.update("UPDATE project_record SET status='PENDING_CLOSE' WHERE id=?",p);
        getAs(root+"/files",assigned).andExpect(jsonPath("$.data.canUpload").value(false));
        uploadMaterial(p,m,revision+2,assigned).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("PROJECT_READ_ONLY_STATE"));
        jdbc.update("UPDATE project_record SET status='ACTIVE' WHERE id=?",p);
        jdbc.update("UPDATE project_membership SET left_at=now() WHERE project_id=? AND employee_id=? AND left_at IS NULL",p,assigned.id());
        uploadMaterial(p,m,revision+2,assigned).andExpect(status().isNotFound());
    }

    /** 扫描期间材料改派后重新鉴权，旧负责人不能提交文件版本或留下上传审计。 */
    @Test void reassignmentDuringScanningRevokesMaterialOwnerUpload() throws Exception {
        UUID p=active(),m=material(p); User assigned=user("PROJECT_MEMBER",department),replacement=user("PROJECT_MEMBER",department);
        add(p,assigned); add(p,replacement); jdbc.update("UPDATE project_material SET owner_id=? WHERE id=?",assigned.id(),m);
        org.mockito.Mockito.when(fileSafety.prepare(org.mockito.ArgumentMatchers.any())).thenAnswer(invocation -> {
            jdbc.update("UPDATE project_material SET owner_id=? WHERE id=?",replacement.id(),m);
            return new com.runshang.ops.project.files.FileSafety.CleanFile("test.pdf","application/pdf",new byte[]{1,2,3});
        });
        long revision=jdbc.queryForObject("SELECT revision FROM project_material WHERE id=?",Long.class,m);
        uploadMaterial(p,m,revision,assigned).andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("MATERIAL_UPLOAD_FORBIDDEN"));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM material_file_version WHERE material_id=?",Long.class,m)).isZero();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM business_audit_log WHERE project_id=? AND action='MATERIAL_FILE_UPLOAD'",Long.class,p)).isZero();
    }
    // 多部分请求复用真实会话及 CSRF，禁止通过直接调用服务跳过接口安全校验。
    ResultActions uploadMaterial(UUID project,UUID material,long revision,User actor) throws Exception {
        return mvc.perform(multipart(ROOT+"/"+project+"/materials/"+material+"/files")
                .file(new org.springframework.mock.web.MockMultipartFile("file","test.pdf","application/pdf",new byte[]{1}))
                .param("revision",Long.toString(revision)).cookie(actor.session(),actor.csrf()).header("X-XSRF-TOKEN",actor.token()));
    }

    /** 扫描和存储均无活动事务；上传中被撤权时，不落文件元数据或上传审计。 */
    @Test void uploadDoesNotHoldTransactionAndRechecksRevocationBeforePublishing() throws Exception {
        UUID p=active(),m=material(p);
        org.mockito.Mockito.when(fileSafety.prepare(org.mockito.ArgumentMatchers.any())).thenAnswer(invocation -> {
            assertThat(org.springframework.transaction.support.TransactionSynchronizationManager.isActualTransactionActive()).isFalse();
            return new com.runshang.ops.project.files.FileSafety.CleanFile("test.pdf","application/pdf",new byte[]{1,2,3});
        });
        org.mockito.Mockito.doAnswer(invocation -> {
            assertThat(org.springframework.transaction.support.TransactionSynchronizationManager.isActualTransactionActive()).isFalse();
            jdbc.update("UPDATE iam_employee SET security_version=security_version+1 WHERE id=?",manager.id());
            return null;
        }).when(objectStore).put(org.mockito.ArgumentMatchers.anyString(),org.mockito.ArgumentMatchers.any(),org.mockito.ArgumentMatchers.anyString());
        long revision=jdbc.queryForObject("SELECT revision FROM project_material WHERE id=?",Long.class,m);
        mvc.perform(multipart(ROOT+"/"+p+"/materials/"+m+"/files").file(new org.springframework.mock.web.MockMultipartFile("file","test.pdf","application/pdf",new byte[]{1}))
            .param("revision",Long.toString(revision)).param("reason","验证上传期间撤权").cookie(manager.session(),manager.csrf()).header("X-XSRF-TOKEN",manager.token()))
            .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("SESSION_REVOKED"));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM material_file_version WHERE material_id=?",Integer.class,m)).isZero();
    }
    /** 归档在事务外读取远程文件，读取期间撤权后不返回材料包。 */
    @Test void archiveReadsOutsideTransactionAndRechecksAuthorization() throws Exception {
        UUID p=active(),m=material(p),version=UUID.randomUUID(); byte[] content={1,2,3};
        String hash=HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256").digest(content));
        jdbc.update("INSERT INTO material_file_version(id,project_id,material_id,version,object_key,filename,content_type,size_bytes,sha256,uploaded_by,description) VALUES (?,?,?,1,?,'test.pdf','application/pdf',3,?,?,'归档夹具')",version,p,m,version.toString(),hash,manager.id());
        jdbc.update("UPDATE project_material SET final_version_id=?,status='COMPLETED',finalized_by=?,finalized_at=now() WHERE id=?",version,manager.id(),m);
        org.mockito.Mockito.when(objectStore.read(org.mockito.ArgumentMatchers.anyString(),org.mockito.ArgumentMatchers.anyLong())).thenAnswer(invocation -> {
            assertThat(org.springframework.transaction.support.TransactionSynchronizationManager.isActualTransactionActive()).isFalse();
            jdbc.update("UPDATE iam_employee SET security_version=security_version+1 WHERE id=?",manager.id());
            return content;
        });
        write(post(ROOT+"/"+p+"/material-archive"),Map.of(),manager).andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("SESSION_REVOKED"));
    }
    @Test void invalidAndStaleProgressCannotOverwriteCompletedResult() throws Exception {
        UUID p=active(); UUID w=created(write(post(ROOT+"/"+p+"/work"),work("TASK",manager.id()),manager));
        write(post(ROOT+"/"+p+"/work/"+w+"/progress"),progress(0,"COMPLETED",80),manager).andExpect(status().isBadRequest());
        write(post(ROOT+"/"+p+"/work/"+w+"/progress"),progress(0,"COMPLETED",100),manager).andExpect(status().isOk());
        write(post(ROOT+"/"+p+"/work/"+w+"/progress"),progress(0,"IN_PROGRESS",20),manager).andExpect(status().isConflict());
        write(post(ROOT+"/"+p+"/work/"+w+"/progress"),progress(1,"COMPLETED",100),manager).andExpect(status().isBadRequest());
        write(post(ROOT+"/"+p+"/work/"+w+"/progress"),progress(1,"NOT_STARTED",0),manager).andExpect(status().isOk());
        assertThat(data(getAs(ROOT+"/"+p+"/audit",manager)).toString()).contains("WORK_PROGRESS");
    }
    @Test void riskAndTodoResolveImmediatelyAndIndicatorNeedsEvidence() throws Exception {
        UUID p=active(); var body=work("TASK",manager.id()); body.put("dueDate","2000-01-01");
        UUID w=created(write(post(ROOT+"/"+p+"/work"),body,manager));
        assertThat(data(getAs(ROOT+"/"+p+"/execution-overview",manager)).toString()).contains("OVERDUE","INDICATOR_GAP");
        assertThat(data(getAs(ROOT+"/workspace?priority=HIGH",manager)).path("todos").toString()).contains(w.toString());
        User outsider=user("PROJECT_MEMBER",department);
        assertThat(data(getAs(ROOT+"/workspace",outsider)).toString()).doesNotContain(p.toString(),w.toString());
        write(post(ROOT+"/"+p+"/work/"+w+"/progress"),progress(0,"COMPLETED",100),manager).andExpect(status().isOk());
        assertThat(data(getAs(ROOT+"/workspace",manager)).path("todos").toString()).doesNotContain(w.toString());
        JsonNode indicator=data(getAs(ROOT+"/"+p+"/indicators",manager)).path("items").get(0);
        var value=new HashMap<String,Object>(Map.of("revision",0,"name","服务企业数","unit","家","target",10,"actual",10,"calculation","去重企业","explanation","","reason","填报统计"));
        write(put(ROOT+"/"+p+"/indicators/"+indicator.path("id").asText()),value,manager).andExpect(status().isBadRequest());
        value.put("explanation","依据内部确认的十家企业记录");
        write(put(ROOT+"/"+p+"/indicators/"+indicator.path("id").asText()),value,manager).andExpect(status().isOk());
        assertThat(data(getAs(ROOT+"/"+p+"/execution-overview",manager)).toString()).doesNotContain("INDICATOR_GAP");
    }
    @Test void databaseRuntimeCannotDeleteExecutionOrMutateProcessLogs() throws Exception {
        for (String table:List.of("project_work","project_indicator","project_work_log"))
            assertThat(jdbc.queryForObject("SELECT has_table_privilege('runshang_runtime',?,'DELETE')",Boolean.class,table)).isFalse();
        assertThat(jdbc.queryForObject("SELECT has_table_privilege('runshang_runtime','project_work_log','UPDATE')",Boolean.class)).isFalse();
        UUID p=active(); UUID w=created(write(post(ROOT+"/"+p+"/work"),work("TASK",manager.id()),manager));
        write(post(ROOT+"/"+p+"/work/"+w+"/logs"),Map.of("content","不可覆盖的执行记录"),manager).andExpect(status().isOk());
        assertThatThrownBy(()->jdbc.update("UPDATE project_work_log SET content='覆盖' WHERE work_id=?",w)).isInstanceOf(org.springframework.dao.DataAccessException.class);
    }

    /** 公开报名使用真实匿名 CSRF 与数据库，核验整批待核验、去重、审计及旧码失效。 */
    @Test void publicRegistrationIsPendingIdempotentScopedAndRevocable() throws Exception {
        UUID p=active();
        write(put(ROOT+"/"+p+"/modules"),Map.of("modules",List.of("activities","roster"),"revision",rev(p),"reason","启用报名模块"),manager).andExpect(status().isOk());
        var activityBody=new HashMap<String,Object>(Map.of("name","扫码报名验证","kind","TRAINING","startsAt",Instant.now().plusSeconds(3600).toString(),
            "endsAt",Instant.now().plusSeconds(7200).toString(),"region","测试地区","capacity",10,"venueDetails","","logistics","","meetingUrl","","revision",0));
        activityBody.put("reason","创建报名活动");
        UUID a=created(write(post(ROOT+"/"+p+"/activities"),activityBody,manager));
        String manageUrl=ROOT+"/"+p+"/activities/"+a+"/registration";
        var link=data(write(post(manageUrl),Map.of("action","ENABLE"),manager));
        assertThat(link.path("qrDataUrl").asText()).startsWith("data:image/svg+xml;base64,");
        String token=link.path("url").asText().substring(link.path("url").asText().lastIndexOf('/')+1);
        String publicUrl="/api/v1/public/registrations/"+token;
        mvc.perform(get(manageUrl)).andExpect(status().isUnauthorized());
        mvc.perform(get(publicUrl)).andExpect(status().isOk()).andExpect(jsonPath("$.data.accepting").value(true))
            .andExpect(jsonPath("$.data.participants").doesNotExist()).andExpect(jsonPath("$.data.projectId").doesNotExist());
        var csrfResponse=mvc.perform(get("/api/v1/auth/csrf")).andExpect(status().isOk()).andReturn().getResponse();
        Cookie cookie=csrfResponse.getCookie("XSRF-TOKEN");
        String csrfToken=mapper.readTree(csrfResponse.getContentAsString()).path("data").path("token").asText();
        UUID submission=UUID.randomUUID();
        var body=new HashMap<String,Object>(Map.of("submissionId",submission,"enterpriseName","报名测试企业","consent",true,"participants",
            List.of(Map.of("name","报名测试甲","phone","13800000001","position","负责人"),Map.of("name","报名测试乙","phone","13800000002","position",""))));
        mvc.perform(post(publicUrl).contentType("application/json").content(mapper.writeValueAsString(body))).andExpect(status().isForbidden());
        var request=post(publicUrl).cookie(cookie).header("X-XSRF-TOKEN",csrfToken).contentType("application/json");
        var receipt=data(mvc.perform(request.content(mapper.writeValueAsString(body))));
        assertThat(receipt.path("participants").asInt()).isEqualTo(2);
        assertThat(jdbc.queryForList("SELECT status,source FROM activity_roster WHERE project_id=? AND activity_id=?",p,a))
            .hasSize(2).allSatisfy(row->{ assertThat(row.get("status")).isEqualTo("PENDING"); assertThat(row.get("source")).isEqualTo("企业扫码报名"); });
        assertThat(data(mvc.perform(post(publicUrl).cookie(cookie).header("X-XSRF-TOKEN",csrfToken).contentType("application/json").content(mapper.writeValueAsString(body)))))
            .isEqualTo(receipt);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM business_audit_log WHERE project_id=? AND action='PUBLIC_REGISTRATION' AND actor_employee_id IS NULL",Long.class,p)).isEqualTo(1);
        body.put("submissionId",UUID.randomUUID());
        mvc.perform(post(publicUrl).cookie(cookie).header("X-XSRF-TOKEN",csrfToken).contentType("application/json").content(mapper.writeValueAsString(body)))
            .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("REGISTRATION_DUPLICATE"));
        User outsider=user("PROJECT_MANAGER",department(null));
        getAs(manageUrl,outsider).andExpect(status().isNotFound());
        write(post(manageUrl),Map.of("action","ROTATE"),manager).andExpect(status().isOk());
        mvc.perform(get(publicUrl)).andExpect(status().isNotFound());
        String newLink=data(getAs(manageUrl,manager)).path("url").asText();
        String newPublic="/api/v1/public/registrations/"+newLink.substring(newLink.lastIndexOf('/')+1);
        mvc.perform(get(newPublic)).andExpect(status().isOk());
        write(post(manageUrl),Map.of("action","DISABLE"),manager).andExpect(status().isOk());
        mvc.perform(get(newPublic)).andExpect(status().isNotFound());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM activity_roster WHERE project_id=? AND activity_id=?",Long.class,p,a)).isEqualTo(2);
        assertThat(jdbc.queryForObject("SELECT has_table_privilege('runshang_runtime','activity_registration_submission','DELETE')",Boolean.class)).isFalse();
        assertThat(jdbc.queryForObject("SELECT has_table_privilege('runshang_runtime','activity_registration_submission','UPDATE')",Boolean.class)).isFalse();
    }

    /** 本人及代报名分别绑定，伪造前端身份不能选择其他人；重复扫码和人工修正保持原记录。 */
    @Test void wechatBindingAndCheckinUseVerifiedIdentityAndKeepOriginalRecords() throws Exception {
        var alpha=new WechatIdentityService.Identity("wx1234567890abcdef","test-alpha");
        var beta=new WechatIdentityService.Identity(alpha.appId(),"test-beta");
        org.mockito.Mockito.when(wechat.enabled()).thenReturn(true); org.mockito.Mockito.when(wechat.configured()).thenReturn(true);
        org.mockito.Mockito.when(wechat.current()).thenReturn(alpha); org.mockito.Mockito.when(wechat.require()).thenReturn(alpha);
        UUID p=active();
        write(put(ROOT+"/"+p+"/modules"),Map.of("modules",List.of("activities","roster","attendance"),"revision",rev(p),"reason","启用微信签到"),manager).andExpect(status().isOk());
        var activityBody=new HashMap<String,Object>(Map.of("name","微信签到验证","kind","TRAINING","startsAt",Instant.now().plusSeconds(3600).toString(),
            "endsAt",Instant.now().plusSeconds(7200).toString(),"region","测试地区","capacity",10,"venueDetails","","logistics","","meetingUrl","","revision",0));
        activityBody.put("reason","创建签到验证活动");
        UUID a=created(write(post(ROOT+"/"+p+"/activities"),activityBody,manager)); String activityRoot=ROOT+"/"+p+"/activities/"+a;
        String registrationLink=data(write(post(activityRoot+"/registration"),Map.of("action","ENABLE"),manager)).path("url").asText();
        String registration="/api/v1/public/registrations/"+registrationLink.substring(registrationLink.lastIndexOf('/')+1);
        var csrf=mvc.perform(get("/api/v1/auth/csrf")).andExpect(status().isOk()).andReturn().getResponse(); Cookie cookie=csrf.getCookie("XSRF-TOKEN");
        String csrfToken=mapper.readTree(csrf.getContentAsString()).path("data").path("token").asText();
        var submission=Map.of("submissionId",UUID.randomUUID(),"enterpriseName","微信验证企业","consent",true,"selfIndex",0,"participants",
            List.of(Map.of("name","微信验证甲","phone","13800001001","position",""),Map.of("name","微信验证乙","phone","13800001002","position","")));
        var receipt=data(participantPost(registration,submission,cookie,csrfToken));
        var cards=receipt.path("bindingLinks"); assertThat(cards.size()).isEqualTo(2);
        JsonNode self=null,delegated=null;
        for (var card:cards) { if (card.path("bound").asBoolean()) self=card; else delegated=card; }
        assertThat(self).isNotNull(); assertThat(delegated).isNotNull();
        UUID selfId=UUID.fromString(self.path("rosterId").asText()),otherId=UUID.fromString(delegated.path("rosterId").asText());
        String personalLink=delegated.path("url").asText(),bindingUrl="/api/v1/public/participant-bindings/"+personalLink.substring(personalLink.lastIndexOf('/')+1);
        participantPost(bindingUrl,Map.of("confirmed",true),cookie,csrfToken).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("BINDING_DUPLICATE"));
        org.mockito.Mockito.when(wechat.current()).thenReturn(beta); org.mockito.Mockito.when(wechat.require()).thenReturn(beta);
        participantPost(registration,submission,cookie,csrfToken).andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("REGISTRATION_SUBMITTER"));
        participantPost(bindingUrl,Map.of("confirmed",true),cookie,csrfToken).andExpect(status().isOk()).andExpect(jsonPath("$.data.mine").value(true));
        for (UUID id:List.of(selfId,otherId)) write(post(activityRoot+"/roster/"+id+"/state"),Map.of("status","FORMAL","revision",0,"result","","reason","核验本人"),manager).andExpect(status().isOk());
        UUID node=created(write(post(activityRoot+"/attendance"),Map.of("name","入场","occursAt",Instant.now().toString(),"reason","创建签到节点"),manager));
        String manageUrl=activityRoot+"/attendance/"+node+"/check-in";
        String checkinLink=data(write(post(manageUrl),Map.of("action","ENABLE","startsAt",Instant.now().minusSeconds(60).toString(),"endsAt",Instant.now().plusSeconds(600).toString()),manager)).path("url").asText();
        String checkinUrl="/api/v1/public/check-ins/"+checkinLink.substring(checkinLink.lastIndexOf('/')+1);
        mvc.perform(post(checkinUrl).contentType("application/json").content("{\"confirmed\":true}")).andExpect(status().isForbidden());
        var signed=data(participantPost(checkinUrl,Map.of("confirmed",true,"rosterId",selfId,"openId",alpha.openId()),cookie,csrfToken));
        assertThat(signed.path("name").asText()).isEqualTo("微信验证乙"); assertThat(signed.path("phase").asText()).isEqualTo("RECORDED");
        assertThat(data(participantPost(checkinUrl,Map.of("confirmed",true),cookie,csrfToken))).isEqualTo(signed);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM attendance_record WHERE node_id=? AND roster_id=? AND source='WECHAT' AND actor_id IS NULL",Long.class,node,otherId)).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM attendance_record WHERE node_id=? AND roster_id=?",Long.class,node,selfId)).isZero();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM business_audit_log WHERE project_id=? AND action='WECHAT_CHECKIN'",Long.class,p)).isEqualTo(1);
        write(post(activityRoot+"/attendance/"+node),Map.of("rosterIds",List.of(otherId),"status","ABSENT","reason","人工核对修正","confirmed",true),manager).andExpect(status().isOk());
        var corrected=data(participantPost(checkinUrl,Map.of("confirmed",true),cookie,csrfToken)); assertThat(corrected.path("attendanceStatus").asText()).isEqualTo("ABSENT");
        assertThat(corrected.path("checkedAt")).isEqualTo(signed.path("checkedAt"));
        var outsider=new WechatIdentityService.Identity(alpha.appId(),"test-unbound"); org.mockito.Mockito.when(wechat.current()).thenReturn(outsider); org.mockito.Mockito.when(wechat.require()).thenReturn(outsider);
        participantPost(checkinUrl,Map.of("confirmed",true,"rosterId",otherId),cookie,csrfToken).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("CHECKIN_BLOCKED"));
        write(post(manageUrl),Map.of("action","DISABLE"),manager).andExpect(status().isOk()); mvc.perform(get(checkinUrl)).andExpect(status().isNotFound());
        write(post(activityRoot+"/roster/"+otherId+"/wechat-link"),Map.of("action","ROTATE","reason","重新核对人员微信"),manager).andExpect(status().isOk());
        mvc.perform(get(bindingUrl)).andExpect(status().isNotFound());
        assertThat(jdbc.queryForObject("SELECT has_table_privilege('runshang_runtime','activity_wechat_binding','DELETE')",Boolean.class)).isFalse();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM business_audit_log WHERE project_id=? AND action IN ('WECHAT_BIND','WECHAT_CHECKIN') AND (after_data::text LIKE '%test-beta%' OR after_data::text LIKE '%13800001002%')",Long.class,p)).isZero();
    }
    ResultActions participantPost(String url,Object body,Cookie cookie,String token) throws Exception {
        return mvc.perform(post(url).cookie(cookie).header("X-XSRF-TOKEN",token).contentType("application/json").content(mapper.writeValueAsString(body)).with(request->{request.setRemoteAddr("127.0.0.77");return request;}));
    }

    /** 私人事件真实持久化，跨员工不可读写；修订冲突与审计脱敏不能被页面改版绕过。 */
    @Test void personalCalendarIsPersistentOwnerScopedAndRevisionProtected() throws Exception {
        String root="/api/v1/workspace/calendar-events",title="私人模拟事件-"+UUID.randomUUID();
        var input=new HashMap<String,Object>(Map.of("title",title,"startDate","2032-01-05","endDate","2032-01-06","color","primary","revision",0));
        var saved=data(write(post(root),input,manager));UUID event=UUID.fromString(saved.path("id").asText());
        getAs(root+"?from=2032-01-01&to=2032-01-31",manager).andExpect(content().string(org.hamcrest.Matchers.containsString(title)));
        getAs(root+"?from=2032-01-01&to=2032-01-31",admin).andExpect(content().string(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString(title))));
        input.put("revision",1);input.put("title",title+"更新");write(put(root+"/"+event),input,admin).andExpect(status().isNotFound());
        write(put(root+"/"+event),input,manager).andExpect(status().isOk());
        write(put(root+"/"+event),input,manager).andExpect(status().isConflict());
        getAs(root+"?from=2032-01-01&to=2033-01-31",manager).andExpect(status().isBadRequest());
        write(delete(root+"/"+event+"?revision=2"),Map.of(),manager).andExpect(status().isOk());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM employee_calendar_event WHERE id=?",Long.class,event)).isZero();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM business_audit_log WHERE resource_id=? AND (coalesce(before_data::text,'') LIKE ? OR coalesce(after_data::text,'') LIKE ?)",Long.class,event.toString(),"%"+title+"%","%"+title+"%")).isZero();
        assertThat(jdbc.queryForObject("SELECT has_table_privilege('runshang_runtime','iam_position','DELETE')",Boolean.class)).isFalse();
    }

    /** 文件元数据使用现有项目范围：未入组员工与回收项目不能进入列表或总数，不泄漏私有对象键。 */
    @Test void fileCenterUsesRealProjectScopeAndDoesNotExposeObjectKeys() throws Exception {
        UUID project=create(),material=UUID.randomUUID(),file=UUID.randomUUID();
        jdbc.update("INSERT INTO project_material(id,project_id,name) VALUES (?,?,?)",material,project,"模拟归档材料");
        String objectKey="private-simulation/"+file;
        jdbc.update("INSERT INTO material_file_version(id,project_id,material_id,version,object_key,filename,content_type,size_bytes,sha256,uploaded_by,description) VALUES (?,?,?,1,?,?,?,?,?,?,?)",file,project,material,objectKey,"模拟验收.pdf","application/pdf",1024,"0".repeat(64),manager.id(),"隔离元数据");
        var owner=data(getAs("/api/v1/files?source=PROJECT&search=模拟验收",manager));assertThat(owner.path("items").toString()).contains(file.toString()).doesNotContain(objectKey);assertThat(owner.path("total").asLong()).isEqualTo(1);
        User outsider=user("PROJECT_MEMBER",department(null));
        var denied=data(getAs("/api/v1/files?source=PROJECT&search=模拟验收",outsider));assertThat(denied.path("total").asLong()).isZero();
        add(project,outsider);assertThat(data(getAs("/api/v1/files?source=PROJECT&search=模拟验收",outsider)).path("total").asLong()).isEqualTo(1);
        jdbc.update("UPDATE project_record SET status='CANCELLED',deleted_at=now(),deleted_by=? WHERE id=?",manager.id(),project);
        assertThat(data(getAs("/api/v1/files?source=PROJECT&search=模拟验收",manager)).path("total").asLong()).isZero();
        getAs("/api/v1/files?pageSize=101",manager).andExpect(status().isBadRequest());
    }

    /** 成员反馈只创建问题，正式任务分配仍由管理者完成，重复转任务和跨项目来源均被拒绝。 */
    @Test void memberFeedbackAndIssueTaskKeepManagementBoundaries() throws Exception {
        UUID p=active();User member=user("PROJECT_MEMBER",department),reader=user("COMPANY_LEADER",department),outsider=user("PROJECT_MEMBER",department);
        add(p,member);add(p,reader);
        getAs(ROOT+"/"+p,member).andExpect(jsonPath("$.data.currentRole").value("MEMBER")).andExpect(jsonPath("$.data.canReportIssue").value(true));
        getAs(ROOT+"/"+p,reader).andExpect(jsonPath("$.data.canReportIssue").value(false));
        var report=Map.of("name","现场设备故障","description","投影设备无法连接，需要协调处理");
        write(post(ROOT+"/"+p+"/issue-feedback"),report,reader).andExpect(status().isForbidden());
        write(post(ROOT+"/"+p+"/issue-feedback"),report,outsider).andExpect(status().isNotFound());
        UUID issue=created(write(post(ROOT+"/"+p+"/issue-feedback"),report,member));
        assertThat(jdbc.queryForMap("SELECT kind,owner_id,reported_by,status FROM project_work WHERE id=?",issue)).containsEntry("kind","ISSUE").containsEntry("owner_id",null).containsEntry("reported_by",member.id()).containsEntry("status","NOT_STARTED");
        write(post(ROOT+"/"+p+"/work"),work("TASK",member.id()),member).andExpect(status().isForbidden());
        write(post(ROOT+"/"+p+"/work/"+issue+"/task"),work("TASK",member.id()),member).andExpect(status().isForbidden());
        UUID task=created(write(post(ROOT+"/"+p+"/work/"+issue+"/task"),work("TASK",member.id()),manager));
        assertThat(jdbc.queryForObject("SELECT source_issue_id FROM project_work WHERE id=?",UUID.class,task)).isEqualTo(issue);
        assertThat(jdbc.queryForObject("SELECT status FROM project_work WHERE id=?",String.class,issue)).isEqualTo("NOT_STARTED");
        write(post(ROOT+"/"+p+"/work/"+issue+"/task"),work("TASK",member.id()),manager).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("ISSUE_ALREADY_ASSIGNED"));
        getAs(ROOT+"/"+p+"/work?kind=ISSUE",manager).andExpect(jsonPath("$.data.items[0].createdTaskId").value(task.toString()));
        write(post(ROOT+"/"+p+"/members/"+member.id()+"/remove"),Map.of("revision",rev(p),"handoverTo",manager.id()),manager).andExpect(status().isOk());
        write(post(ROOT+"/"+p+"/issue-feedback"),report,member).andExpect(status().isNotFound());
    }

    /** 人员退出前必须显式交接；错误目标不会部分变更，已完成的责任和日志保持历史署名。 */
    @Test void memberRemovalTransfersOnlyPendingAssignmentsAtomically() throws Exception {
        UUID p=active();User member=user("PROJECT_MEMBER",department),recipient=user("PROJECT_MEMBER",department),outsider=user("PROJECT_MEMBER",department);
        add(p,member);add(p,recipient);
        var input=work("TASK",member.id());input.put("collaborators",List.of(member.id(),recipient.id()));
        UUID pending=created(write(post(ROOT+"/"+p+"/work"),input,manager));
        UUID finished=created(write(post(ROOT+"/"+p+"/work"),work("TASK",member.id()),manager));
        write(post(ROOT+"/"+p+"/work/"+finished+"/progress"),progress(0,"COMPLETED",100),member).andExpect(status().isOk());
        write(put(ROOT+"/"+p+"/work/"+finished),work("TASK",manager.id()),manager).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("WORK_FINAL_STATE"));
        UUID cancelled=created(write(post(ROOT+"/"+p+"/work"),work("TASK",member.id()),manager));
        write(post(ROOT+"/"+p+"/work/"+cancelled+"/progress"),progress(0,"CANCELLED",0),member).andExpect(status().isForbidden());
        write(post(ROOT+"/"+p+"/work/"+cancelled+"/progress"),progress(0,"CANCELLED",0),manager).andExpect(status().isOk());
        getAs(ROOT+"/"+p,manager).andExpect(jsonPath("$.data.taskTotal").value(3));
        getAs(ROOT+"/reports?projectId="+p,manager).andExpect(jsonPath("$.data.summary.tasks").value(3));
        // 只设置既有清单的隔离分配夹具；交接、成员撤销和审计均走真实接口。
        UUID material=material(p);jdbc.update("UPDATE project_material SET owner_id=? WHERE id=?",member.id(),material);
        getAs(ROOT+"/"+p+"/members/"+member.id()+"/handover",manager).andExpect(jsonPath("$.data.work.length()").value(1)).andExpect(jsonPath("$.data.materials.length()").value(1));
        getAs(ROOT+"/"+p+"/members/"+member.id()+"/handover",recipient).andExpect(status().isForbidden());
        write(post(ROOT+"/"+p+"/members/"+member.id()+"/remove"),revisionBody(rev(p)),manager).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("MEMBER_HANDOVER_REQUIRED"));
        write(post(ROOT+"/"+p+"/members/"+member.id()+"/remove"),Map.of("revision",rev(p),"handoverTo",outsider.id()),manager).andExpect(status().isBadRequest());
        assertThat(jdbc.queryForObject("SELECT owner_id FROM project_work WHERE id=?",UUID.class,pending)).isEqualTo(member.id());
        write(post(ROOT+"/"+p+"/members/"+member.id()+"/remove"),Map.of("revision",rev(p),"handoverTo",recipient.id()),manager).andExpect(status().isOk());
        assertThat(jdbc.queryForObject("SELECT owner_id FROM project_work WHERE id=?",UUID.class,pending)).isEqualTo(recipient.id());
        assertThat(jdbc.queryForObject("SELECT cardinality(collaborators) FROM project_work WHERE id=?",Integer.class,pending)).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT owner_id FROM project_work WHERE id=?",UUID.class,finished)).isEqualTo(member.id());
        assertThat(jdbc.queryForObject("SELECT owner_id FROM project_material WHERE id=?",UUID.class,material)).isEqualTo(recipient.id());
        getAs(ROOT+"/"+p,member).andExpect(status().isNotFound());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM business_audit_log WHERE project_id=? AND action='PROJECT_MEMBER_HANDOVER'",Long.class,p)).isEqualTo(1);
        // 仅交接材料时不强加任务执行权限，材料负责人沿用独立上传边界。
        User materialOwner=user("PROJECT_MEMBER",department),materialRecipient=user("COMPANY_LEADER",department);add(p,materialOwner);add(p,materialRecipient);
        jdbc.update("UPDATE project_material SET owner_id=? WHERE id=?",materialOwner.id(),material);
        write(post(ROOT+"/"+p+"/members/"+materialOwner.id()+"/remove"),Map.of("revision",rev(p),"handoverTo",materialRecipient.id()),manager).andExpect(status().isOk());
        assertThat(jdbc.queryForObject("SELECT owner_id FROM project_material WHERE id=?",UUID.class,material)).isEqualTo(materialRecipient.id());
    }

    /** 执行中可修正资料，但不能缩短周期排除已有计划；负责人交接必须显式确认且不保留旧管理身份。 */
    @Test void activeProjectDetailsAndOwnerTransferRespectExistingPlans() throws Exception {
        UUID p=active();User recipient=user("PROJECT_MANAGER",department),member=user("PROJECT_MEMBER",department);add(p,member);
        var task=work("TASK",manager.id());task.put("dueDate","2027-06-01");UUID taskId=created(write(post(ROOT+"/"+p+"/work"),task,manager));
        var changed=details();changed.put("name","执行中修正资料");changed.put("objective","根据实际情况调整服务目标");changed.put("startDate","2026-01-01");changed.put("endDate","2028-12-31");
        String frozen=data(getAs(ROOT+"/"+p,manager)).path("snapshot").toString();
        write(put(ROOT+"/"+p),Map.of("details",changed,"revision",rev(p)),member).andExpect(status().isForbidden());
        write(put(ROOT+"/"+p),Map.of("details",changed,"revision",rev(p)),manager).andExpect(status().isOk());
        getAs(ROOT+"/"+p,manager).andExpect(jsonPath("$.data.name").value("执行中修正资料"));
        changed.put("endDate","2026-12-31");
        write(put(ROOT+"/"+p),Map.of("details",changed,"revision",rev(p)),manager).andExpect(status().isConflict()).andExpect(jsonPath("$.data['details.endDate']").isNotEmpty());
        changed.put("endDate","2028-12-31");changed.put("managerId",recipient.id());
        write(put(ROOT+"/"+p),Map.of("details",changed,"revision",rev(p)),manager).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("MEMBER_HANDOVER_REQUIRED"));
        write(put(ROOT+"/"+p),Map.of("details",changed,"revision",rev(p),"transferAssignments",true),manager).andExpect(status().isOk());
        getAs(ROOT+"/"+p,recipient).andExpect(jsonPath("$.data.currentRole").value("OWNER")).andExpect(jsonPath("$.data.canManage").value(true));
        getAs(ROOT+"/"+p,manager).andExpect(jsonPath("$.data.canManage").value(false));
        assertThat(jdbc.queryForObject("SELECT owner_id FROM project_work WHERE id=?",UUID.class,taskId)).isEqualTo(recipient.id());
        assertThat(data(getAs(ROOT+"/"+p,recipient)).path("snapshot").toString()).isEqualTo(frozen);
        // 待确认及结项仍冻结写入；放开执行中资料不等于放开所有项目状态。
        jdbc.update("UPDATE project_record SET status='PENDING_CLOSE' WHERE id=?",p);
        write(put(ROOT+"/"+p),Map.of("details",changed,"revision",rev(p)),recipient).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("PROJECT_READ_ONLY_STATE"));
        jdbc.update("UPDATE project_record SET status='CLOSED' WHERE id=?",p);
        write(post(ROOT+"/"+p+"/issue-feedback"),Map.of("name","结项后反馈","description","不能绕过结项限制"),recipient).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("PROJECT_NOT_ACTIVE"));
    }

    @Test void venueRenderPersistsOneSnapshotAndEnforcesScopeAndTrialLimit() throws Exception {
        org.mockito.Mockito.when(renderClient.available()).thenReturn(true);
        org.mockito.Mockito.when(fileSafety.available()).thenReturn(true);
        UUID venue=resource("VENUE","ACTIVE"),id=UUID.randomUUID();
        var doc=mapper.readTree("""
            {"schemaVersion":1,"name":"渲染集成场地","room":{"width":12,"length":18,"height":6,"estimated":false,"grid":0.1,
            "geometry":{"outline":[{"x":0,"y":0},{"x":12,"y":0},{"x":12,"y":18},{"x":0,"y":18}],"walls":[]}},"objects":[]}
            """);
        var objects=((com.fasterxml.jackson.databind.node.ObjectNode)doc).withArray("objects");
        var chair=(com.fasterxml.jackson.databind.node.ObjectNode)mapper.readTree("""
            {"id":"chair","type":"CHAIR","label":"椅子","groupId":"","locked":false,"color":"#abcdef",
             "x":3,"y":4,"width":0.5,"length":0.5,"height":0.9,"rotation":0,"seats":1}
            """);
        for(int index=0;index<600;index++)objects.add(chair.deepCopy().put("id","chair-"+index));
        objects.add(chair.deepCopy().put("id","nameplate").put("type","NAMEPLATE").put("label","个人桌签"));
        getAs("/api/v1/venue-render/status",admin).andExpect(jsonPath("$.data.maxObjects").value(600));
        // 超限先于入队，不能占任务配额；个人桌签不进入持久化的渲染快照。
        UUID oversized=UUID.randomUUID();
        objects.add(chair.deepCopy().put("id","oversized"));
        write(post("/api/v1/venue-render/jobs"),Map.of("id",oversized,"venueId",venue,"document",doc),admin)
            .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VENUE_RENDER_INVALID"));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM venue_render_job WHERE id=?",Long.class,oversized)).isZero();
        objects.remove(objects.size()-1);
        var input=Map.of("id",id,"venueId",venue,"document",doc);
        write(post("/api/v1/venue-render/jobs"),input,admin).andExpect(status().isAccepted()).andExpect(jsonPath("$.data.status").value("QUEUED"));
        write(post("/api/v1/venue-render/jobs"),input,admin).andExpect(status().isAccepted());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM venue_render_job WHERE id=?",Long.class,id)).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT jsonb_array_length(scene->'document'->'objects') FROM venue_render_job WHERE id=?",Integer.class,id)).isEqualTo(600);
        assertThat(jdbc.queryForObject("SELECT scene::text FROM venue_render_job WHERE id=?",String.class,id)).doesNotContain("个人桌签","NAMEPLATE");
        getAs("/api/v1/venue-render/jobs/"+id,admin).andExpect(status().isOk());
        getAs("/api/v1/venue-render/jobs/"+id+"/image",admin).andExpect(status().isConflict());
        var outsider=user("EMPLOYEE",department(null));
        getAs("/api/v1/venue-render/jobs/"+id,outsider).andExpect(status().isForbidden());
        write(post("/api/v1/venue-render/jobs"),Map.of("id",UUID.randomUUID(),"venueId",venue,"document",doc),admin).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("VENUE_RENDER_TRIAL_LIMIT"));
        org.mockito.Mockito.verify(renderClient,org.mockito.Mockito.never()).render(org.mockito.ArgumentMatchers.any());
        // 运行一次真实后台领取与完成流程，只隔离云网络、扫描器、私有暂存和对象存储，验证结果记录可在新请求恢复。
        var png=new java.io.ByteArrayOutputStream();javax.imageio.ImageIO.write(new java.awt.image.BufferedImage(8,8,java.awt.image.BufferedImage.TYPE_INT_RGB),"png",png);
        org.mockito.Mockito.doReturn(new com.runshang.ops.project.VenueRenderClient.Result(png.toByteArray(),Map.of("x-render-device","CUDA","x-fc-request-id","fc-fixture-1"))).when(renderClient).render(org.mockito.ArgumentMatchers.any());
        org.mockito.Mockito.when(fileSafety.prepare(org.mockito.ArgumentMatchers.any())).thenReturn(new com.runshang.ops.project.files.FileSafety.CleanFile("render.png","image/png",png.toByteArray()));
        var worker=new com.runshang.ops.project.VenueRenderWorker(jdbc,mapper,renderClient,fileSafety,objectStore,renderTransactions,org.mockito.Mockito.mock(com.runshang.ops.project.VenueRenderPending.class));
        org.springframework.test.util.ReflectionTestUtils.invokeMethod(worker,"tick");
        org.springframework.test.util.ReflectionTestUtils.invokeMethod(worker,"stop");
        getAs("/api/v1/venue-render/jobs/"+id,admin).andExpect(status().isOk()).andExpect(jsonPath("$.data.status").value("SUCCEEDED")).andExpect(jsonPath("$.data.metadata.x-fc-request-id").value("fc-fixture-1"));
        org.mockito.Mockito.when(objectStore.preview("resources/venue-renders/"+id+".png","场地效果图-"+id+".png","image/png")).thenReturn("https://storage.example.invalid/signed.png");
        getAs("/api/v1/venue-render/jobs/"+id+"/image",admin).andExpect(status().isOk()).andExpect(jsonPath("$.data").value("https://storage.example.invalid/signed.png"));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM business_audit_log WHERE action='VENUE_RENDER_COMPLETE' AND resource_id=?",Long.class,id.toString())).isEqualTo(1);
    }

    /** 以正式 API 构建立项和执行夹具，避免直接修改状态绕过核心流程。 */
    long rev(UUID p) throws Exception { return data(getAs(ROOT+"/"+p,manager)).path("revision").asLong(); }
    void complete(UUID p) throws Exception { var d=details(); d.put("startDate","2026-01-01"); d.put("endDate","2027-12-31"); write(put(ROOT+"/"+p),Map.of("details",d,"revision",rev(p),"reason","补齐立项依据"),manager).andExpect(status().isOk()); }
    void add(UUID p,User u) throws Exception { write(post(ROOT+"/"+p+"/members"),memberBody(u,"MEMBER",rev(p)),manager).andExpect(status().isOk()); }
    ResultActions transition(UUID p,String action,UUID confirmer,User actor) throws Exception { var b=new HashMap<String,Object>(Map.of("revision",rev(p),"action",action,"reason","测试状态流转")); if(confirmer!=null)b.put("confirmerId",confirmer); return write(post(ROOT+"/"+p+"/transition"),b,actor); }
    UUID active() throws Exception { UUID p=create(); complete(p); User leader=user("DEPARTMENT_MANAGER",department); add(p,leader); transition(p,"SUBMIT",leader.id(),manager).andExpect(status().isOk()); transition(p,"CONFIRM",null,leader).andExpect(status().isOk()); return p; }
    // 夹具只创建隔离测试数据；活动和模块仍通过正式授权入口，资源初始主档不属于本次待测行为。
    void enableModules(UUID p,List<String> modules) throws Exception { write(put(ROOT+"/"+p+"/modules"),Map.of("modules",modules,"revision",rev(p),"reason","测试显式模块启用"),manager).andExpect(status().isOk()); }
    UUID activity(UUID p) throws Exception { var body=new HashMap<String,Object>(Map.of("name","关联测试活动","kind","TRAINING","startsAt",Instant.now().plusSeconds(3600).toString(),"endsAt",Instant.now().plusSeconds(7200).toString(),"region","测试地区","capacity",10,"venueDetails","","logistics","","meetingUrl","","revision",0)); body.put("reason","测试任务与评价关联"); return created(write(post(ROOT+"/"+p+"/activities"),body,manager)); }
    UUID material(UUID p) { return jdbc.queryForObject("SELECT id FROM project_material WHERE project_id=? ORDER BY created_at,id LIMIT 1",UUID.class,p); }
    UUID resource(String kind,String status) { UUID id=UUID.randomUUID(); jdbc.update("INSERT INTO business_resource(id,kind,name,region,status,profile) VALUES (?,?,'关联测试企业','测试地区',?,'{}'::jsonb)",id,kind,status); return id; }
    Map<String,Object> work(String kind,UUID owner) { var b=new HashMap<String,Object>(); b.put("revision",0); b.put("kind",kind); b.put("name","测试执行记录"); b.put("description","核对实际执行流程"); b.put("executionType",kind.equals("EXECUTION")?"走访":""); b.put("ownerId",owner); b.put("collaborators",List.of()); b.put("priority","HIGH"); b.put("location",""); b.put("participants",""); b.put("reason","安排执行计划"); return b; }
    Map<String,Object> progress(long revision,String status,int progress) { return Map.of("revision",revision,"status",status,"progress",progress,"result","已核对执行结果","reason","登记执行进度"); }

    /** 夹具通过正式登录取得会话和 CSRF；所有角色均先完成短时滑动校验。 */
    UUID department(UUID parent) { UUID id=UUID.randomUUID(); jdbc.update("INSERT INTO iam_department(id,code,name,parent_id) VALUES (?,?,?,?)",id,"D-"+id,"测试部门",parent); return id; }
    User user(String role,UUID dept) throws Exception {
        UUID id=UUID.randomUUID(); String username="project-"+id;
        jdbc.update("INSERT INTO iam_employee(id,department_id,username,display_name,password_hash) VALUES (?,?,?,?,?)",id,dept,username,"测试"+role,passwords.encode(PASSWORD));
        jdbc.update("INSERT INTO iam_employee_role(employee_id,role_id) SELECT ?,id FROM iam_role WHERE code=?",id,role);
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
