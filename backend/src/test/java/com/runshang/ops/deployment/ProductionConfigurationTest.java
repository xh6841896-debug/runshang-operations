package com.runshang.ops.deployment;

import static org.assertj.core.api.Assertions.*;
import com.runshang.ops.identity.config.SecurityProperties;
import com.runshang.ops.project.files.*;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;

/** 正式安全配置必须明确完整；测试证明弱Cookie、迁移旁路、试用profile及未批准存储均无法启动。 */
class ProductionConfigurationTest {
    private MockEnvironment env() {
        return new MockEnvironment().withProperty("server.servlet.session.cookie.secure","true")
                .withProperty("spring.flyway.enabled","false").withProperty("spring.datasource.username","runshang_app");
    }
    private SecurityProperties security(String origin) {
        return new SecurityProperties(List.of(origin),List.of("172.30.10.2"),null,null);
    }
    private FileSafety files(boolean approved) {
        return new FileSafety(new FileProperties(true,approved,1024*1024,Set.of("pdf"),"https://storage.test","region","files",
                "synthetic-key","synthetic-secret",false,"clamav",3310,15000,60));
    }
    @Test void completeExplicitProductionConfigurationIsAccepted() {
        assertThatCode(()->new ProductionConfiguration(env(),security("https://ops.company.test"),files(true))).doesNotThrowAnyException();
    }
    @Test void insecureCookieInlineMigrationAndPrivilegedRuntimeAreRejected() {
        for(var override:List.of(new String[]{"server.servlet.session.cookie.secure","false"},
                new String[]{"spring.flyway.enabled","true"},new String[]{"spring.datasource.username","runshang_migrator"},
                new String[]{"app.bootstrap-admin.enabled","true"})) {
            assertThatThrownBy(()->new ProductionConfiguration(env().withProperty(override[0],override[1]),security("https://ops.company.test"),files(true))).isInstanceOf(IllegalStateException.class);
        }
    }
    @Test void localProfilePlaceholderOriginAndUnapprovedStorageAreRejected() {
        var local=env();local.setActiveProfiles("production","local");
        assertThatThrownBy(()->new ProductionConfiguration(local,security("https://ops.company.test"),files(true))).isInstanceOf(IllegalStateException.class);
        for(var origin:List.of("http://ops.company.test","https://ops.example.com","https://ops.company.test/path"))
            assertThatThrownBy(()->new ProductionConfiguration(env(),security(origin),files(true))).isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(()->new ProductionConfiguration(env(),security("https://ops.company.test"),files(false))).isInstanceOf(IllegalStateException.class);
    }
}
