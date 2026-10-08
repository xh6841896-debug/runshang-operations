package com.runshang.ops.deployment;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.runshang.ops.common.exception.ApiException;
import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.Test;

/** 离线初始化不能因终端换行而改变密码，也不能裁掉用户有意设置的空格。 */
class ProductionInitialAdminTest {
    @Test
    void removesOnlyTheTerminalLineEnding() {
        for (String ending : new String[]{"", "\n", "\r\n"}) {
            assertThat(ProductionInitialAdmin.passwordFromInput(("1234567 " + ending).getBytes(StandardCharsets.UTF_8)))
                .isEqualTo("1234567 ");
        }
    }

    @Test
    void sharesThePasswordLengthAndBlankBoundary() {
        for (String value : new String[]{"1234567\r\n", "        \n", "中".repeat(25) + "\n"}) {
            assertThatThrownBy(() -> ProductionInitialAdmin.passwordFromInput(value.getBytes(StandardCharsets.UTF_8)))
                .isInstanceOf(ApiException.class);
        }
    }
}
