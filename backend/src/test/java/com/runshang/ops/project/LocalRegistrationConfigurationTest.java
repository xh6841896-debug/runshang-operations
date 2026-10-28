package com.runshang.ops.project;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.boot.env.YamlPropertySourceLoader;
import org.springframework.core.env.MapPropertySource;
import org.springframework.core.env.StandardEnvironment;
import org.springframework.core.io.ClassPathResource;

/** 只验证报名入口的配置解析：本机有可用缺省值，显式地址优先，正式配置仍须部署者填写。 */
class LocalRegistrationConfigurationTest {
    @Test
    void localPreviewUsesTheLocalFrontendWhenNoAddressWasProvided() throws IOException {
        var env = configuration("application-local.yml", Map.of());
        assertThat(new PublicEntryLinks(env.getProperty("app.registration.public-base-url")).base())
            .isEqualTo("http://127.0.0.1:5173");
    }

    @Test
    void explicitlyConfiguredAddressStillOverridesTheLocalDefault() throws IOException {
        var env = configuration("application-local.yml", Map.of("APP_REGISTRATION_PUBLIC_BASE_URL", "https://h5.vdian.cc/hwpx/"));
        assertThat(new PublicEntryLinks(env.getProperty("app.registration.public-base-url")).base())
            .isEqualTo("https://h5.vdian.cc/hwpx");
    }

    @Test
    void baseConfigurationDoesNotPublishALocalPreviewAddress() throws IOException {
        assertThat(configuration("application.yml", Map.of()).getProperty("app.registration.public-base-url")).isEmpty();
    }

    private StandardEnvironment configuration(String resource, Map<String, Object> overrides) throws IOException {
        // 排除运行测试的电脑环境，避免 CI 或开发机已经配置的地址掩盖缺省值回归。
        var env = new StandardEnvironment();
        env.getPropertySources().remove(StandardEnvironment.SYSTEM_ENVIRONMENT_PROPERTY_SOURCE_NAME);
        env.getPropertySources().remove(StandardEnvironment.SYSTEM_PROPERTIES_PROPERTY_SOURCE_NAME);
        env.getPropertySources().addFirst(new MapPropertySource("registration-test-overrides", overrides));
        for (var source : new YamlPropertySourceLoader().load("registration-configuration", new ClassPathResource(resource))) {
            env.getPropertySources().addLast(source);
        }
        return env;
    }
}
