package com.runshang.ops.project;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import com.runshang.ops.common.exception.ApiException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.jdbc.core.JdbcTemplate;

/** 公开签到门禁先于写入；原人工记录、重复扫码及不同微信不能被公开请求覆盖。 */
@ExtendWith(MockitoExtension.class)
class WechatCheckInServiceTest {
    @Mock JdbcTemplate jdbc;
    @Mock ModuleAccess access;
    @Mock WechatIdentityService wechat;
    @Mock ProjectAudit audit;
    private WechatCheckInService service;
    private final UUID project=UUID.randomUUID(),activity=UUID.randomUUID(),node=UUID.randomUUID(),roster=UUID.randomUUID();
    private final String token="a".repeat(43);
    private final WechatIdentityService.Identity identity=new WechatIdentityService.Identity("wx1234567890abcdef","test-self");
    private Map<String,Object> context,person;
    @BeforeEach void setup() {
        service=new WechatCheckInService(jdbc,access,new PublicEntryLinks("https://events.example.com"),wechat,audit);
        context=new HashMap<>(); context.putAll(Map.of("project_id",project,"activity_id",activity,"node_id",node,"activity_name","测试活动","node_name","入场","modules_enabled",true,"project_status","ACTIVE","department_status","ACTIVE","activity_status","PLANNED"));
        context.put("starts_at",Timestamp.from(Instant.now().minusSeconds(60))); context.put("ends_at",Timestamp.from(Instant.now().plusSeconds(600)));
        person=new HashMap<>(Map.of("id",roster,"name","测试本人","enterprise_name","测试企业","status","FORMAL"));
        lenient().when(wechat.configured()).thenReturn(true); lenient().when(wechat.current()).thenReturn(identity); lenient().when(wechat.require()).thenReturn(identity);
        lenient().when(jdbc.queryForList(contains("FROM activity_checkin_link l"),eq(token))).thenReturn(List.of(context));
        lenient().when(jdbc.queryForList(contains("FROM activity_roster r JOIN"),eq(project),eq(activity),eq(identity.appId()),eq(identity.openId()))).thenReturn(List.of(person));
    }
    @Test void invalidCodeDoesNotReadRoster() { assertThatThrownBy(()->service.view("wrong")).isInstanceOf(ApiException.class); verifyNoInteractions(jdbc,audit); }
    @Test void stoppedCodeDoesNotRevealName() {
        when(jdbc.queryForList(contains("FROM activity_checkin_link l"),eq(token))).thenReturn(List.of());
        assertThatThrownBy(()->service.view(token)).isInstanceOf(ApiException.class); noWrites();
    }
    @Test void confirmationIsRequired() { assertThatThrownBy(()->service.confirm(token,new WechatBindingService.Confirm(false))).isInstanceOf(ApiException.class); verifyNoInteractions(jdbc,audit); }
    @Test void pendingRosterCannotCheckIn() { person.put("status","PENDING"); reject("报名待审核"); }
    @Test void cancelledRosterCannotCheckIn() { person.put("status","CANCELLED"); reject("当前不在正式名单中"); }
    @Test void earlyAndExpiredWindowCannotWrite() { context.put("starts_at",Timestamp.from(Instant.now().plusSeconds(60))); reject("签到尚未开始"); context.put("starts_at",Timestamp.from(Instant.now().minusSeconds(120))); context.put("ends_at",Timestamp.from(Instant.now().minusSeconds(60))); reject("签到已关闭"); }
    @Test void closedProjectOrDisabledModulesCannotWrite() { context.put("project_status","CLOSED"); reject("签到已关闭"); context.put("project_status","ACTIVE"); context.put("modules_enabled",false); reject("签到已关闭"); }
    @Test void differentWechatCannotSelectAnotherPerson() {
        var other=new WechatIdentityService.Identity(identity.appId(),"test-other"); when(wechat.current()).thenReturn(other); when(wechat.require()).thenReturn(other);
        var view=service.view(token); assertThat(view.phase()).isEqualTo("UNBOUND"); assertThat(view.name()).isEmpty();
        reject("请先打开个人报名确认链接绑定微信");
    }
    @Test void repeatedScanKeepsOriginalTimeAndAuditCount() { recorded("PRESENT"); }
    @Test void staffAbsenceCorrectionCannotBeReplacedByPublicScan() { recorded("ABSENT"); }
    private void recorded(String status) {
        Instant saved=Instant.parse("2026-10-02T01:00:00Z");
        // 成功签到会先锁项目行；精确模拟此读取，保留严格匹配和禁止改写原记录的断言。
        when(jdbc.queryForList("SELECT id FROM project_record WHERE id=? FOR UPDATE",project)).thenReturn(List.of(Map.of("id",project)));
        when(jdbc.queryForList(contains("FROM attendance_record WHERE"),eq(node),eq(roster))).thenReturn(List.of(Map.of("status",status,"checked_at",Timestamp.from(saved))));
        var view=service.confirm(token,new WechatBindingService.Confirm(true));
        assertThat(view.phase()).isEqualTo("RECORDED"); assertThat(view.attendanceStatus()).isEqualTo(status); assertThat(view.checkedAt()).isEqualTo(saved); noWrites();
    }
    private void reject(String message) { assertThatThrownBy(()->service.confirm(token,new WechatBindingService.Confirm(true))).isInstanceOf(ApiException.class).hasMessage(message); noWrites(); }
    private void noWrites() { verify(jdbc,never()).update(anyString(),any(Object[].class)); verifyNoInteractions(audit); }
}
