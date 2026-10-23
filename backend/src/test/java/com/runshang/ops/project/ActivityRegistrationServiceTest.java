package com.runshang.ops.project;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.identity.management.ProjectDirectory;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.jdbc.core.JdbcTemplate;

/** 公开报名的关闭门禁及网络重试必须在写入名单之前生效，避免重复人员或绕过关闭状态。 */
@ExtendWith(MockitoExtension.class)
class ActivityRegistrationServiceTest {
    @Mock JdbcTemplate jdbc;
    @Mock ModuleAccess access;
    @Mock ProjectDirectory directory;
    @Mock ProjectAudit audit;
    @Mock WechatBindingService binding;
    @Mock WechatIdentityService wechat;
    @Mock RegistrationPageService pages;
    private final String token="a".repeat(43);
    private final UUID project=UUID.randomUUID(),activity=UUID.randomUUID(),submission=UUID.randomUUID();
    private final ObjectMapper mapper=new ObjectMapper();
    private ActivityRegistrationService service;
    private Map<String,Object> context;
    @BeforeEach void setup() {
        // 线上新版会冻结发布配置；既有关闭门禁测试仍须经过相同的页面快照入口。
        service=new ActivityRegistrationService(jdbc,access,directory,audit,mapper,new PublicEntryLinks("https://registration.example.com"),binding,wechat,pages);
        lenient().when(pages.submissionSnapshot(any(),any(),anyInt(),anyList())).thenReturn(mapper.createObjectNode().put("version",0));
        context=new HashMap<>(Map.of("project_id",project,"activity_id",activity,"enabled",true,"modules_enabled",true,
            "project_status","ACTIVE","department_status","ACTIVE","activity_status","PLANNED",
            "starts_at",Timestamp.from(Instant.now().plusSeconds(3600))));
    }
    @Test void invalidTokenNeverQueriesInternalData() {
        assertThatThrownBy(()->service.publicInfo("guess")).isInstanceOf(ApiException.class);
        verifyNoInteractions(jdbc,audit,directory);
    }
    @Test void stoppedLinkDoesNotExposeActivityDetails() {
        context.put("enabled",false); stubContext();
        assertThatThrownBy(()->service.publicInfo(token)).isInstanceOf(ApiException.class)
            .hasMessage("报名链接无效或已停用");
        verifyNoInteractions(audit,directory);
    }
    @Test void expiredActivityRejectsNewSubmission() { context.put("roster_deadline",Timestamp.from(Instant.now().minusSeconds(1))); rejectClosed(); }
    @Test void closedProjectRejectsNewSubmission() { context.put("project_status","CLOSED"); rejectClosed(); }
    @Test void disabledRosterModuleRejectsNewSubmission() { context.put("modules_enabled",false); rejectClosed(); }
    @Test void inactiveDepartmentRejectsNewSubmission() { context.put("department_status","DISABLED"); rejectClosed(); }
    @Test void duplicatePeopleInOneEnterpriseCannotPartiallyInsert() {
        stubSubmission(List.of());
        var person=person(); var body=new ActivityRegistrationService.Submission(submission,"示例企业",List.of(person,person),true);
        assertThatThrownBy(()->service.submit(token,body)).isInstanceOf(ApiException.class).hasMessage("参会人手机号不能重复");
        noWrites();
    }
    @Test void networkRetryReturnsSameReceiptWithoutAnotherRosterOrAudit() throws Exception {
        var body=body(); var savedAt=Instant.parse("2026-10-02T00:00:00Z");
        String digest=RegistrationThrottle.digest(mapper.writeValueAsString(List.of(body.enterpriseName(),body.participants())));
        stubSubmission(List.of(Map.of("payload_digest",digest,"total",1,"created_at",Timestamp.from(savedAt))));
        assertThat(service.submit(token,body)).isEqualTo(new ActivityRegistrationService.Receipt(submission.toString(),1,savedAt));
        noWrites();
    }
    @Test void sameSubmissionNumberCannotReplaceEarlierPersonalDetails() {
        stubSubmission(List.of(Map.of("payload_digest","different")));
        assertThatThrownBy(()->service.submit(token,body())).isInstanceOf(ApiException.class).hasMessage("资料已变化，请重新提交");
        noWrites();
    }
    /** 开启公众号后不能绕过微信门禁；旧匿名收据也不能升级成领取私人绑定链接的凭证。 */
    @Test void enabledWechatRequiresVerifiedIdentityBeforeAnyRosterWrite() {
        stubContext(); when(wechat.enabled()).thenReturn(true);
        when(wechat.require()).thenThrow(new ApiException("WECHAT_REQUIRED","请使用微信重新扫码",org.springframework.http.HttpStatus.UNAUTHORIZED));
        assertThatThrownBy(()->service.submit(token,body())).isInstanceOf(ApiException.class).hasMessage("请使用微信重新扫码");
        noWrites(); verifyNoInteractions(binding);
    }
    @Test void selfSelectionMustBelongToSubmittedPeople() {
        stubContext(); var input=new ActivityRegistrationService.Submission(submission,"示例企业",List.of(person()),true,1);
        assertThatThrownBy(()->service.submit(token,input)).isInstanceOf(ApiException.class).hasMessage("请选择本人参会信息");
        noWrites(); verifyNoInteractions(binding,wechat);
    }
    @Test void legacyAnonymousReceiptCannotRevealPersonalLinksAfterWechatEnabled() throws Exception {
        var body=body(); var savedAt=Instant.parse("2026-10-02T00:00:00Z");
        String digest=RegistrationThrottle.digest(mapper.writeValueAsString(List.of(body.enterpriseName(),body.participants())));
        stubSubmission(List.of(Map.of("payload_digest",digest,"total",1,"created_at",Timestamp.from(savedAt))));
        var identity=new WechatIdentityService.Identity("wx1234567890abcdef","test-visitor");
        when(wechat.enabled()).thenReturn(true); when(wechat.require()).thenReturn(identity); when(wechat.current()).thenReturn(identity);
        assertThat(service.submit(token,body).bindingLinks()).isEmpty();
        noWrites(); verifyNoInteractions(binding);
    }
    private void rejectClosed() {
        stubSubmission(List.of());
        assertThatThrownBy(()->service.submit(token,body())).isInstanceOf(ApiException.class).hasMessage("本活动已停止报名");
        noWrites();
    }
    private void stubContext() { when(jdbc.queryForList(contains("FROM activity_registration_link l"),eq(token))).thenReturn(List.of(context)); }
    private void stubSubmission(List<Map<String,Object>> saved) {
        stubContext();
        when(jdbc.queryForList("SELECT id FROM project_record WHERE id=? FOR UPDATE",project)).thenReturn(List.of(Map.of("id",project)));
        when(jdbc.queryForList(contains("FROM activity_registration_submission"),eq(activity),eq(submission))).thenReturn(saved);
    }
    private ActivityRegistrationService.Person person() { return new ActivityRegistrationService.Person("示例联系人","13800000001","负责人"); }
    private ActivityRegistrationService.Submission body() { return new ActivityRegistrationService.Submission(submission,"示例企业",List.of(person()),true); }
    private void noWrites() {
        verify(jdbc,never()).update(anyString(),any(Object[].class));
        verifyNoInteractions(audit,directory);
    }
}
