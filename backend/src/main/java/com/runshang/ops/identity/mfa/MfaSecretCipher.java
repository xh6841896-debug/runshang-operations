package com.runshang.ops.identity.mfa;

import com.runshang.ops.common.exception.ApiException;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.UUID;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

/** AES-256-GCM 密钥由环境注入；员工 ID 作为附加认证数据，禁止跨账号搬移密文。 */
@Component
public class MfaSecretCipher {
    private final byte[] key;
    public MfaSecretCipher(@Value("${app.security.mfa.encryption-key:}") String configured) {
        key = configured.isBlank() ? null : Base64.getDecoder().decode(configured);
        if (key != null && key.length != 32) throw new IllegalArgumentException("MFA 加密密钥必须是 Base64 编码的 32 字节随机值");
    }
    public String encrypt(UUID employeeId, String secret) {
        requireKey();
        byte[] nonce = new byte[12]; new SecureRandom().nextBytes(nonce);
        try {
            Cipher cipher = cipher(Cipher.ENCRYPT_MODE, nonce, employeeId);
            byte[] encrypted = cipher.doFinal(secret.getBytes(StandardCharsets.US_ASCII));
            return Base64.getEncoder().encodeToString(ByteBuffer.allocate(12 + encrypted.length).put(nonce).put(encrypted).array());
        } catch (GeneralSecurityException exception) { throw new IllegalStateException("MFA 加密失败", exception); }
    }
    public String decrypt(UUID employeeId, String value) {
        requireKey();
        try {
            byte[] data = Base64.getDecoder().decode(value);
            if (data.length < 29) throw new IllegalArgumentException("密文格式无效");
            byte[] nonce = java.util.Arrays.copyOf(data, 12);
            return new String(cipher(Cipher.DECRYPT_MODE, nonce, employeeId).doFinal(data, 12, data.length - 12), StandardCharsets.US_ASCII);
        } catch (GeneralSecurityException | IllegalArgumentException exception) { throw new IllegalStateException("MFA 密文不可用，请检查密钥配置", exception); }
    }
    private Cipher cipher(int mode, byte[] nonce, UUID employeeId) throws GeneralSecurityException {
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(mode, new SecretKeySpec(key, "AES"), new GCMParameterSpec(128, nonce));
        cipher.updateAAD(employeeId.toString().getBytes(StandardCharsets.US_ASCII)); return cipher;
    }
    private void requireKey() {
        if (key == null) throw new ApiException("MFA_UNAVAILABLE", "验证器服务尚未配置，请联系系统管理员", HttpStatus.SERVICE_UNAVAILABLE);
    }
}
