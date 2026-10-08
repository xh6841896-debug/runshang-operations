package com.runshang.ops.identity.security;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.identity.management.IdentityManagementService;
import org.junit.jupiter.api.Test;

/** 同一服务端策略覆盖账号创建、重置及改密，强度为建议但 BCrypt 截断边界仍须拒绝。 */
class PasswordPolicyTest {
    @Test
    void acceptsEightCharactersWithoutRequiringComposition() {
        assertThatCode(() -> IdentityManagementService.validatePassword("12345678")).doesNotThrowAnyException();
        assertThatCode(() -> IdentityManagementService.validatePassword("Abcdef1!")).doesNotThrowAnyException();
    }

    @Test
    void rejectsShortBlankAndByteTruncatedPasswords() {
        for (String value : new String[]{"1234567", "        ", "中".repeat(25)}) {
            assertThatThrownBy(() -> IdentityManagementService.validatePassword(value)).isInstanceOf(ApiException.class);
        }
        assertThatThrownBy(() -> IdentityManagementService.validatePassword(null)).isInstanceOf(ApiException.class);
        assertThatCode(() -> IdentityManagementService.validatePassword("中".repeat(24))).doesNotThrowAnyException();
    }
}
