package com.runshang.ops.identity.mfa;

import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.HexFormat;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

/** RFC 6238 的 30 秒、6 位 HMAC-SHA1 口令；使用 JCA，不自行实现密码学原语。 */
public final class Totp {
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final String ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
    private Totp() {}

    public static String newSecret() {
        byte[] bytes = new byte[20]; RANDOM.nextBytes(bytes);
        StringBuilder encoded = new StringBuilder();
        int buffer = 0, bits = 0;
        for (byte value : bytes) {
            buffer = (buffer << 8) | (value & 255); bits += 8;
            while (bits >= 5) { bits -= 5; encoded.append(ALPHABET.charAt((buffer >> bits) & 31)); }
        }
        return encoded.toString();
    }

    /** 仅接受本系统生成的规范 Base32，避免大小写及填充歧义。 */
    private static byte[] decode(String secret) {
        if (!secret.matches("[A-Z2-7]{32}")) throw new IllegalArgumentException("验证器密钥格式错误");
        byte[] result = new byte[20]; int buffer = 0, bits = 0, index = 0;
        for (char character : secret.toCharArray()) {
            buffer = (buffer << 5) | ALPHABET.indexOf(character); bits += 5;
            if (bits >= 8) { bits -= 8; result[index++] = (byte) (buffer >> bits); }
        }
        return result;
    }

    public static String code(String secret, long step) {
        try {
            Mac mac = Mac.getInstance("HmacSHA1"); mac.init(new SecretKeySpec(decode(secret), "HmacSHA1"));
            byte[] hash = mac.doFinal(ByteBuffer.allocate(8).putLong(step).array());
            int offset = hash[hash.length - 1] & 15;
            int binary = ByteBuffer.wrap(hash, offset, 4).getInt() & 0x7fffffff;
            return String.format(java.util.Locale.ROOT, "%06d", binary % 1_000_000);
        } catch (GeneralSecurityException exception) { throw new IllegalStateException("TOTP 算法不可用", exception); }
    }

    /** 允许前后各一个时间片；已消费时间片不可再次使用。 */
    public static long match(String secret, String supplied, long epochSeconds, long lastStep) {
        if (supplied == null || !supplied.matches("[0-9]{6}")) return -1;
        long now = epochSeconds / 30;
        for (long step = now - 1; step <= now + 1; step++) {
            if (step > lastStep && MessageDigest.isEqual(code(secret, step).getBytes(StandardCharsets.US_ASCII), supplied.getBytes(StandardCharsets.US_ASCII))) return step;
        }
        return -1;
    }

    /** 恢复码与注册票据具有至少 128 位随机熵，摘要存储足以抵抗离线枚举。 */
    public static String randomToken() { byte[] bytes = new byte[24]; RANDOM.nextBytes(bytes); return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes); }
    public static String digest(String value) {
        try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8))); }
        catch (GeneralSecurityException exception) { throw new IllegalStateException(exception); }
    }
}
