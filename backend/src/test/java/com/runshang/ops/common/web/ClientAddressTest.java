package com.runshang.ops.common.web;

import static org.assertj.core.api.Assertions.assertThat;

import com.runshang.ops.identity.config.SecurityProperties;
import java.time.Duration;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;

/** 验证客户端地址解析不会信任攻击者直接伪造的转发头。 */
class ClientAddressTest {

    /** 非可信直连来源的 X-Forwarded-For 必须被忽略。 */
    @Test
    void ignoresForwardedHeadersFromUntrustedPeers() {
        ClientAddress resolver = resolver(List.of());
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setRemoteAddr("192.0.2.10");
        request.addHeader("X-Forwarded-For", "198.51.100.10");

        assertThat(resolver.from(request)).isEqualTo("192.0.2.10");
    }

    /** 可信代理链应从离服务端最近的一跳向外回溯到真实客户端。 */
    @Test
    void walksTrustedProxyChainFromTheNearestHop() {
        ClientAddress resolver = resolver(List.of("127.0.0.1", "192.0.2.20"));
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setRemoteAddr("127.0.0.1");
        request.addHeader("X-Forwarded-For", "203.0.113.9, 192.0.2.20");

        assertThat(resolver.from(request)).isEqualTo("203.0.113.9");
    }

    /** 代理链出现主机名等非法值时退回直连地址，且不触发 DNS 查询。 */
    @Test
    void rejectsMalformedForwardingChains() {
        ClientAddress resolver = resolver(List.of("127.0.0.1"));
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setRemoteAddr("127.0.0.1");
        request.addHeader("X-Forwarded-For", "attacker.example");

        assertThat(resolver.from(request)).isEqualTo("127.0.0.1");
    }

    private static ClientAddress resolver(List<String> trustedProxies) {
        return new ClientAddress(new SecurityProperties(
                List.of("http://127.0.0.1:5173"),
                trustedProxies,
                new SecurityProperties.Login(5, 20, Duration.ofMinutes(15)),
                new SecurityProperties.Mfa(true)
        ));
    }
}
