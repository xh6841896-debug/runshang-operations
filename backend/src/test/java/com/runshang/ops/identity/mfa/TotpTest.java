package com.runshang.ops.identity.mfa;

import static org.assertj.core.api.Assertions.*;
import java.util.Base64;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

/** 用 RFC 6238 官方向量的末六位校验互操作性，并验证重放、时钟偏差与密文隔离。 */
class TotpTest {
    private static final String RFC_SECRET = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";

    @ParameterizedTest
    @CsvSource({"59,287082", "1111111109,081804", "1111111111,050471", "1234567890,005924", "2000000000,279037", "20000000000,353130"})
    void matchesPublishedVectors(long seconds, String expected) { assertThat(Totp.code(RFC_SECRET, seconds / 30)).isEqualTo(expected); }

    @Test void limitsClockSkewAndRejectsReplay() {
        String value = Totp.code(RFC_SECRET, 100);
        assertThat(Totp.match(RFC_SECRET, value, 3030, 99)).isEqualTo(100);
        assertThat(Totp.match(RFC_SECRET, value, 3060, 99)).isEqualTo(-1);
        assertThat(Totp.match(RFC_SECRET, value, 3000, 100)).isEqualTo(-1);
        assertThat(Totp.match(RFC_SECRET, "12345", 3000, -1)).isEqualTo(-1);
    }

    @Test void encryptsWithFreshNonceAndBindsCiphertextToEmployee() {
        var cipher = new MfaSecretCipher(Base64.getEncoder().encodeToString(new byte[32]));
        UUID employee = UUID.randomUUID();
        String first = cipher.encrypt(employee, RFC_SECRET), second = cipher.encrypt(employee, RFC_SECRET);
        assertThat(first).isNotEqualTo(second).doesNotContain(RFC_SECRET);
        assertThat(cipher.decrypt(employee, first)).isEqualTo(RFC_SECRET);
        assertThatThrownBy(() -> cipher.decrypt(UUID.randomUUID(), first)).isInstanceOf(IllegalStateException.class);
        byte[] tampered = Base64.getDecoder().decode(first); tampered[tampered.length - 1] ^= 1;
        assertThatThrownBy(() -> cipher.decrypt(employee, Base64.getEncoder().encodeToString(tampered))).isInstanceOf(IllegalStateException.class);
    }

    @Test void refusesMissingKeyAndGeneratesIndependentSecrets() {
        assertThatThrownBy(() -> new MfaSecretCipher("").encrypt(UUID.randomUUID(), RFC_SECRET)).hasMessageContaining("尚未配置");
        assertThat(Totp.newSecret()).matches("[A-Z2-7]{32}").isNotEqualTo(Totp.newSecret());
    }
}
