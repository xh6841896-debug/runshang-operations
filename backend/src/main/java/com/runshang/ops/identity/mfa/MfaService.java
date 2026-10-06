package com.runshang.ops.identity.mfa;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.identity.management.IdentityAudit;
import com.runshang.ops.identity.management.SessionRevocation;
import com.runshang.ops.identity.security.UserPrincipal;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.*;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 注册票据只有五分钟有效期，不授予登录权限；消费口令和恢复码时锁定员工，阻断并发重放。 */
@Service
public class MfaService {
    private final JdbcTemplate jdbc;
    private final StringRedisTemplate redis;
    private final ObjectMapper mapper;
    private final MfaSecretCipher cipher;
    private final IdentityAudit audit;
    private final SessionRevocation sessions;
    public MfaService(JdbcTemplate jdbc, StringRedisTemplate redis, ObjectMapper mapper, MfaSecretCipher cipher,
                      IdentityAudit audit, SessionRevocation sessions) {
        this.jdbc = jdbc; this.redis = redis; this.mapper = mapper; this.cipher = cipher; this.audit = audit; this.sessions = sessions;
    }
    public record Pending(UUID employeeId, long securityVersion, String encryptedSecret) {}

    @Transactional
    public List<String> verify(UserPrincipal principal, String code, String setupToken, boolean required) {
        // 密码认证快照必须在拿到行锁后仍有效，避免停用/重置与登录同时发生。
        long version = jdbc.queryForObject("SELECT security_version FROM iam_employee WHERE id=? FOR NO KEY UPDATE", Long.class, principal.employeeId());
        if (version != principal.securityVersion()) throw new ApiException("AUTH_STATE_CHANGED", "账号状态已变化，请重新登录", HttpStatus.UNAUTHORIZED);
        var rows = jdbc.queryForList("SELECT encrypted_secret, last_step, recovery_hashes FROM iam_mfa WHERE employee_id=?", principal.employeeId());
        if (rows.isEmpty()) {
            if (!required) return List.of();
            if (setupToken == null || setupToken.isBlank()) throw new MfaChallengeException(begin(principal));
            return enroll(principal, setupToken, code);
        }
        if (code == null || code.isBlank()) throw new MfaChallengeException(new MfaChallengeException.Challenge("VERIFY", null, null, null, 0));
        var row = rows.getFirst();
        long step = Totp.match(cipher.decrypt(principal.employeeId(), (String) row.get("encrypted_secret")), code,
                Instant.now().getEpochSecond(), ((Number) row.get("last_step")).longValue());
        if (step >= 0) {
            jdbc.update("UPDATE iam_mfa SET last_step=? WHERE employee_id=?", step, principal.employeeId());
        } else {
            int consumed = jdbc.update("UPDATE iam_mfa SET recovery_hashes=array_remove(recovery_hashes, ?) WHERE employee_id=? AND ?=ANY(recovery_hashes)",
                    Totp.digest(code), principal.employeeId(), Totp.digest(code));
            if (consumed != 1) throw invalid();
            audit.recordAs(principal.employeeId(), principal.departmentId(), "MFA_RECOVERY_USED", "mfa", principal.employeeId(), "使用一次性恢复码登录", null, Map.of("recoveryCodeConsumed", true));
        }
        return List.of();
    }

    /** 同一员工只保留最新注册票据，防止旧设备注册资料被反复利用。 */
    private MfaChallengeException.Challenge begin(UserPrincipal principal) {
        String secret = Totp.newSecret(), token = Totp.randomToken();
        String key = "runshang:mfa:setup:" + principal.employeeId();
        try {
            redis.opsForValue().set(key, Totp.digest(token) + ":" + mapper.writeValueAsString(
                    new Pending(principal.employeeId(), principal.securityVersion(), cipher.encrypt(principal.employeeId(), secret))), Duration.ofMinutes(5));
        } catch (com.fasterxml.jackson.core.JsonProcessingException exception) { throw new IllegalStateException(exception); }
        String label = URLEncoder.encode("润商网络:" + principal.username(), StandardCharsets.UTF_8).replace("+", "%20");
        String uri = "otpauth://totp/" + label + "?secret=" + secret + "&issuer=" + URLEncoder.encode("润商网络", StandardCharsets.UTF_8) + "&algorithm=SHA1&digits=6&period=30";
        return new MfaChallengeException.Challenge("SETUP", token, secret, uri, 300);
    }

