package com.runshang.ops;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.Cookie;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** 业务集成测试走真实拼图接口，测试端从隔离 Redis 取答案而不添加任何生产绕过接口；各浏览器使用独立来源，避免共享匿名限流桶干扰授权用例。 */
final class SlideFixture {
    private static final AtomicInteger sequence = new AtomicInteger();
    static MockHttpServletRequestBuilder login(MockMvc mvc, Map<String,Object> original, org.springframework.data.redis.core.StringRedisTemplate redis) throws Exception {
        var mapper = new ObjectMapper();
        String source = "127.1." + (sequence.incrementAndGet() / 250) + "." + (sequence.get() % 250 + 1);
        var challenge = mvc.perform(get("/api/v1/auth/slide").with(r -> { r.setRemoteAddr(source); return r; }))
                .andExpect(status().isOk()).andReturn().getResponse();
        Cookie binding = challenge.getCookie("LOGIN_SLIDE");
        var csrf = mvc.perform(get("/api/v1/auth/csrf")).andReturn().getResponse();
        var csrfData = mapper.readTree(csrf.getContentAsString()).path("data");
        String id = mapper.readTree(challenge.getContentAsString()).path("data").path("id").asText();
        var proof = mvc.perform(post("/api/v1/auth/slide").cookie(binding, csrf.getCookie("XSRF-TOKEN"))
                .header(csrfData.path("headerName").asText(), csrfData.path("token").asText())
                .contentType("application/json").content(mapper.writeValueAsString(Map.of("id",id,"position",Integer.parseInt(redis.opsForValue().get("slide:challenge:"+id).split("\\|")[1])))))
                .andExpect(status().isOk()).andReturn().getResponse();
        var body = new java.util.HashMap<>(original);
        body.put("verificationTicket", mapper.readTree(proof.getContentAsString()).path("data").path("ticket").asText());
        return post("/api/v1/auth/login").cookie(binding).contentType("application/json").content(mapper.writeValueAsString(body));
    }
}
