package com.runshang.ops.identity.mfa;

/** 只在密码已验证后返回注册资料；普通挑战不会返回账号内部数据。 */
public class MfaChallengeException extends RuntimeException {
    private final Challenge challenge;
    public MfaChallengeException(Challenge challenge) { super("请完成验证器验证"); this.challenge = challenge; }
    public Challenge challenge() { return challenge; }
    public record Challenge(String type, String setupToken, String secret, String provisioningUri, int expiresInSeconds) {}
}
