package com.runshang.ops.deployment;

import static org.assertj.core.api.Assertions.*;
import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.identity.config.SecurityProperties;
import com.runshang.ops.project.files.*;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;

/** 正式安全配置必须明确完整；关闭文件服务只禁用文件能力，不绕过 HTTPS、受限账号和独立迁移边界。 */
class ProductionConfigurationTest {
    private MockEnvironment env() {
        return new MockEnvironment().withProperty("server.servlet.session.cookie.secure","true")
                .withProperty("spring.flyway.enabled","false").withProperty("spring.datasource.username","runshang_app");
    }
    private SecurityProperties security(String origin) {
        return new SecurityProperties(List.of(origin),List.of("172.30.10.2"),null,null);
    }
    private FileProperties files(boolean approved) {
        return new FileProperties(true,approved,1024*1024,Set.of("pdf"),"https://storage.test","region","files",
                "synthetic-key","synthetic-secret",false,"clamav",3310,15000,60);
    }
    private FileProperties disabledFiles() {
        return new FileProperties(false,false,0,Set.of(),"","","","","",false,"",3310,15000,60);
    }
    private void configure(MockEnvironment env,SecurityProperties security,FileProperties files) {
        new ProductionConfiguration(env,security,files,new FileSafety(files));
    }
    @Test void completeExplicitProductionConfigurationIsAccepted() {
        assertThatCode(()->configure(env(),security("https://ops.company.test"),files(true))).doesNotThrowAnyException();
    }
    @Test void h5AndEmployeeOriginsAreExplicitWhileUnsafeListsRemainRejected() {
        // 双入口只放行两个指定 HTTPS 域名，不能借 H5 接入扩大为任意来源。
        var origins=List.of("https://ops.company.test","https://h5.company.test");
        assertThatCode(()->configure(env(),new SecurityProperties(origins,List.of("172.30.10.2"),null,null),files(true))).doesNotThrowAnyException();
        for(var invalid:List.of(List.<String>of(),List.of(origins.getFirst(),origins.getFirst()),
                List.of(origins.getFirst(),"http://h5.company.test"),List.of(origins.getFirst(),"https://*.company.test"),
                List.of(origins.getFirst(),"https://h5.company.test/hwpx/"),List.of(origins.getFirst(),origins.getLast(),"https://third.company.test")))
            assertThatThrownBy(()->configure(env(),new SecurityProperties(invalid,List.of("172.30.10.2"),null,null),files(true))).isInstanceOf(IllegalStateException.class);
    }
    @Test void disabledFilesAllowSecureProductionWithoutStorageCredentials() {
        var disabled=disabledFiles();
        assertThatCode(()->configure(env(),security("https://ops.company.test"),disabled)).doesNotThrowAnyException();
        // 允许应用启动不等于允许上传下载：文件入口仍保持不可用，不能空配后降级为本地存储。
        var safety=new FileSafety(disabled);
        assertThat(safety.available()).isFalse();
        assertThatThrownBy(safety::requireAvailable).isInstanceOfSatisfying(ApiException.class,
                error->assertThat(error.code()).isEqualTo("FILES_UNAVAILABLE"));
    }
    @Test void enabledFilesRejectMissingConfigurationOrUnapprovedStorage() {
        assertThatThrownBy(()->configure(env(),security("https://ops.company.test"),files(false))).isInstanceOf(IllegalStateException.class);
        var incomplete=new FileProperties(true,true,0,Set.of(),"","","","","",false,"",3310,15000,60);
        assertThatThrownBy(()->configure(env(),security("https://ops.company.test"),incomplete)).isInstanceOf(IllegalStateException.class);
    }
    @Test void insecureCookieInlineMigrationAndPrivilegedRuntimeAreRejected() {
        // 文件开关的两种状态都执行同一组业务身份和 Cookie 守卫，防止可选服务变成生产旁路。
        for(var fileConfig:List.of(files(true),disabledFiles()))
            for(var override:List.of(new String[]{"server.servlet.session.cookie.secure","false"},
                    new String[]{"spring.flyway.enabled","true"},new String[]{"spring.datasource.username","runshang_migrator"},
                    new String[]{"app.bootstrap-admin.enabled","true"})) {
                assertThatThrownBy(()->configure(env().withProperty(override[0],override[1]),security("https://ops.company.test"),fileConfig)).isInstanceOf(IllegalStateException.class);
            }
    }
    @Test void localProfileAndInvalidHttpsOriginsAreRejectedWithEitherFileSetting() {
        for(var fileConfig:List.of(files(true),disabledFiles())) {
            var local=env();local.setActiveProfiles("production","local");
            assertThatThrownBy(()->configure(local,security("https://ops.company.test"),fileConfig)).isInstanceOf(IllegalStateException.class);
            for(var origin:List.of("http://ops.company.test","https://ops.example.com","https://ops.company.test/path"))
                assertThatThrownBy(()->configure(env(),security(origin),fileConfig)).isInstanceOf(IllegalStateException.class);
        }
    }
    @Test void missingTrustedProxyIsRejectedWithEitherFileSetting() {
        for(var fileConfig:List.of(files(true),disabledFiles())) {
            var untrusted=new SecurityProperties(List.of("https://ops.company.test"),List.of(),null,null);
            assertThatThrownBy(()->configure(env(),untrusted,fileConfig)).isInstanceOf(IllegalStateException.class);
        }
    }
}
