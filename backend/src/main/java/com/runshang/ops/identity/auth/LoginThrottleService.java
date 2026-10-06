package com.runshang.ops.identity.auth;

import com.runshang.ops.identity.config.SecurityProperties;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

@Service
/**
 * 使用 Redis 统计短期失败登录，分别限制“账号+来源地址”和账号全局次数。
 * 双维度既减缓单点暴力尝试，也能识别攻击者更换来源地址持续撞同一账号。
 */
public class LoginThrottleService {

    private static final String PAIR_KEY_PREFIX = "runshang:auth:failure:pair:";
    private static final String ACCOUNT_KEY_PREFIX = "runshang:auth:failure:account:";

    // 递增与窗口建立原子执行；旧版本留下的无 TTL 键也恢复自动解封，不能永久锁住账号。
    private static final DefaultRedisScript<Long> FAILURE = new DefaultRedisScript<>("""
            local count = redis.call('INCR', KEYS[1])
            if redis.call('TTL', KEYS[1]) < 0 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
            return count
            """, Long.class);

    private final StringRedisTemplate redis;
    private final SecurityProperties properties;

    public LoginThrottleService(StringRedisTemplate redis, SecurityProperties properties) {
        this.redis = redis;
        this.properties = properties;
    }

    /** 密码校验前快速拒绝已经达到任一阈值的请求。 */
    public void assertAllowed(String username, String sourceAddress) {
        if (reached(pairKey(username, sourceAddress), properties.login().maxAttempts())
                || reached(accountKey(username), properties.login().accountMaxAttempts())) {
            throw new LoginRestrictedException();
        }
    }

    /** 同时递增两个计数器，并告知调用方本次失败是否刚好触发限制。 */
    public boolean recordFailure(String username, String sourceAddress) {
        long pairAttempts = increment(pairKey(username, sourceAddress));
        long accountAttempts = increment(accountKey(username));
        return pairAttempts >= properties.login().maxAttempts()
                || accountAttempts >= properties.login().accountMaxAttempts();
    }

    /** 首次写入计数器时设置过期时间，让限制在封禁窗口后自动解除。 */
    private long increment(String key) {
        Long attempts = redis.execute(FAILURE, List.of(key), Long.toString(properties.login().blockDuration().toSeconds()));
        if (attempts == null) throw new IllegalStateException("登录限流未返回计数，拒绝继续认证");
        return attempts;
    }

    /** 登录成功后清除对应失败痕迹，避免合法用户继续受旧失败次数影响。 */
    public void reset(String username, String sourceAddress) {
        redis.delete(List.of(pairKey(username, sourceAddress), accountKey(username)));
    }

    private boolean reached(String key, int threshold) {
        String value = redis.opsForValue().get(key);
        return value != null && Long.parseLong(value) >= threshold;
    }

    /** Redis 键只保留不可逆摘要，不直接暴露内部账号和来源地址。 */
    private String pairKey(String username, String sourceAddress) {
        return PAIR_KEY_PREFIX + sha256(normalizeUsername(username) + "|" + sourceAddress);
    }

    private String accountKey(String username) {
        return ACCOUNT_KEY_PREFIX + sha256(normalizeUsername(username));
    }

    /** 与忽略大小写的账号查询保持一致，避免同一账号产生多组计数。 */
    private String normalizeUsername(String username) {
        return username.trim().toLowerCase(Locale.ROOT);
    }

    private String sha256(String normalized) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256")
                    .digest(normalized.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("SHA-256 is unavailable", exception);
        }
    }
}