    private List<String> enroll(UserPrincipal principal, String token, String code) {
        String key = "runshang:mfa:setup:" + principal.employeeId();
        String raw = redis.opsForValue().get(key);
        if (raw == null || !raw.startsWith(Totp.digest(token) + ":")) throw new ApiException("MFA_SETUP_EXPIRED", "注册已过期，请重新输入账号密码开始", HttpStatus.UNAUTHORIZED);
        Pending pending;
        try { pending = mapper.readValue(raw.substring(65), Pending.class); }
        catch (com.fasterxml.jackson.core.JsonProcessingException exception) { throw new IllegalStateException(exception); }
        if (!pending.employeeId().equals(principal.employeeId()) || pending.securityVersion() != principal.securityVersion()) throw invalid();
        long step = Totp.match(cipher.decrypt(principal.employeeId(), pending.encryptedSecret()), code, Instant.now().getEpochSecond(), -1);
        if (step < 0) throw invalid();
        List<String> recovery = new ArrayList<>();
        for (int i = 0; i < 8; i++) recovery.add(Totp.randomToken());
        String[] hashes = recovery.stream().map(Totp::digest).toArray(String[]::new);
        jdbc.update(connection -> {
            var statement = connection.prepareStatement("INSERT INTO iam_mfa(employee_id,encrypted_secret,last_step,recovery_hashes) VALUES (?,?,?,?)");
            statement.setObject(1, principal.employeeId()); statement.setString(2, pending.encryptedSecret());
            statement.setLong(3, step); statement.setArray(4, connection.createArrayOf("text", hashes)); return statement;
        });
        redis.delete(key);
        // 首次绑定也撤销可能存在的旧会话；新登录会话随后使用更新后的安全版本。
        sessions.existingAfterCommit(principal.username());
        jdbc.update("UPDATE iam_employee SET security_version=security_version+1 WHERE id=?", principal.employeeId());
        audit.recordAs(principal.employeeId(), principal.departmentId(), "MFA_ENROLL", "mfa", principal.employeeId(), "本人验证动态口令后绑定验证器", null, Map.of("enrolled", true));
        return recovery;
    }

    /** 重建恢复码需要重新验证密码及现有二因素，由个人安全接口负责调用。 */
    @Transactional
    public List<String> regenerateRecovery(UserPrincipal principal, String code) {
        if (jdbc.queryForObject("SELECT count(*) FROM iam_mfa WHERE employee_id=?", Long.class, principal.employeeId()) == 0)
            throw new ApiException("MFA_NOT_ENROLLED", "尚未绑定验证器", HttpStatus.BAD_REQUEST);
        verify(principal, code, null, true);
        var recovery = java.util.stream.IntStream.range(0, 8).mapToObj(i -> Totp.randomToken()).toList();
        jdbc.update(connection -> {
            var statement = connection.prepareStatement("UPDATE iam_mfa SET recovery_hashes=? WHERE employee_id=?");
            statement.setArray(1, connection.createArrayOf("text", recovery.stream().map(Totp::digest).toArray(String[]::new)));
            statement.setObject(2, principal.employeeId()); return statement;
        });
        jdbc.update("UPDATE iam_employee SET security_version=security_version+1 WHERE id=?", principal.employeeId());
        sessions.afterCommit(List.of(principal.username()));
        audit.record("MFA_RECOVERY_REGENERATE", "mfa", principal.employeeId(), "本人重新验证身份后更换恢复码", null, Map.of("previousCodesRevoked", true));
        return recovery;
    }
    private ApiException invalid() { return new ApiException("MFA_INVALID", "动态口令或恢复码无效，已使用的口令不能重复使用", HttpStatus.UNAUTHORIZED); }
}
