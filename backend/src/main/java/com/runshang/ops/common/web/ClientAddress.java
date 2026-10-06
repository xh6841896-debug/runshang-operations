package com.runshang.ops.common.web;

import com.runshang.ops.identity.config.SecurityProperties;
import jakarta.servlet.http.HttpServletRequest;
import java.net.InetAddress;
import java.net.UnknownHostException;
import java.util.LinkedHashSet;
import java.util.Set;
import org.springframework.stereotype.Component;

@Component
/**
 * 安全解析真实客户端地址。
 * 只有直连来源在可信代理名单中时才读取 X-Forwarded-For，避免攻击者伪造来源绕过登录限流。
 */
public final class ClientAddress {

    private final Set<String> trustedProxies;

    public ClientAddress(SecurityProperties properties) {
        this.trustedProxies = new LinkedHashSet<>();
        if (properties.trustedProxies() != null) {
            properties.trustedProxies().stream()
                    .map(ClientAddress::canonicalLiteral)
                    .filter(value -> value != null && !value.isBlank())
                    .forEach(trustedProxies::add);
        }
    }

    /** 从右向左跳过受信代理，返回代理链中第一个不受信的客户端地址。 */
    public String from(HttpServletRequest request) {
        String peer = canonicalLiteral(request.getRemoteAddr());
        if (peer == null) {
            return "unknown";
        }
        if (!trustedProxies.contains(peer)) {
            return peer;
        }

        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded == null || forwarded.isBlank()) {
            return peer;
        }
        String[] chain = forwarded.split(",");
        for (int index = chain.length - 1; index >= 0; index--) {
            String candidate = canonicalLiteral(chain[index]);
            if (candidate == null) {
                return peer;
            }
            if (!trustedProxies.contains(candidate)) {
                return candidate;
            }
        }
        return peer;
    }

    /**
     * 仅接受 IP 字面量并规范化 IPv4/IPv6 表示。
     * 预先限制字符集可避免 InetAddress 对主机名做 DNS 查询。
     */
    static String canonicalLiteral(String raw) {
        if (raw == null) {
            return null;
        }
        String value = raw.trim();
        if (value.length() > 64 || !value.matches("[0-9A-Fa-f:.]+") || (!value.contains(".") && !value.contains(":"))) {
            return null;
        }
        try {
            return InetAddress.getByName(value).getHostAddress();
        } catch (UnknownHostException exception) {
            return null;
        }
    }
}
