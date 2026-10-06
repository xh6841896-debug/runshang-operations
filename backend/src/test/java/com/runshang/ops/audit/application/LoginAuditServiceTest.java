package com.runshang.ops.audit.application;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

/** 验证审计元数据截断不会破坏 Unicode 字符。 */
class LoginAuditServiceTest {

    /** 中文和表情按码点计数，不能从 UTF-16 代理对中间截断。 */
    @Test
    void boundsAuditMetadataByUnicodeCodePoint() {
        String value = "员".repeat(512) + "😀";

        String bounded = LoginAuditService.bounded(value, 512);

        assertThat(bounded).hasSize(512);
        assertThat(bounded.codePointCount(0, bounded.length())).isEqualTo(512);
    }

    /** 空值和未超限字符串应原样保留。 */
    @Test
    void preservesNullAndShortValues() {
        assertThat(LoginAuditService.bounded(null, 64)).isNull();
        assertThat(LoginAuditService.bounded("Mozilla/5.0", 512)).isEqualTo("Mozilla/5.0");
    }
}
